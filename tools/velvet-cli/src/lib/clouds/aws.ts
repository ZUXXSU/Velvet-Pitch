import type { EnvConfig } from '../config.js';
import { commandExists, run, runJson } from '../exec.js';
import type { Check } from '../preflight.js';
import { commonStackVars } from '../tfvars.js';
import type { StackOutputs } from '../tofu.js';
import { log } from '../ui.js';
import { poll, registryHost, withSecretFile } from './common.js';
import { splitList, type AccountChoice, type CloudAdapter, type Ctx } from './types.js';

const INDIA_REGIONS = ['ap-south-1', 'ap-south-2'];

interface CallerIdentity {
  Account: string;
  Arn: string;
  UserId: string;
}

function env(envCfg: EnvConfig): Record<string, string> {
  return {
    AWS_REGION: envCfg.region,
    AWS_DEFAULT_REGION: envCfg.region,
    AWS_PAGER: '',
    ...(envCfg.awsProfile ? { AWS_PROFILE: envCfg.awsProfile } : {}),
  };
}

function aws(ctx: Ctx, args: string[], opts: { input?: string; stream?: boolean; reject?: boolean } = {}) {
  return run('aws', args, { env: env(ctx.envCfg), ...opts });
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

interface EcsContainer {
  name: string;
  exitCode?: number;
  reason?: string;
  lastStatus?: string;
}
interface EcsTask {
  taskArn: string;
  lastStatus: string;
  stoppedReason?: string;
  containers: EcsContainer[];
}

export const awsAdapter: CloudAdapter = {
  id: 'aws',
  label: 'Amazon Web Services (ap-south-1 Mumbai, DR ap-south-2 Hyderabad)',
  cliName: 'aws',
  defaultRegion: 'ap-south-1',
  backendType: 's3',
  imagePlatform: 'linux/arm64',
  emailProviders: ['ses', 'resend', 'postmark'],
  extraImages: {},

  drRegionFor(region) {
    return region === 'ap-south-2' ? 'ap-south-1' : 'ap-south-2';
  },

  async preflight(envCfg) {
    const checks: Check[] = [];
    const installed = await commandExists('aws');
    checks.push({ name: 'aws cli', ok: installed, detail: installed ? 'installed' : 'missing (https://aws.amazon.com/cli/)', fatal: true });
    if (installed) {
      const r = await run('aws', ['sts', 'get-caller-identity', '--output', 'json'], {
        env: envCfg ? env(envCfg) : { AWS_PAGER: '' },
        reject: false,
        quiet: true,
      });
      let detail = 'not logged in (aws sso login / aws configure)';
      if (r.exitCode === 0) {
        const id = JSON.parse(r.stdout) as CallerIdentity;
        detail = `${id.Account} ${id.Arn}`;
        if (envCfg?.accountId && envCfg.accountId !== id.Account) {
          checks.push({ name: 'aws account', ok: false, detail: `logged into ${id.Account}, config expects ${envCfg.accountId}`, fatal: true });
        }
      }
      checks.push({ name: 'aws login', ok: r.exitCode === 0, detail, fatal: true });
    }
    return checks;
  },

  async listAccounts() {
    const choices: AccountChoice[] = [];
    const profilesOut = await run('aws', ['configure', 'list-profiles'], { reject: false, quiet: true, env: { AWS_PAGER: '' } });
    const profiles = profilesOut.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
    const candidates = process.env.AWS_ACCESS_KEY_ID || profiles.length === 0 ? ['', ...profiles] : profiles;
    for (const profile of candidates) {
      const r = await run('aws', ['sts', 'get-caller-identity', '--output', 'json'], {
        env: { AWS_PAGER: '', ...(profile ? { AWS_PROFILE: profile } : {}) },
        reject: false,
        quiet: true,
      });
      if (r.exitCode !== 0) continue;
      const id = JSON.parse(r.stdout) as CallerIdentity;
      choices.push({
        id: id.Account,
        label: `${id.Account}  ${profile ? `profile ${profile}` : 'environment credentials'}  ${id.Arn}`,
        extra: { profile },
      });
    }
    if (choices.length === 0) throw new Error('No usable AWS credentials found. Run `aws sso login --profile <p>` or `aws configure`.');
    return choices;
  },

  async listRegions(envCfg) {
    const r = await run('aws', ['ec2', 'describe-regions', '--query', 'Regions[].RegionName', '--output', 'json'], {
      env: env(envCfg),
      reject: false,
      quiet: true,
    });
    if (r.exitCode !== 0) return INDIA_REGIONS;
    const all = JSON.parse(r.stdout) as string[];
    const india = all.filter((x) => x.startsWith('ap-south-')).sort();
    return india.length ? india : INDIA_REGIONS;
  },

  applyAccountChoice(envCfg, choice) {
    envCfg.accountId = choice.id;
    envCfg.awsProfile = choice.extra.profile || undefined;
  },

  cliEnv: env,

  bootstrapVars(ctx) {
    return {
      project: ctx.cfg.project,
      env: ctx.env,
      region: ctx.envCfg.region,
      github_repo: ctx.cfg.githubRepo,
      create_github_oidc_provider: ctx.envCfg.createGithubOidcProvider ?? true,
    };
  },

  backendHcl(ctx) {
    return {
      bucket: bo(ctx, 'state_bucket'),
      key: `stack/${ctx.env}.tfstate`,
      region: ctx.envCfg.region,
      use_lockfile: true,
      encrypt: true,
      kms_key_id: bo(ctx, 'state_kms_key_arn'),
    };
  },

  stackVars(ctx) {
    return {
      ...commonStackVars(ctx),
      deploy_identity: ctx.envCfg.bootstrapOutputs.deploy_role_arn ?? '',
      route53_zone_id: ctx.envCfg.route53ZoneId ?? '',
    };
  },

  githubVars(ctx) {
    return {
      CLOUD_PROVIDER: 'aws',
      DEPLOY_REGION: ctx.envCfg.region,
      AWS_DEPLOY_ROLE_ARN: bo(ctx, 'deploy_role_arn'),
    };
  },

  deployIdentityFrom(outputs) {
    return outputs.deploy_role_arn ?? '';
  },

  async writeSecret(ctx, ref, value) {
    await withSecretFile(value, (file) =>
      aws(ctx, ['secretsmanager', 'put-secret-value', '--secret-id', ref, '--secret-string', `file://${file}`, '--output', 'json']),
    );
  },

  async readSecret(ctx, ref) {
    const r = await aws(ctx, ['secretsmanager', 'get-secret-value', '--secret-id', ref, '--query', 'SecretString', '--output', 'text'], {
      reject: false,
    });
    return r.exitCode === 0 ? r.stdout : undefined;
  },

  async imageLogin(ctx, registry) {
    const pw = await aws(ctx, ['ecr', 'get-login-password', '--region', ctx.envCfg.region]);
    await run('docker', ['login', '--username', 'AWS', '--password-stdin', registryHost(registry)], { input: pw.stdout });
  },

  async runMigrate(ctx, outputs) {
    const cluster = platform(outputs, 'cluster');
    const subnets = splitList(platform(outputs, 'subnets'));
    const sgs = splitList(platform(outputs, 'security_groups'));
    const network = `awsvpcConfiguration={subnets=[${subnets.join(',')}],securityGroups=[${sgs.join(',')}],assignPublicIp=DISABLED}`;
    const started = await aws(ctx, [
      'ecs',
      'run-task',
      '--cluster',
      cluster,
      '--task-definition',
      outputs.migrate_job_name,
      '--launch-type',
      'FARGATE',
      '--count',
      '1',
      '--started-by',
      'velvet-cli-migrate',
      '--network-configuration',
      network,
      '--query',
      'tasks[0].taskArn',
      '--output',
      'text',
    ]);
    const taskArn = started.stdout.trim();
    if (!taskArn || taskArn === 'None') throw new Error('ecs run-task did not start the migrate task.');
    log.info(`Migrate task: ${taskArn}`);
    await poll(
      async () => {
        const tasks = await runJson<{ tasks: EcsTask[] }>('aws', ['ecs', 'describe-tasks', '--cluster', cluster, '--tasks', taskArn, '--output', 'json'], {
          env: env(ctx.envCfg),
        });
        const task = tasks.tasks[0];
        if (!task) return { state: 'failed', status: 'task not found' };
        if (task.lastStatus !== 'STOPPED') return { state: 'pending', status: task.lastStatus };
        const codes = task.containers.map((c) => `${c.name}=${c.exitCode ?? 'n/a'}`).join(' ');
        const failed = task.containers.some((c) => c.exitCode !== undefined && c.exitCode !== 0);
        const anySuccess = task.containers.some((c) => c.exitCode === 0);
        if (failed || !anySuccess) return { state: 'failed', status: `${codes} ${task.stoppedReason ?? ''}`.trim() };
        return { state: 'done', status: `succeeded (${codes})` };
      },
      { what: 'Database migration (ECS task)', timeoutMs: 30 * 60_000, intervalMs: 10_000 },
    );
  },

  async waitStable(ctx, outputs) {
    const cluster = platform(outputs, 'cluster');
    const services = splitList(outputs.platform.services);
    for (let i = 0; i < services.length; i += 10) {
      const batch = services.slice(i, i + 10);
      log.step(`Waiting for ECS services to stabilise: ${batch.join(', ')}`);
      await aws(ctx, ['ecs', 'wait', 'services-stable', '--cluster', cluster, '--services', ...batch], { stream: true });
    }
  },

  async restartServices(ctx, outputs) {
    const cluster = platform(outputs, 'cluster');
    for (const svc of splitList(outputs.platform.services)) {
      await aws(ctx, ['ecs', 'update-service', '--cluster', cluster, '--service', svc, '--force-new-deployment', '--output', 'json']);
      log.info(`Restarted ${svc}`);
    }
  },

  async purgeCdn(ctx, outputs) {
    for (const id of splitList(outputs.platform.cloudfront_ids)) {
      await aws(ctx, ['cloudfront', 'create-invalidation', '--distribution-id', id, '--paths', '/*', '--output', 'json']);
      log.info(`CloudFront invalidation created for ${id}`);
    }
  },
};
