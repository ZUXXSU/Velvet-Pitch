import { existsSync } from 'node:fs';
import pc from 'picocolors';
import { getAdapter, type Ctx } from '../lib/clouds/index.js';
import { configuredEnvs, loadConfig, requireEnv } from '../lib/config.js';
import { httpHealthy } from '../lib/context.js';
import { printDnsRecords } from '../lib/dns.js';
import { findRepoRoot, repoPaths } from '../lib/paths.js';
import { GITIGNORE_HINT, basePreflight, reportChecks, unignoredPaths } from '../lib/preflight.js';
import { pendingSecrets } from '../lib/secrets.js';
import { CONTRACT_OUTPUTS, Tofu } from '../lib/tofu.js';
import { intro, log, outro } from '../lib/ui.js';

export interface DoctorFlags {
  env?: string;
  dns?: boolean;
}

export async function doctorCommand(flags: DoctorFlags): Promise<void> {
  intro(pc.inverse(' velvet doctor '));
  const root = findRepoRoot();
  const paths = repoPaths(root);
  let problems = 0;
  const problem = (msg: string) => {
    problems += 1;
    log.error(msg);
  };

  log.step('Tooling');
  if (!reportChecks(await basePreflight({ needGh: false, needDocker: true }))) problems += 1;

  const unignored = await unignoredPaths(root);
  if (unignored.length) log.warn(`Not git-ignored: ${unignored.join(', ')}. Add:\n${GITIGNORE_HINT}`);

  let cfg;
  try {
    cfg = await loadConfig(root);
  } catch (err) {
    problem((err as Error).message);
    outro(pc.red('Configuration invalid.'));
    process.exit(1);
  }
  if (!cfg) {
    problem('No .velvet/config.json. Run `pnpm velvet setup`.');
    outro(pc.red('Not set up.'));
    process.exit(1);
  }
  log.success(`Config: ${cfg.cloud} · ${cfg.domain} · envs ${configuredEnvs(cfg).join(', ')}`);
  const adapter = getAdapter(cfg.cloud);
  const envs = flags.env ? [requireEnv(cfg, flags.env).env] : configuredEnvs(cfg);

  for (const env of envs) {
    const envCfg = cfg.envs[env];
    if (!envCfg) continue;
    const ctx: Ctx = { root, cfg, env, envCfg };
    log.step(pc.bold(`${adapter.id}/${env} (${envCfg.region})`));

    if (!reportChecks(await adapter.preflight(envCfg))) {
      problem(`${env}: cloud CLI not ready; skipping remote checks.`);
      continue;
    }
    for (const [label, file] of [
      ['terraform.tfvars', paths.tfvars(adapter.id, env)],
      ['bootstrap.tfvars', paths.bootstrapTfvars(adapter.id, env)],
      ['backend.hcl', paths.backendHcl(adapter.id, env)],
    ] as const) {
      if (!existsSync(file)) problem(`${env}: missing infra/${adapter.id}/envs/${env}/${label}`);
    }
    if (!envCfg.bootstrapMigrated) {
      problem(`${env}: bootstrap not completed/migrated. Run \`pnpm velvet setup\`.`);
      continue;
    }

    const tofu = new Tofu(ctx, adapter);
    try {
      await tofu.initStack(true);
    } catch (err) {
      problem(`${env}: tofu init failed: ${(err as Error).message}`);
      continue;
    }
    const declared = await tofu.declaredOutputs();
    const missing = CONTRACT_OUTPUTS.filter((k) => !declared.includes(k));
    if (declared.length === 0) {
      problem(`${env}: stack has no outputs yet (not applied). Run \`pnpm velvet deploy ${env}\`.`);
      continue;
    }
    if (missing.length) problem(`${env}: contract outputs missing from state: ${missing.join(', ')}`);
    else log.success(`${env}: all ${CONTRACT_OUTPUTS.length} contract outputs present`);
    const extra = declared.filter((k) => !(CONTRACT_OUTPUTS as readonly string[]).includes(k));
    if (extra.length) log.info(`${env}: extra outputs (not in contract): ${extra.join(', ')}`);

    const outputs = await tofu.stackOutputs();
    if (outputs.app_secret_refs) {
      const pending = await pendingSecrets(ctx, adapter, outputs.app_secret_refs);
      if (pending.required.length) {
        problem(`${env}: secrets not set: ${pending.required.join(', ')} (pnpm velvet secrets set --env ${env})`);
      } else {
        log.success(`${env}: required operator secrets set`);
      }
      if (pending.optional.length) {
        log.info(`${env}: optional payment secrets unset (provider reported unconfigured): ${pending.optional.join(', ')}`);
      }
    }

    if (outputs.api_url) {
      const health = await httpHealthy(`${outputs.api_url.replace(/\/$/, '')}/v1/health`);
      if (health.ok) log.success(`${env}: ${outputs.api_url}/v1/health ${health.detail}`);
      else problem(`${env}: ${outputs.api_url}/v1/health -> ${health.detail}`);
    }
    for (const [label, url] of [
      ['web', outputs.web_url],
      ['admin', outputs.admin_url],
    ] as const) {
      if (!url) continue;
      const r = await httpHealthy(url, 1, 0, true);
      if (r.ok) log.success(`${env}: ${label} ${url} ${r.detail}`);
      else log.warn(`${env}: ${label} ${url} -> ${r.detail}`);
    }

    if (flags.dns) {
      printDnsRecords(`DNS validation records (${env})`, outputs.dns_validation_records);
      printDnsRecords(`DNS records (${env})`, outputs.dns_records);
    }
  }

  if (problems > 0) {
    outro(pc.red(`${problems} problem(s) found.`));
    process.exit(1);
  }
  outro(pc.green('All checks passed.'));
}
