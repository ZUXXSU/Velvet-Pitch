import { existsSync } from 'node:fs';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import pc from 'picocolors';
import { CLOUD_IDS, ENV_NAMES, getAdapter, type CloudAdapter, type CloudId, type Ctx, type EmailProvider, type EnvName } from '../lib/clouds/index.js';
import {
  VelvetConfigSchema,
  configuredEnvs,
  hostnames,
  loadConfig,
  saveConfig,
  type EnvConfig,
  type VelvetConfig,
} from '../lib/config.js';
import { printDnsRecords } from '../lib/dns.js';
import { detectRepo, ensureEnvironment, setVariables } from '../lib/github.js';
import { findRepoRoot, repoPaths } from '../lib/paths.js';
import { GITIGNORE_HINT, basePreflight, reportChecks, unignoredPaths } from '../lib/preflight.js';
import { localJwtForEnvFile, seedSecrets, webhookUrls, type PaymentProvider } from '../lib/secrets.js';
import { writeHclFile } from '../lib/tfvars.js';
import { Tofu } from '../lib/tofu.js';
import { askConfirm, askMulti, askSelect, askText, fail, intro, log, note, outro } from '../lib/ui.js';

export interface SetupFlags {
  cloud?: string;
  force?: boolean;
  rebootstrap?: boolean;
}

const REQUIRED_BOOTSTRAP_OUTPUTS: Record<CloudId, string[]> = {
  aws: ['state_bucket', 'state_kms_key_arn', 'deploy_role_arn'],
  azure: ['state_resource_group', 'state_storage_account', 'state_container', 'deploy_client_id', 'tenant_id', 'subscription_id'],
  gcp: ['state_bucket', 'wif_provider', 'deploy_service_account'],
};

const EMAIL_LABELS: Record<EmailProvider, string> = {
  ses: 'Amazon SES (ap-south-1)',
  acs: 'Azure Communication Services Email (India data location)',
  resend: 'Resend (API key)',
  postmark: 'Postmark (API key)',
  smtp: 'SMTP',
};

type PaymentChoice = PaymentProvider | 'both' | 'none';

const domainRe = /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const labelRe = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cidrRe = /^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$|^[0-9a-fA-F:]+\/\d{1,3}$/;

export async function setupCommand(flags: SetupFlags): Promise<void> {
  intro(pc.inverse(' velvet setup '));
  const root = findRepoRoot();
  const paths = repoPaths(root);

  log.step('Preflight');
  if (!reportChecks(await basePreflight({ needGh: true }))) fail('Fix the failing checks above and re-run.');

  const existing = await loadConfig(root);
  let reuse = false;
  if (existing) {
    const mode = await askSelect(
      `Existing configuration found (${existing.cloud}, ${configuredEnvs(existing).join(' + ')}, ${existing.domain})`,
      [
        { value: 'reuse', label: 'Reuse as-is', hint: 'resume / re-run remaining steps' },
        { value: 'change', label: 'Review and change answers', hint: 'add env, change region/size/email ...' },
      ],
      'reuse',
    );
    reuse = mode === 'reuse';
  }

  const cloud = (flags.cloud ?? (reuse ? existing?.cloud : undefined)) as CloudId | undefined;
  const chosenCloud =
    cloud ??
    (await askSelect<CloudId>(
      'Cloud provider',
      CLOUD_IDS.map((id) => ({ value: id, label: getAdapter(id).label })),
      existing?.cloud ?? 'aws',
    ));
  const adapter = getAdapter(chosenCloud);
  if (existing && existing.cloud !== chosenCloud) {
    log.warn(`Switching cloud from ${existing.cloud} to ${chosenCloud}. Existing ${existing.cloud} resources are NOT removed (use \`velvet destroy\`).`);
  }
  log.step(`${adapter.label} preflight`);
  if (!reportChecks(await adapter.preflight())) fail(`Log in to the ${adapter.cliName} CLI and re-run.`);

  const cfg =
    reuse && existing && existing.cloud === chosenCloud ? existing : await promptConfig(root, adapter, existing?.cloud === chosenCloud ? existing : undefined);
  await saveConfig(root, cfg);
  log.success(`Saved ${pc.cyan('.velvet/config.json')}`);

  const unignored = await unignoredPaths(root);
  if (unignored.length) {
    log.warn(
      `These paths are not git-ignored: ${unignored.join(', ')}\nAsk the repo owner to add to the root .gitignore:\n${GITIGNORE_HINT}`,
    );
  }
  await ensureEnvLocal(paths.envLocal);

  for (const env of configuredEnvs(cfg)) {
    const envCfg = cfg.envs[env];
    if (!envCfg) continue;
    const ctx: Ctx = { root, cfg, env, envCfg };
    await setupEnv(ctx, adapter, flags);
  }

  try {
    await setVariables(cfg.githubRepo, { CLOUD_PROVIDER: cfg.cloud });
  } catch (err) {
    log.warn(`Could not set repo variable CLOUD_PROVIDER: ${(err as Error).message}`);
  }

  note(
    [
      `1. Create the DNS records printed above at your DNS host (validation records first).`,
      `2. Commit ${pc.cyan(`infra/${cfg.cloud}/envs/`)} and ${pc.cyan('.velvet/config.json')} (no secrets inside).`,
      `3. Set any secrets still ${pc.yellow('__SET_ME__')}: ${pc.cyan('pnpm velvet secrets set')}`,
      `   Register the webhook URLs above in the Razorpay / RazorpayX / Cashfree dashboards.`,
      `4. Deploy staging: push to main (deploy.yml) or run ${pc.cyan('pnpm velvet deploy staging')}.`,
      `5. Prod deploys on tags ${pc.cyan('v*')} after environment approval.`,
      `6. Verify anytime: ${pc.cyan('pnpm velvet doctor --dns')}`,
    ].join('\n'),
    'Next steps',
  );
  outro('Setup complete.');
}

async function setupEnv(ctx: Ctx, adapter: CloudAdapter, flags: SetupFlags): Promise<void> {
  const { root, cfg, env, envCfg } = ctx;
  const paths = repoPaths(root);
  const tofu = new Tofu(ctx, adapter);
  log.step(pc.bold(`Environment: ${env} (${adapter.id} ${envCfg.region})`));

  if (!reportChecks(await adapter.preflight(envCfg))) fail(`Cloud CLI is not logged in to the account configured for ${env}.`);

  await writeHclFile(paths.bootstrapTfvars(adapter.id, env), adapter.bootstrapVars(ctx));

  if (!envCfg.bootstrapMigrated) {
    const go = await askConfirm(
      `Bootstrap ${adapter.id}/${env}: creates the state backend and the GitHub OIDC deploy identity. Continue?`,
      true,
    );
    if (!go) fail('Bootstrap is required before the stack can be planned.');
    await tofu.initBootstrapLocal();
    await tofu.applyBootstrap();
    const outputs = await tofu.bootstrapOutputs();
    const missing = REQUIRED_BOOTSTRAP_OUTPUTS[adapter.id].filter((k) => !outputs[k]);
    if (missing.length) fail(`Bootstrap outputs missing: ${missing.join(', ')}. Was the apply completed?`);
    envCfg.bootstrapOutputs = outputs;
    await saveConfig(root, cfg);
    await writeHclFile(paths.backendHcl(adapter.id, env), adapter.backendHcl(ctx));
    log.step('Migrating bootstrap state into the remote backend');
    await tofu.migrateBootstrap();
    envCfg.bootstrapMigrated = true;
    await saveConfig(root, cfg);
    log.success(`Bootstrap for ${env} done; state migrated.`);
  } else {
    await writeHclFile(paths.backendHcl(adapter.id, env), adapter.backendHcl(ctx));
    if (flags.rebootstrap) {
      await tofu.withRemoteBootstrap(async () => {
        await tofu.applyBootstrap();
        envCfg.bootstrapOutputs = { ...envCfg.bootstrapOutputs, ...(await tofu.bootstrapOutputs()) };
      });
      await saveConfig(root, cfg);
      await writeHclFile(paths.backendHcl(adapter.id, env), adapter.backendHcl(ctx));
    } else {
      log.info(`Bootstrap for ${env} already migrated (use --rebootstrap to re-apply).`);
    }
  }

  await writeHclFile(paths.tfvars(adapter.id, env), adapter.stackVars(ctx));
  log.success(`Wrote infra/${adapter.id}/envs/${env}/{terraform.tfvars,bootstrap.tfvars,backend.hcl}`);

  await tofu.initStack();
  await tofu.applyStack({ targets: ['module.registry', 'module.secrets', 'module.certs'] });
  const outs = await tofu.stackOutputs();

  if (outs.app_secret_refs) {
    log.step(`Seeding secrets for ${env}`);
    await seedSecrets(ctx, adapter, outs.app_secret_refs, { force: flags.force });
  } else {
    log.warn('app_secret_refs output not available yet; run `pnpm velvet secrets set` after the first deploy.');
  }

  try {
    await ensureEnvironment(cfg.githubRepo, env);
    await setVariables(cfg.githubRepo, adapter.githubVars(ctx), env);
    log.success(`GitHub environment "${env}" configured on ${cfg.githubRepo}`);
  } catch (err) {
    log.warn(`GitHub configuration failed for ${env}: ${(err as Error).message}`);
  }

  printDnsRecords(`DNS validation records (${env})`, outs.dns_validation_records);
  if (outs.dns_records?.length) printDnsRecords(`DNS records (${env})`, outs.dns_records);

  const apiUrl = outs.api_url ?? `https://${hostnames(cfg).api}`;
  note(
    webhookUrls(apiUrl)
      .map((w) => `${w.provider.padEnd(22)} ${w.url}`)
      .join('\n'),
    `Webhook URLs to register (${env})`,
  );
}

async function promptConfig(root: string, adapter: CloudAdapter, prev: VelvetConfig | undefined): Promise<VelvetConfig> {
  const detected = await detectRepo(root);
  const githubRepo = await askText({
    message: 'GitHub repository (owner/name)',
    initial: prev?.githubRepo ?? detected,
    validate: (v) => (/^[\w.-]+\/[\w.-]+$/.test(v) ? undefined : 'owner/name expected'),
  });
  const project = await askText({
    message: 'Resource name prefix',
    initial: prev?.project ?? 'velvet',
    validate: (v) => (/^[a-z][a-z0-9]{1,11}$/.test(v) ? undefined : 'lowercase letters/digits, 2-12 chars'),
  });
  const domain = (
    await askText({
      message: 'Root domain',
      initial: prev?.domain,
      placeholder: 'velvetpitch.in',
      validate: (v) => (domainRe.test(v.toLowerCase()) ? undefined : 'e.g. velvetpitch.in'),
    })
  ).toLowerCase();
  const sub = async (message: string, initial: string) =>
    (await askText({ message, initial, validate: (v) => (labelRe.test(v) ? undefined : 'single DNS label') })).toLowerCase();
  const subdomains = {
    api: await sub(`API subdomain (.${domain})`, prev?.subdomains.api ?? 'api'),
    web: await sub(`Brand web subdomain (.${domain})`, prev?.subdomains.web ?? 'app'),
    admin: await sub(`Admin subdomain (.${domain})`, prev?.subdomains.admin ?? 'admin'),
    cdn: await sub(`CDN / media subdomain (.${domain})`, prev?.subdomains.cdn ?? 'cdn'),
  };

  const provider = await askSelect<EmailProvider>(
    'Email provider',
    adapter.emailProviders.map((p) => ({ value: p, label: EMAIL_LABELS[p] })),
    prev && adapter.emailProviders.includes(prev.email.provider) ? prev.email.provider : adapter.emailProviders[0],
  );
  const senderDomain = (
    await askText({
      message: 'Email sender domain (SPF/DKIM are published here)',
      initial: prev?.email.senderDomain ?? `mail.${domain}`,
      validate: (v) => (domainRe.test(v.toLowerCase()) ? undefined : 'domain expected'),
    })
  ).toLowerCase();
  const from = await askText({
    message: 'Sender address',
    initial: prev?.email.from ?? `no-reply@${senderDomain}`,
    validate: (v) => (emailRe.test(v) && v.toLowerCase().endsWith(`@${senderDomain}`) ? undefined : `must be an address @${senderDomain}`),
  });

  const envs = await askMulti<EnvName>(
    'Environments',
    ENV_NAMES.map((e) => ({ value: e, label: e, hint: e === 'prod' ? 'HA preset, approval-gated' : 'small preset, deploys on main' })),
    prev ? configuredEnvs(prev) : ['staging', 'prod'],
  );

  const accounts = await adapter.listAccounts();
  const envConfigs: Partial<Record<EnvName, EnvConfig>> = {};
  const accountsWithOidc = new Set<string>();

  for (const env of ENV_NAMES.filter((e) => envs.includes(e))) {
    log.step(pc.bold(`Environment: ${env}`));
    const old = prev?.envs[env];
    const oldAccount = old?.accountId ?? old?.subscriptionId ?? old?.projectId;
    const accountId = await askSelect<string>(
      adapter.id === 'aws' ? 'AWS account' : adapter.id === 'azure' ? 'Azure subscription' : 'GCP project',
      accounts.map((a) => ({ value: a.id, label: a.label })),
      oldAccount && accounts.some((a) => a.id === oldAccount) ? oldAccount : accounts[0]?.id,
    );
    const account = accounts.find((a) => a.id === accountId);
    if (!account) fail(`Unknown account ${accountId}`);

    const envCfg: EnvConfig = {
      region: '',
      drRegion: '',
      sizePreset: old?.sizePreset ?? (env === 'prod' ? 'ha' : 'small'),
      logLevel: old?.logLevel ?? 'info',
      bootstrapMigrated: old?.bootstrapMigrated ?? false,
      bootstrapOutputs: old?.bootstrapOutputs ?? {},
      adminAllowedCidrs: old?.adminAllowedCidrs ?? [],
      alarmEmail: old?.alarmEmail ?? '',
      adminHostEnabled: old?.adminHostEnabled ?? true,
      cashfreeEnv: old?.cashfreeEnv ?? (env === 'prod' ? 'production' : 'sandbox'),
      app: old?.app ?? {
        razorpayKeyId: '',
        razorpayxAccountNo: '',
        metaAppId: '',
        fcmProjectId: '',
        otpProvider: 'msg91',
        kycProvider: 'cashfree',
        paymentProviders: [],
      },
      ...(old?.route53ZoneId ? { route53ZoneId: old.route53ZoneId } : {}),
      ...(old?.frontdoorSku ? { frontdoorSku: old.frontdoorSku } : {}),
    };
    adapter.applyAccountChoice(envCfg, account);
    if (old?.bootstrapMigrated && oldAccount && oldAccount !== accountId) {
      log.warn(`${env}: account changed (${oldAccount} -> ${accountId}); bootstrap will run again in the new account.`);
      envCfg.bootstrapMigrated = false;
      envCfg.bootstrapOutputs = {};
    }

    const regions = await adapter.listRegions(envCfg);
    envCfg.region = await askSelect(
      'Primary region (India only, DPDP/RBI residency)',
      regions.map((r) => ({ value: r, label: r, hint: r === adapter.defaultRegion ? 'recommended' : undefined })),
      old?.region && regions.includes(old.region) ? old.region : adapter.defaultRegion,
    );
    envCfg.drRegion = adapter.drRegionFor(envCfg.region);
    if (old?.bootstrapMigrated && old.region !== envCfg.region) {
      log.warn(`${env}: region change ${old.region} -> ${envCfg.region} recreates regional resources on the next apply.`);
    }
    log.info(`DR region: ${envCfg.drRegion}`);

    envCfg.sizePreset = await askSelect<EnvConfig['sizePreset']>(
      'Size preset',
      [
        { value: 'small', label: 'small', hint: 'single-AZ data tier, minimal replicas' },
        { value: 'ha', label: 'ha', hint: 'multi-AZ / zone-redundant, autoscaling' },
      ],
      envCfg.sizePreset,
    );

    if (adapter.id === 'aws') {
      envCfg.createGithubOidcProvider = !accountsWithOidc.has(accountId);
      accountsWithOidc.add(accountId);
      const zone = await askText({
        message: 'Route 53 hosted zone id for the domain (optional; lets the stack create DNS records)',
        initial: old?.route53ZoneId ?? '',
        optional: true,
        validate: (v) => (/^Z[A-Z0-9]{4,32}$/.test(v) ? undefined : 'e.g. Z0123456789ABCDEF'),
      });
      envCfg.route53ZoneId = zone || undefined;
    }
    if (adapter.id === 'azure') {
      envCfg.frontdoorSku = await askSelect<NonNullable<EnvConfig['frontdoorSku']>>(
        'Front Door tier',
        [
          { value: 'Premium_AzureFrontDoor', label: 'Premium', hint: 'managed WAF rules + bot protection (~$330/mo)' },
          { value: 'Standard_AzureFrontDoor', label: 'Standard', hint: 'custom WAF rules only (~$35/mo)' },
        ],
        envCfg.frontdoorSku ?? (env === 'prod' ? 'Premium_AzureFrontDoor' : 'Standard_AzureFrontDoor'),
      );
    }

    const cidrs = await askText({
      message: 'Admin console IP allow-list (comma-separated CIDRs, empty = SSO+MFA only)',
      initial: envCfg.adminAllowedCidrs.join(', '),
      optional: true,
      validate: (v) => {
        const bad = v.split(',').map((s) => s.trim()).filter((s) => s && !cidrRe.test(s));
        return bad.length ? `Invalid CIDR: ${bad.join(', ')}` : undefined;
      },
    });
    envCfg.adminAllowedCidrs = cidrs.split(',').map((s) => s.trim()).filter(Boolean);
    envCfg.alarmEmail = await askText({
      message: 'Alarm / on-call email',
      initial: envCfg.alarmEmail || undefined,
      validate: (v) => (emailRe.test(v) ? undefined : 'email expected'),
    });

    envCfg.adminHostEnabled = await askConfirm(
      `Serve the admin console on ${subdomains.admin}.${domain} as well as ${subdomains.web}.${domain}/admin?`,
      envCfg.adminHostEnabled,
    );

    const currentPayments = envCfg.app.paymentProviders;
    const paymentChoice = await askSelect<PaymentChoice>(
      'Payment providers to configure now (others stay __SET_ME__ and are reported unconfigured)',
      [
        { value: 'razorpay', label: 'Razorpay', hint: 'PG + RazorpayX payouts' },
        { value: 'cashfree', label: 'Cashfree', hint: 'PG + Payouts v2 + Secure ID' },
        { value: 'both', label: 'Both' },
        { value: 'none', label: 'None for now' },
      ],
      currentPayments.length === 2 ? 'both' : currentPayments[0] ?? 'none',
    );
    const paymentProviders: PaymentProvider[] =
      paymentChoice === 'both' ? ['razorpay', 'cashfree'] : paymentChoice === 'none' ? [] : [paymentChoice];

    if (paymentProviders.includes('cashfree')) {
      envCfg.cashfreeEnv = await askSelect<EnvConfig['cashfreeEnv']>(
        'Cashfree environment',
        [
          { value: 'sandbox', label: 'sandbox', hint: 'test credentials' },
          { value: 'production', label: 'production', hint: 'live credentials' },
        ],
        envCfg.cashfreeEnv,
      );
    }

    log.info('Non-secret app identifiers (leave empty to fill later; re-run setup to change):');
    const usesRazorpay = paymentProviders.includes('razorpay');
    envCfg.app = {
      paymentProviders,
      razorpayKeyId: usesRazorpay
        ? await askText({ message: 'Razorpay key id (rzp_test_... / rzp_live_...)', initial: envCfg.app.razorpayKeyId, optional: true })
        : envCfg.app.razorpayKeyId,
      razorpayxAccountNo: usesRazorpay
        ? await askText({ message: 'RazorpayX account number', initial: envCfg.app.razorpayxAccountNo, optional: true })
        : envCfg.app.razorpayxAccountNo,
      metaAppId: await askText({ message: 'Meta (Instagram) app id', initial: envCfg.app.metaAppId, optional: true }),
      fcmProjectId: await askText({
        message: 'Firebase project id (FCM)',
        initial: envCfg.app.fcmProjectId || (adapter.id === 'gcp' ? envCfg.projectId ?? '' : ''),
        optional: true,
      }),
      otpProvider: await askSelect<EnvConfig['app']['otpProvider']>(
        'OTP provider',
        [
          { value: 'msg91', label: 'MSG91' },
          { value: 'gupshup', label: 'Gupshup' },
        ],
        envCfg.app.otpProvider,
      ),
      kycProvider: await askSelect<EnvConfig['app']['kycProvider']>(
        'KYC vendor',
        [
          { value: 'cashfree', label: 'Cashfree Secure ID' },
          { value: 'signzy', label: 'Signzy' },
          { value: 'idfy', label: 'IDfy' },
        ],
        envCfg.app.kycProvider,
      ),
    };
    envConfigs[env] = envCfg;
  }

  return VelvetConfigSchema.parse({
    version: 1,
    project,
    cloud: adapter.id,
    githubRepo,
    domain,
    subdomains,
    email: { provider, from, senderDomain },
    envs: envConfigs,
  });
}

async function ensureEnvLocal(file: string): Promise<void> {
  const defaults: [string, string][] = [
    ['NODE_ENV', 'development'],
    ['APP_ENV', 'local'],
    ['CLOUD_PROVIDER', 'local'],
    ['LOG_LEVEL', 'debug'],
    ['PUBLIC_API_URL', 'http://localhost:8080'],
    ['PUBLIC_WEB_URL', 'http://localhost:8080'],
    ['PUBLIC_ADMIN_URL', 'http://localhost:8080/admin'],
    ['DATABASE_URL', 'postgres://velvet:velvet@localhost:5432/velvet'],
    ['DIRECT_DATABASE_URL', 'postgres://velvet:velvet@localhost:5432/velvet'],
    ['REDIS_URL', 'redis://localhost:6379'],
    ['REDIS_TLS', 'false'],
    ['REDIS_CLUSTER', 'false'],
    ['QUEUE_PREFIX', '{velvet}'],
    ['JWT_PRIVATE_KEY', `"${localJwtForEnvFile()}"`],
  ];
  const present = new Set<string>();
  if (existsSync(file)) {
    for (const line of (await readFile(file, 'utf8')).split('\n')) {
      const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=/.exec(line);
      if (m?.[1]) present.add(m[1]);
    }
  }
  const missing = defaults.filter(([k]) => !present.has(k));
  if (missing.length > 0) {
    const body = missing.map(([k, v]) => `${k}=${v}`).join('\n');
    if (existsSync(file)) {
      await appendFile(file, `\n${body}\n`, 'utf8');
    } else {
      await writeFile(file, `${body}\n`, { encoding: 'utf8', mode: 0o600 });
    }
    log.success(`.env.local: added ${missing.length} key(s) (CLOUD_PROVIDER=local, docker-compose postgres + valkey)`);
  }
  log.info(
    'Third-party emulators (storage, email, payments, social, OTP, KYC, push) are provided by plugin/, not by the main project. See plugin/README.md.',
  );
}
