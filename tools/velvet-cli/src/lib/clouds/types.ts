import type { EnvConfig, VelvetConfig } from '../config.js';
import type { Check } from '../preflight.js';
import type { HclValue } from '../tfvars.js';
import type { StackOutputs } from '../tofu.js';

export const CLOUD_IDS = ['aws', 'azure', 'gcp'] as const;
export type CloudId = (typeof CLOUD_IDS)[number];

export const ENV_NAMES = ['staging', 'prod'] as const;
export type EnvName = (typeof ENV_NAMES)[number];

export type BackendType = 's3' | 'azurerm' | 'gcs';
export type EmailProvider = 'ses' | 'acs' | 'resend' | 'postmark' | 'smtp';

export interface AccountChoice {
  id: string;
  label: string;
  extra: Record<string, string>;
}

export interface Ctx {
  root: string;
  cfg: VelvetConfig;
  env: EnvName;
  envCfg: EnvConfig;
}

export interface ImageSpec {
  dockerfile: string;
  context: string;
}

export interface CloudAdapter {
  readonly id: CloudId;
  readonly label: string;
  readonly cliName: string;
  readonly defaultRegion: string;
  readonly backendType: BackendType;
  readonly imagePlatform: 'linux/arm64' | 'linux/amd64';
  readonly emailProviders: readonly EmailProvider[];
  readonly extraImages: Readonly<Record<string, ImageSpec>>;

  drRegionFor(region: string): string;
  preflight(envCfg?: EnvConfig): Promise<Check[]>;
  listAccounts(): Promise<AccountChoice[]>;
  listRegions(envCfg: EnvConfig): Promise<string[]>;
  applyAccountChoice(envCfg: EnvConfig, choice: AccountChoice): void;

  cliEnv(envCfg: EnvConfig): Record<string, string>;

  bootstrapVars(ctx: Ctx): Record<string, HclValue>;
  backendHcl(ctx: Ctx): Record<string, HclValue>;
  stackVars(ctx: Ctx): Record<string, HclValue>;
  githubVars(ctx: Ctx): Record<string, string>;
  deployIdentityFrom(bootstrapOutputs: Record<string, string>): string;

  writeSecret(ctx: Ctx, ref: string, value: string): Promise<void>;
  readSecret(ctx: Ctx, ref: string): Promise<string | undefined>;
  imageLogin(ctx: Ctx, registry: string): Promise<void>;
  runMigrate(ctx: Ctx, outputs: StackOutputs): Promise<void>;
  waitStable(ctx: Ctx, outputs: StackOutputs): Promise<void>;
  restartServices(ctx: Ctx, outputs: StackOutputs): Promise<void>;
  purgeCdn(ctx: Ctx, outputs: StackOutputs): Promise<void>;
}

export function splitList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
