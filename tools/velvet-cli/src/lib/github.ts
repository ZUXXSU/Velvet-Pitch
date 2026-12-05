import type { EnvName } from './clouds/types.js';
import { run } from './exec.js';
import { log } from './ui.js';

export async function detectRepo(root: string): Promise<string | undefined> {
  const r = await run('git', ['remote', 'get-url', 'origin'], { cwd: root, reject: false, quiet: true });
  if (r.exitCode !== 0) return undefined;
  const m = /github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(r.stdout.trim());
  return m ? `${m[1]}/${m[2]}` : undefined;
}

async function ghUserId(): Promise<number | undefined> {
  const r = await run('gh', ['api', 'user', '--jq', '.id'], { reject: false, quiet: true });
  const id = Number.parseInt(r.stdout.trim(), 10);
  return Number.isFinite(id) ? id : undefined;
}

async function ghApi(method: string, path: string, body?: unknown): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  const args = ['api', '--method', method, path, '-H', 'Accept: application/vnd.github+json'];
  if (body !== undefined) args.push('--input', '-');
  const r = await run('gh', args, {
    reject: false,
    quiet: true,
    ...(body !== undefined ? { input: JSON.stringify(body) } : {}),
  });
  return { ok: r.exitCode === 0, stdout: r.stdout, stderr: r.stderr };
}

interface BranchPolicy {
  name: string;
  type?: 'branch' | 'tag';
}

export async function ensureEnvironment(repo: string, env: EnvName): Promise<void> {
  const policy = { protected_branches: false, custom_branch_policies: true };
  const base = `repos/${repo}/environments/${env}`;
  if (env === 'prod') {
    const id = await ghUserId();
    const withReviewers = await ghApi('PUT', base, {
      wait_timer: 0,
      prevent_self_review: false,
      reviewers: id ? [{ type: 'User', id }] : [],
      deployment_branch_policy: policy,
    });
    if (!withReviewers.ok) {
      log.warn(
        'Could not set required reviewers on the prod environment (needs a public repo or a paid plan). Creating it without reviewers; add protection manually in Settings -> Environments.',
      );
      const plain = await ghApi('PUT', base, { wait_timer: 0, deployment_branch_policy: policy });
      if (!plain.ok) throw new Error(`Failed to create GitHub environment ${env}: ${plain.stderr}`);
    }
  } else {
    const r = await ghApi('PUT', base, { wait_timer: 0, deployment_branch_policy: policy });
    if (!r.ok) throw new Error(`Failed to create GitHub environment ${env}: ${r.stderr}`);
  }

  const wanted: BranchPolicy[] = env === 'prod' ? [{ name: 'v*', type: 'tag' }] : [{ name: 'main', type: 'branch' }];
  const existing = await ghApi('GET', `${base}/deployment-branch-policies`);
  const names = new Set<string>();
  if (existing.ok) {
    const parsed = JSON.parse(existing.stdout || '{}') as { branch_policies?: BranchPolicy[] };
    for (const p of parsed.branch_policies ?? []) names.add(`${p.type ?? 'branch'}:${p.name}`);
  }
  for (const w of wanted) {
    if (names.has(`${w.type ?? 'branch'}:${w.name}`)) continue;
    const r = await ghApi('POST', `${base}/deployment-branch-policies`, w);
    if (!r.ok) log.warn(`Could not add deployment ${w.type} policy "${w.name}" to ${env}: ${r.stderr.trim()}`);
  }
}

export async function setVariables(repo: string, vars: Record<string, string>, env?: EnvName): Promise<void> {
  for (const [name, value] of Object.entries(vars)) {
    const args = ['variable', 'set', name, '--repo', repo, '--body', value];
    if (env) args.push('--env', env);
    await run('gh', args, { quiet: true });
  }
}

export async function triggerDeploy(repo: string, env: EnvName): Promise<void> {
  await run('gh', ['workflow', 'run', 'deploy.yml', '--repo', repo, '--ref', 'main', '-f', `environment=${env}`], { stream: true });
}
