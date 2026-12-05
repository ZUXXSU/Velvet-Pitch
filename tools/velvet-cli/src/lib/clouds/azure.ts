import type { EnvConfig } from '../config.js';
import { commandExists, run, runJson } from '../exec.js';
import type { Check } from '../preflight.js';
import { commonStackVars } from '../tfvars.js';
import type { StackOutputs } from '../tofu.js';
import { log } from '../ui.js';
import { poll, registryHost, withSecretFile } from './common.js';
import { splitList, type AccountChoice, type CloudAdapter, type Ctx } from './types.js';

const INDIA_REGIONS = ['centralindia', 'southindia', 'westindia'];

function env(envCfg: EnvConfig): Record<string, string> {
  return {
    ...(envCfg.subscriptionId ? { ARM_SUBSCRIPTION_ID: envCfg.subscriptionId, AZURE_SUBSCRIPTION_ID: envCfg.subscriptionId } : {}),
    ...(envCfg.tenantId ? { ARM_TENANT_ID: envCfg.tenantId } : {}),
    AZURE_CORE_ONLY_SHOW_ERRORS: 'true',
  };
}

function sub(ctx: Ctx): string[] {
  return ctx.envCfg.subscriptionId ? ['--subscription', ctx.envCfg.subscriptionId] : [];
}

function az(ctx: Ctx, args: string[], opts: { stream?: boolean; reject?: boolean } = {}) {
  return run('az', args, { env: env(ctx.envCfg), ...opts });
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

export function parseKeyVaultRef(ref: string): { vault: string; name: string } {
  const url = new URL(ref);
  const vault = url.hostname.split('.')[0];
  const parts = url.pathname.split('/').filter(Boolean);
  if (!vault || parts[0] !== 'secrets' || !parts[1]) throw new Error(`Not a Key Vault secret URL: ${ref}`);
  return { vault, name: parts[1] };
}

export const azureAdapter: CloudAdapter = {
  id: 'azure',
  label: 'Microsoft Azure (Central India, DR South India)',
  cliName: 'az',
  defaultRegion: 'centralindia',
  backendType: 'azurerm',
  imagePlatform: 'linux/amd64',
  emailProviders: ['acs', 'resend', 'postmark'],
  extraImages: {},

  drRegionFor(region) {
    return region === 'southindia' ? 'centralindia' : 'southindia';
  },

  async preflight(envCfg) {
    const checks: Check[] = [];
    const installed = await commandExists('az', ['version']);
    checks.push({ name: 'az cli', ok: installed, detail: installed ? 'installed' : 'missing (https://aka.ms/azure-cli)', fatal: true });
    if (installed) {
      const args = ['account', 'show', '--output', 'json'];
      if (envCfg?.subscriptionId) args.push('--subscription', envCfg.subscriptionId);
      const r = await run('az', args, { reject: false, quiet: true });
      let detail = 'not logged in (az login)';
      if (r.exitCode === 0) {
        const a = JSON.parse(r.stdout) as { id: string; name: string; user?: { name?: string } };
        detail = `${a.name} (${a.id}) as ${a.user?.name ?? 'unknown'}`;
      }
      checks.push({ name: 'az login', ok: r.exitCode === 0, detail, fatal: true });
    }
    return checks;
  },

  async listAccounts() {
    const subs = await runJson<{ id: string; name: string; tenantId: string; state: string }[]>('az', ['account', 'list', '--output', 'json']);
    const choices: AccountChoice[] = subs
      .filter((s) => s.state === 'Enabled')
      .map((s) => ({ id: s.id, label: `${s.name}  ${s.id}`, extra: { tenantId: s.tenantId } }));
    if (choices.length === 0) throw new Error('No enabled Azure subscriptions. Run `az login`.');
    return choices;
  },

  async listRegions() {
    const r = await run('az', ['account', 'list-locations', '--query', '[].name', '--output', 'json'], { reject: false, quiet: true });
    if (r.exitCode !== 0) return INDIA_REGIONS;
    const india = (JSON.parse(r.stdout) as string[]).filter((n) => n.includes('india')).sort();
    return india.length ? india : INDIA_REGIONS;
  },

  applyAccountChoice(envCfg, choice) {
    envCfg.subscriptionId = choice.id;
    envCfg.tenantId = choice.extra.tenantId;
  },

  cliEnv: env,

  bootstrapVars(ctx) {
    return {
      project: ctx.cfg.project,
      env: ctx.env,
      region: ctx.envCfg.region,
      subscription_id: ctx.envCfg.subscriptionId ?? '',
      tenant_id: ctx.envCfg.tenantId ?? '',
      github_repo: ctx.cfg.githubRepo,
    };
  },

  backendHcl(ctx) {
    return {
      resource_group_name: bo(ctx, 'state_resource_group'),
      storage_account_name: bo(ctx, 'state_storage_account'),
      container_name: bo(ctx, 'state_container'),
      key: `stack/${ctx.env}.tfstate`,
      use_azuread_auth: true,
      subscription_id: ctx.envCfg.subscriptionId ?? bo(ctx, 'subscription_id'),
      tenant_id: ctx.envCfg.tenantId ?? bo(ctx, 'tenant_id'),
    };
  },

  stackVars(ctx) {
    return {
      ...commonStackVars(ctx),
      deploy_identity: ctx.envCfg.bootstrapOutputs.deploy_client_id ?? '',
      subscription_id: ctx.envCfg.subscriptionId ?? '',
      tenant_id: ctx.envCfg.tenantId ?? '',
      frontdoor_sku: ctx.envCfg.frontdoorSku ?? (ctx.env === 'prod' ? 'Premium_AzureFrontDoor' : 'Standard_AzureFrontDoor'),
    };
  },

  githubVars(ctx) {
    return {
      CLOUD_PROVIDER: 'azure',
      DEPLOY_REGION: ctx.envCfg.region,
      AZURE_CLIENT_ID: bo(ctx, 'deploy_client_id'),
      AZURE_TENANT_ID: ctx.envCfg.tenantId ?? bo(ctx, 'tenant_id'),
      AZURE_SUBSCRIPTION_ID: ctx.envCfg.subscriptionId ?? bo(ctx, 'subscription_id'),
    };
  },

  deployIdentityFrom(outputs) {
    return outputs.deploy_client_id ?? '';
  },

  async writeSecret(ctx, ref, value) {
    const { vault, name } = parseKeyVaultRef(ref);
    await withSecretFile(value, (file) =>
      az(ctx, ['keyvault', 'secret', 'set', '--vault-name', vault, '--name', name, '--file', file, '--encoding', 'utf-8', '--output', 'none']),
    );
  },

  async readSecret(ctx, ref) {
    const { vault, name } = parseKeyVaultRef(ref);
    const r = await az(ctx, ['keyvault', 'secret', 'show', '--vault-name', vault, '--name', name, '--query', 'value', '--output', 'tsv'], {
      reject: false,
    });
    return r.exitCode === 0 ? r.stdout : undefined;
  },

  async imageLogin(ctx, registry) {
    const acrName = registryHost(registry).split('.')[0] ?? '';
    await az(ctx, ['acr', 'login', '--name', acrName, ...sub(ctx)]);
  },

  async runMigrate(ctx, outputs) {
    const rg = platform(outputs, 'resource_group');
    const job = outputs.migrate_job_name;
    const started = await runJson<{ name?: string; id?: string }>(
      'az',
      ['containerapp', 'job', 'start', '--name', job, '--resource-group', rg, ...sub(ctx), '--output', 'json'],
      { env: env(ctx.envCfg) },
    );
    const execution = started.name ?? started.id?.split('/').pop();
    if (!execution) throw new Error('az containerapp job start returned no execution name.');
    log.info(`Migrate execution: ${execution}`);
    await poll(
      async () => {
        const r = await az(ctx, [
          'containerapp',
          'job',
          'execution',
          'show',
          '--name',
          job,
          '--resource-group',
          rg,
          '--job-execution-name',
          execution,
          ...sub(ctx),
          '--query',
          'properties.status',
          '--output',
          'tsv',
        ]);
        const status = r.stdout.trim() || 'Unknown';
        if (status === 'Succeeded') return { state: 'done', status };
        if (['Failed', 'Stopped', 'Degraded'].includes(status)) return { state: 'failed', status };
        return { state: 'pending', status };
      },
      { what: 'Database migration (Container Apps job)', timeoutMs: 30 * 60_000, intervalMs: 10_000 },
    );
  },

  async waitStable(ctx, outputs) {
    const rg = platform(outputs, 'resource_group');
    for (const app of splitList(outputs.platform.container_apps)) {
      await poll(
        async () => {
          const s = await runJson<{ p?: string; l?: string; r?: string }>(
            'az',
            [
              'containerapp',
              'show',
              '--name',
              app,
              '--resource-group',
              rg,
              ...sub(ctx),
              '--query',
              '{p:properties.provisioningState, l:properties.latestRevisionName, r:properties.latestReadyRevisionName}',
              '--output',
              'json',
            ],
            { env: env(ctx.envCfg) },
          );
          if (s.p === 'Failed') return { state: 'failed', status: `provisioning Failed (${s.l ?? '?'})` };
          if (s.p === 'Succeeded' && s.l && s.l === s.r) return { state: 'done', status: `ready (${s.l})` };
          return { state: 'pending', status: `${s.p ?? '?'} latest=${s.l ?? '?'} ready=${s.r ?? '?'}` };
        },
        { what: `Container App ${app}`, timeoutMs: 15 * 60_000, intervalMs: 10_000 },
      );
    }
  },

  async restartServices(ctx, outputs) {
    const rg = platform(outputs, 'resource_group');
    for (const app of splitList(outputs.platform.container_apps)) {
      const rev = await az(ctx, [
        'containerapp',
        'show',
        '--name',
        app,
        '--resource-group',
        rg,
        ...sub(ctx),
        '--query',
        'properties.latestRevisionName',
        '--output',
        'tsv',
      ]);
      await az(ctx, ['containerapp', 'revision', 'restart', '--name', app, '--resource-group', rg, '--revision', rev.stdout.trim(), ...sub(ctx), '--output', 'none']);
      log.info(`Restarted ${app} (${rev.stdout.trim()})`);
    }
  },

  async purgeCdn(ctx, outputs) {
    const rg = platform(outputs, 'resource_group');
    const profile = platform(outputs, 'frontdoor_profile');
    for (const endpoint of splitList(outputs.platform.frontdoor_endpoints)) {
      await az(ctx, [
        'afd',
        'endpoint',
        'purge',
        '--resource-group',
        rg,
        '--profile-name',
        profile,
        '--endpoint-name',
        endpoint,
        '--content-paths',
        '/*',
        '--no-wait',
        ...sub(ctx),
      ]);
      log.info(`Front Door purge queued for ${endpoint}`);
    }
  },
};
