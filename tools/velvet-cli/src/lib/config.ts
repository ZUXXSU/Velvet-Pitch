import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import { CLOUD_IDS, ENV_NAMES } from './clouds/types.js';
import type { EnvName } from './clouds/types.js';
import { repoPaths } from './paths.js';

const hostLabel = z
  .string()
  .regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/, 'Must be a single DNS label (a-z, 0-9, -)');

export const AppConfigSchema = z.object({
  razorpayKeyId: z.string(),
  razorpayxAccountNo: z.string(),
  metaAppId: z.string(),
  fcmProjectId: z.string(),
  otpProvider: z.enum(['msg91', 'gupshup']),
  kycProvider: z.enum(['cashfree', 'signzy', 'idfy']),
  paymentProviders: z.array(z.enum(['razorpay', 'cashfree'])).default([]),
});
export type AppConfig = z.infer<typeof AppConfigSchema>;

export const EnvConfigSchema = z.object({
  accountId: z.string().optional(),
  awsProfile: z.string().optional(),
  createGithubOidcProvider: z.boolean().optional(),
  route53ZoneId: z.string().optional(),
  subscriptionId: z.string().optional(),
  tenantId: z.string().optional(),
  frontdoorSku: z.enum(['Premium_AzureFrontDoor', 'Standard_AzureFrontDoor']).optional(),
  projectId: z.string().optional(),
  region: z.string().min(1),
  drRegion: z.string().min(1),
  sizePreset: z.enum(['small', 'ha']),
  logLevel: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']),
  bootstrapMigrated: z.boolean(),
  bootstrapOutputs: z.record(z.string(), z.string()),
  adminAllowedCidrs: z.array(
    z.string().regex(/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$|^[0-9a-fA-F:]+\/\d{1,3}$/, 'CIDR expected'),
  ),
  alarmEmail: z.email(),
  adminHostEnabled: z.boolean().default(true),
  cashfreeEnv: z.enum(['sandbox', 'production']).default('production'),
  app: AppConfigSchema,
});
export type EnvConfig = z.infer<typeof EnvConfigSchema>;

export const VelvetConfigSchema = z.object({
  version: z.literal(1),
  project: z.string().regex(/^[a-z][a-z0-9]{1,11}$/, 'lowercase, 2-12 chars'),
  cloud: z.enum(CLOUD_IDS),
  githubRepo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'owner/name expected'),
  domain: z
    .string()
    .regex(
      /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
      'Lowercase domain expected, e.g. velvetpitch.in',
    ),
  subdomains: z.object({ api: hostLabel, web: hostLabel, admin: hostLabel, cdn: hostLabel }),
  email: z.object({
    provider: z.enum(['ses', 'acs', 'resend', 'postmark', 'smtp']),
    from: z.email(),
    senderDomain: z.string().min(3),
  }),
  envs: z.partialRecord(z.enum(ENV_NAMES), EnvConfigSchema),
});
export type VelvetConfig = z.infer<typeof VelvetConfigSchema>;

export async function loadConfig(root: string): Promise<VelvetConfig | undefined> {
  const file = repoPaths(root).configFile;
  if (!existsSync(file)) return undefined;
  const raw: unknown = JSON.parse(await readFile(file, 'utf8'));
  const parsed = VelvetConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`.velvet/config.json is invalid:\n${issues}`);
  }
  return parsed.data;
}

export async function saveConfig(root: string, cfg: VelvetConfig): Promise<void> {
  const valid = VelvetConfigSchema.parse(cfg);
  const file = repoPaths(root).configFile;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(valid, null, 2)}\n`, 'utf8');
}

export async function requireConfig(root: string): Promise<VelvetConfig> {
  const cfg = await loadConfig(root);
  if (!cfg) throw new Error('No .velvet/config.json found. Run `pnpm velvet setup` first.');
  return cfg;
}

export function configuredEnvs(cfg: VelvetConfig): EnvName[] {
  return ENV_NAMES.filter((e) => cfg.envs[e] !== undefined);
}

export function requireEnv(cfg: VelvetConfig, env: string | undefined): { env: EnvName; envCfg: EnvConfig } {
  const name = (env ?? '') as EnvName;
  if (!ENV_NAMES.includes(name)) {
    throw new Error(`Unknown environment "${env ?? ''}". Expected one of: ${ENV_NAMES.join(', ')}.`);
  }
  const envCfg = cfg.envs[name];
  if (!envCfg) throw new Error(`Environment "${name}" is not configured. Run \`pnpm velvet setup\`.`);
  return { env: name, envCfg };
}

export function hostnames(cfg: VelvetConfig): { api: string; web: string; admin: string; cdn: string } {
  return {
    api: `${cfg.subdomains.api}.${cfg.domain}`,
    web: `${cfg.subdomains.web}.${cfg.domain}`,
    admin: `${cfg.subdomains.admin}.${cfg.domain}`,
    cdn: `${cfg.subdomains.cdn}.${cfg.domain}`,
  };
}
