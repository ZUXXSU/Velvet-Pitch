import type { EnvConfig } from '../config.js';
import { commandExists, run, runJson } from '../exec.js';
import type { Check } from '../preflight.js';
import { commonStackVars } from '../tfvars.js';
import type { StackOutputs } from '../tofu.js';
import { log } from '../ui.js';
import { poll, registryHost } from './common.js';
import { splitList, type AccountChoice, type CloudAdapter, type Ctx } from './types.js';

const INDIA_REGIONS = ['asia-south1', 'asia-south2'];

function env(envCfg: EnvConfig): Record<string, string> {
  return envCfg.projectId
    ? { GOOGLE_CLOUD_PROJECT: envCfg.projectId, CLOUDSDK_CORE_PROJECT: envCfg.projectId, CLOUDSDK_CORE_DISABLE_PROMPTS: '1' }
    : { CLOUDSDK_CORE_DISABLE_PROMPTS: '1' };
}

function gcloud(ctx: Ctx, args: string[], opts: { input?: string; stream?: boolean; reject?: boolean } = {}) {
  return run('gcloud', args, { env: env(ctx.envCfg), ...opts });
}

function bo(ctx: Ctx, key: string): string {
  const v = ctx.envCfg.bootstrapOutputs[key];
  if (!v) throw new Error(`Bootstrap output "${key}" missing for ${ctx.env}. Re-run \`pnpm velvet setup\`.`);
  return v;
}

function platform(outputs: StackOutputs, key: string): string {
  const v = outputs.platform[key];
  if (!v) throw new Error(`Stack output platform.${key} is missing.`);
  return v;
}

export function parseSecretRef(ref: string, fallbackProject: string): { project: string; id: string } {
  const m = /^projects\/([^/]+)\/secrets\/([^/]+)/.exec(ref);
  if (m?.[1] && m[2]) return { project: m[1], id: m[2] };
  if (/^[\w-]+$/.test(ref)) return { project: fallbackProject, id: ref };
  throw new Error(`Not a Secret Manager reference: ${ref}`);
}

interface RunCondition {
  type: string;
  status: string;
  message?: string;
}

export const gcpAdapter: CloudAdapter = {
  id: 'gcp',
  label: 'Google Cloud (asia-south1 Mumbai, DR asia-south2 Delhi)',
  cliName: 'gcloud',
  defaultRegion: 'asia-south1',
  backendType: 'gcs',
  imagePlatform: 'linux/amd64',
  emailProviders: ['resend', 'postmark', 'ses'],
  extraImages: {
    'kyc-scanner': { dockerfile: 'infra/gcp/scanner/Dockerfile', context: 'infra/gcp/scanner' },
  },

  drRegionFor(region) {
    return region === 'asia-south2' ? 'asia-south1' : 'asia-south2';
  },

  async preflight() {
    const checks: Check[] = [];
    const installed = await commandExists('gcloud');
    checks.push({ name: 'gcloud', ok: installed, detail: installed ? 'installed' : 'missing (https://cloud.google.com/sdk)', fatal: true });
    if (installed) {
      const r = await run('gcloud', ['auth', 'list', '--filter=status:ACTIVE', '--format=value(account)'], { reject: false, quiet: true });
      const account = r.stdout.trim();
      checks.push({ name: 'gcloud login', ok: Boolean(account), detail: account || 'not logged in (gcloud auth login)', fatal: true });
      const adc = await run('gcloud', ['auth', 'application-default', 'print-access-token'], { reject: false, quiet: true });
      checks.push({
        name: 'gcloud ADC',
        ok: adc.exitCode === 0,
        detail: adc.exitCode === 0 ? 'application-default credentials present' : 'missing (gcloud auth application-default login) - needed by tofu',
        fatal: true,
      });
    }
    return checks;
  },

  async listAccounts() {
    const projects = await runJson<{ projectId: string; name: string; lifecycleState: string }[]>('gcloud', [
      'projects',
      'list',
      '--format=json',
      '--limit=500',
    ]);
    const choices: AccountChoice[] = projects
      .filter((p) => p.lifecycleState === 'ACTIVE')
      .map((p) => ({ id: p.projectId, label: `${p.projectId}  (${p.name})`, extra: {} }));
    if (choices.length === 0) throw new Error('No active GCP projects visible. Create one (one per env recommended) and retry.');
    return choices;
  },

  async listRegions(envCfg) {
    if (!envCfg.projectId) return INDIA_REGIONS;
    const r = await run('gcloud', ['compute', 'regions', 'list', '--format=value(name)', `--project=${envCfg.projectId}`], {
      reject: false,
      quiet: true,
    });
    if (r.exitCode !== 0) return INDIA_REGIONS;
    const india = r.stdout.split('\n').map((s) => s.trim()).filter((n) => n.startsWith('asia-south')).sort();
    return india.length ? india : INDIA_REGIONS;
  },

  applyAccountChoice(envCfg, choice) {
    envCfg.projectId = choice.id;
  },

  cliEnv: env,

  bootstrapVars(ctx) {
    return {
      project: ctx.cfg.project,
      env: ctx.env,
      region: ctx.envCfg.region,
      project_id: ctx.envCfg.projectId ?? '',
      github_repo: ctx.cfg.githubRepo,
    };
  },

  backendHcl(ctx) {
    return {
      bucket: bo(ctx, 'state_bucket'),
      prefix: `stack/${ctx.env}`,
    };
  },

  stackVars(ctx) {
    return {
      ...commonStackVars(ctx),
      deploy_identity: ctx.envCfg.bootstrapOutputs.deploy_service_account ?? '',
      project_id: ctx.envCfg.projectId ?? '',
    };
  },

  githubVars(ctx) {
    return {
      CLOUD_PROVIDER: 'gcp',
      DEPLOY_REGION: ctx.envCfg.region,
      GCP_WIF_PROVIDER: bo(ctx, 'wif_provider'),
      GCP_DEPLOY_SA: bo(ctx, 'deploy_service_account'),
      GCP_PROJECT_ID: ctx.envCfg.projectId ?? '',
    };
  },

  deployIdentityFrom(outputs) {
    return outputs.deploy_service_account ?? '';
  },

  async writeSecret(ctx, ref, value) {
    const { project, id } = parseSecretRef(ref, ctx.envCfg.projectId ?? '');
    await gcloud(ctx, ['secrets', 'versions', 'add', id, `--project=${project}`, '--data-file=-', '--format=none'], { input: value });
  },

  async readSecret(ctx, ref) {
    const { project, id } = parseSecretRef(ref, ctx.envCfg.projectId ?? '');
    const r = await gcloud(ctx, ['secrets', 'versions', 'access', 'latest', `--secret=${id}`, `--project=${project}`], { reject: false });
    return r.exitCode === 0 ? r.stdout : undefined;
  },

  async imageLogin(ctx, registry) {
    await gcloud(ctx, ['auth', 'configure-docker', registryHost(registry), '--quiet']);
  },

  async runMigrate(ctx, outputs) {
    const region = platform(outputs, 'region');
    const project = platform(outputs, 'project');
    log.step(`Executing Cloud Run job ${outputs.migrate_job_name} (waits for completion)`);
    await gcloud(ctx, ['run', 'jobs', 'execute', outputs.migrate_job_name, `--region=${region}`, `--project=${project}`, '--wait'], {
      stream: true,
    });
  },

  async waitStable(ctx, outputs) {
    const region = platform(outputs, 'region');
    const project = platform(outputs, 'project');
    for (const svc of splitList(outputs.platform.services)) {
      await poll(
        async () => {
          const d = await runJson<{ status?: { conditions?: RunCondition[] } }>(
            'gcloud',
            ['run', 'services', 'describe', svc, `--region=${region}`, `--project=${project}`, '--format=json'],
            { env: env(ctx.envCfg) },
          );
          const ready = d.status?.conditions?.find((c) => c.type === 'Ready');
          if (ready?.status === 'True') return { state: 'done', status: 'Ready' };
          if (ready?.status === 'False') return { state: 'failed', status: ready.message ?? 'not ready' };
          return { state: 'pending', status: ready?.message ?? 'deploying' };
        },
        { what: `Cloud Run ${svc}`, timeoutMs: 15 * 60_000, intervalMs: 10_000 },
      );
    }
  },

  async restartServices(ctx, outputs) {
    const region = platform(outputs, 'region');
    const project = platform(outputs, 'project');
    const stamp = `secrets-rotated-at=${Math.floor(Date.now() / 1000)}`;
    for (const svc of splitList(outputs.platform.services)) {
      await gcloud(ctx, ['run', 'services', 'update', svc, `--region=${region}`, `--project=${project}`, `--update-labels=${stamp}`, '--quiet']);
      log.info(`Rolled ${svc}`);
    }
    const pool = outputs.platform.worker_pool;
    if (pool) {
      await gcloud(ctx, ['beta', 'run', 'worker-pools', 'update', pool, `--region=${region}`, `--project=${project}`, `--update-labels=${stamp}`, '--quiet']);
      log.info(`Rolled worker pool ${pool}`);
    }
  },

  async purgeCdn(ctx, outputs) {
    const project = platform(outputs, 'project');
    const urlMap = platform(outputs, 'url_map');
    await gcloud(ctx, ['compute', 'url-maps', 'invalidate-cdn-cache', urlMap, '--path=/*', '--global', '--async', `--project=${project}`]);
    log.info(`Cloud CDN invalidation queued on ${urlMap}`);
  },
};
