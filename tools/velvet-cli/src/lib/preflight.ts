import { join } from 'node:path';
import pc from 'picocolors';
import { commandExists, run } from './exec.js';
import { log } from './ui.js';

export interface Check {
  name: string;
  ok: boolean;
  detail: string;
  fatal: boolean;
}

const MIN_TOFU = [1, 10, 0] as const;

function versionAtLeast(version: string, min: readonly number[]): boolean {
  const parts = version.replace(/^v/, '').split(/[.-]/).map((n) => Number.parseInt(n, 10));
  for (let i = 0; i < min.length; i += 1) {
    const a = parts[i] ?? 0;
    const b = min[i] ?? 0;
    if (Number.isNaN(a)) return false;
    if (a > b) return true;
    if (a < b) return false;
  }
  return true;
}

let cachedTfBin: string | undefined;

export async function tfBin(): Promise<string> {
  if (cachedTfBin) return cachedTfBin;
  const override = process.env.VELVET_TF_BIN;
  if (override) {
    cachedTfBin = override;
    return override;
  }
  for (const candidate of ['tofu', 'terraform']) {
    if (await commandExists(candidate, ['version'])) {
      cachedTfBin = candidate;
      return candidate;
    }
  }
  throw new Error('Neither `tofu` (>= 1.10) nor `terraform` (>= 1.10) is installed. Install OpenTofu: https://opentofu.org/docs/intro/install/');
}

async function tfCheck(): Promise<Check> {
  try {
    const bin = await tfBin();
    const r = await run(bin, ['version', '-json'], { reject: false, quiet: true });
    let version = '';
    try {
      version = (JSON.parse(r.stdout) as { terraform_version?: string }).terraform_version ?? '';
    } catch {
      version = /v?(\d+\.\d+\.\d+)/.exec(r.stdout)?.[1] ?? '';
    }
    const ok = versionAtLeast(version, MIN_TOFU);
    return { name: bin, ok, detail: ok ? `v${version}` : `v${version || '?'} (need >= ${MIN_TOFU.join('.')})`, fatal: true };
  } catch (err) {
    return { name: 'tofu', ok: false, detail: (err as Error).message, fatal: true };
  }
}

export interface BasePreflightOptions {
  needGh?: boolean;
  needDocker?: boolean;
}

export async function basePreflight(opts: BasePreflightOptions = {}): Promise<Check[]> {
  const checks: Check[] = [];
  const nodeMajor = Number.parseInt(process.versions.node.split('.')[0] ?? '0', 10);
  checks.push({ name: 'node', ok: nodeMajor >= 24, detail: `v${process.versions.node}${nodeMajor >= 24 ? '' : ' (need >= 24)'}`, fatal: true });
  const pnpm = await commandExists('pnpm');
  checks.push({ name: 'pnpm', ok: pnpm, detail: pnpm ? 'installed' : 'missing (corepack enable)', fatal: true });
  checks.push(await tfCheck());
  const git = await commandExists('git');
  checks.push({ name: 'git', ok: git, detail: git ? 'installed' : 'missing', fatal: true });
  if (opts.needGh !== false) {
    const gh = await commandExists('gh');
    let detail = gh ? 'installed' : 'missing (https://cli.github.com)';
    let ok = gh;
    if (gh) {
      const auth = await run('gh', ['auth', 'status'], { reject: false, quiet: true });
      ok = auth.exitCode === 0;
      detail = ok ? 'authenticated' : 'not logged in (run `gh auth login`)';
    }
    checks.push({ name: 'gh', ok, detail, fatal: opts.needGh === true });
  }
  if (opts.needDocker) {
    const buildx = await commandExists('docker', ['buildx', 'version']);
    checks.push({ name: 'docker buildx', ok: buildx, detail: buildx ? 'available' : 'missing (Docker Desktop / buildx plugin)', fatal: true });
  }
  return checks;
}

export function reportChecks(checks: Check[]): boolean {
  for (const c of checks) {
    const mark = c.ok ? pc.green('ok ') : c.fatal ? pc.red('ERR') : pc.yellow('warn');
    log.message(`${mark} ${c.name.padEnd(16)} ${pc.dim(c.detail)}`);
  }
  return checks.every((c) => c.ok || !c.fatal);
}

export async function unignoredPaths(root: string): Promise<string[]> {
  const required = [
    '.env.local',
    '.velvet/state/probe.tfstate',
    '.velvet/tf/probe/terraform.tfstate',
    'infra/aws/bootstrap/backend_override.tf',
    'infra/azure/bootstrap/backend_override.tf',
    'infra/gcp/bootstrap/backend_override.tf',
  ];
  const missing: string[] = [];
  for (const rel of required) {
    const r = await run('git', ['check-ignore', '-q', '--no-index', join(root, rel)], { cwd: root, reject: false, quiet: true });
    if (r.exitCode !== 0) missing.push(rel.replace(/probe.*$/, ''));
  }
  return missing;
}

export const GITIGNORE_HINT = ['.env.local', '.velvet/state/', '.velvet/tf/', 'infra/*/bootstrap/backend_override.tf', '**/.terraform/'].join('\n');
