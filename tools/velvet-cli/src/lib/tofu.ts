import { existsSync } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { CloudAdapter, Ctx } from './clouds/types.js';
import { run } from './exec.js';
import { repoPaths, type RepoPaths } from './paths.js';
import { tfBin } from './preflight.js';
import { askConfirm, log } from './ui.js';

export const DnsRecordSchema = z.object({
  name: z.string(),
  type: z.string(),
  value: z.string(),
  purpose: z.string().default(''),
});
export type DnsRecord = z.infer<typeof DnsRecordSchema>;

export const CONTRACT_OUTPUTS = [
  'app_env',
  'app_secret_refs',
  'image_registry',
  'api_url',
  'web_url',
  'admin_url',
  'cdn_url',
  'migrate_job_name',
  'deploy_identity',
  'platform',
  'dns_records',
  'dns_validation_records',
] as const;
export type ContractOutput = (typeof CONTRACT_OUTPUTS)[number];

const StringMap = z.record(z.string(), z.string());

export const StackOutputsSchema = z.object({
  app_env: StringMap,
  app_secret_refs: StringMap,
  image_registry: z.string(),
  api_url: z.string(),
  web_url: z.string(),
  admin_url: z.string(),
  cdn_url: z.string(),
  migrate_job_name: z.string(),
  deploy_identity: z.string(),
  platform: StringMap,
  dns_records: z.array(DnsRecordSchema),
  dns_validation_records: z.array(DnsRecordSchema),
});
export type StackOutputs = z.infer<typeof StackOutputsSchema>;
export type PartialOutputs = Partial<StackOutputs>;

export function requireOutputs(
  outputs: PartialOutputs,
  keys: readonly ContractOutput[] = CONTRACT_OUTPUTS,
): StackOutputs {
  const missing = keys.filter((k) => outputs[k] === undefined);
  if (missing.length) {
    throw new Error(`Stack outputs missing: ${missing.join(', ')}. Has the stack been fully applied (velvet deploy)?`);
  }
  return outputs as StackOutputs;
}

function backendBlock(type: string): string {
  return `terraform {\n  backend "${type}" {}\n}\n`;
}

export interface ApplyOptions {
  targets?: string[];
  vars?: Record<string, string>;
  autoApprove?: boolean;
  destroy?: boolean;
}

export class Tofu {
  private readonly paths: RepoPaths;

  constructor(
    private readonly ctx: Ctx,
    private readonly adapter: CloudAdapter,
  ) {
    this.paths = repoPaths(ctx.root);
  }

  private childEnv(kind: 'stack' | 'bootstrap'): Record<string, string> {
    return {
      ...this.adapter.cliEnv(this.ctx.envCfg),
      TF_DATA_DIR: this.paths.tfDataDir(this.adapter.id, kind, this.ctx.env),
      TF_IN_AUTOMATION: '1',
    };
  }

  private dir(kind: 'stack' | 'bootstrap'): string {
    return kind === 'stack' ? this.paths.stackDir(this.adapter.id) : this.paths.bootstrapDir(this.adapter.id);
  }

  private async tf(kind: 'stack' | 'bootstrap', args: string[], stream = true, reject = true) {
    const bin = await tfBin();
    await mkdir(this.paths.tfDataDir(this.adapter.id, kind, this.ctx.env), { recursive: true });
    return run(bin, [`-chdir=${this.dir(kind)}`, ...args], { env: this.childEnv(kind), stream, reject });
  }

  private stateKeyArg(): string {
    return this.adapter.backendType === 'gcs' ? `prefix=bootstrap/${this.ctx.env}` : `key=bootstrap/${this.ctx.env}.tfstate`;
  }

  async initStack(quiet = false): Promise<void> {
    const backend = this.paths.backendHcl(this.adapter.id, this.ctx.env);
    if (!existsSync(backend)) throw new Error(`Missing ${backend}. Run \`pnpm velvet setup\` first.`);
    await this.tf('stack', ['init', '-input=false', '-reconfigure', `-backend-config=${backend}`], !quiet);
  }

  async applyStack(opts: ApplyOptions = {}): Promise<boolean> {
    return this.planAndApply('stack', opts);
  }

  async stackOutputs(): Promise<PartialOutputs> {
    const r = await this.tf('stack', ['output', '-json'], false, false);
    if (r.exitCode !== 0 || !r.stdout.trim()) return {};
    const raw = JSON.parse(r.stdout) as Record<string, { value: unknown }>;
    const out: Record<string, unknown> = {};
    for (const key of CONTRACT_OUTPUTS) {
      const entry = raw[key];
      if (!entry) continue;
      const parsed = (StackOutputsSchema.shape[key] as z.ZodType).safeParse(entry.value);
      if (parsed.success) out[key] = parsed.data;
      else log.warn(`Output ${key} has an unexpected shape: ${parsed.error.issues[0]?.message ?? 'invalid'}`);
    }
    return out as PartialOutputs;
  }

  async declaredOutputs(): Promise<string[]> {
    const r = await this.tf('stack', ['output', '-json'], false, false);
    if (r.exitCode !== 0 || !r.stdout.trim()) return [];
    return Object.keys(JSON.parse(r.stdout) as Record<string, unknown>);
  }

  async initBootstrapLocal(): Promise<void> {
    const statePath = this.paths.bootstrapLocalState(this.adapter.id, this.ctx.env);
    await mkdir(this.paths.stateDir, { recursive: true });
    await this.removeOverride();
    await this.tf('bootstrap', ['init', '-input=false', '-reconfigure', `-backend-config=path=${statePath}`]);
  }

  async applyBootstrap(opts: ApplyOptions = {}): Promise<boolean> {
    return this.planAndApply('bootstrap', opts);
  }

  async bootstrapOutputs(): Promise<Record<string, string>> {
    const r = await this.tf('bootstrap', ['output', '-json'], false, false);
    if (r.exitCode !== 0 || !r.stdout.trim()) return {};
    const raw = JSON.parse(r.stdout) as Record<string, { value: unknown; sensitive?: boolean }>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v.sensitive) continue;
      if (typeof v.value === 'string' || typeof v.value === 'number' || typeof v.value === 'boolean') {
        out[k] = String(v.value);
      }
    }
    return out;
  }

  async migrateBootstrap(): Promise<void> {
    const backend = this.paths.backendHcl(this.adapter.id, this.ctx.env);
    await this.writeOverride();
    try {
      await this.tf('bootstrap', [
        'init',
        '-input=false',
        '-migrate-state',
        '-force-copy',
        `-backend-config=${backend}`,
        `-backend-config=${this.stateKeyArg()}`,
      ]);
    } finally {
      await this.removeOverride();
    }
  }

  async withRemoteBootstrap<T>(fn: () => Promise<T>): Promise<T> {
    const backend = this.paths.backendHcl(this.adapter.id, this.ctx.env);
    await this.writeOverride();
    try {
      await this.tf('bootstrap', ['init', '-input=false', '-reconfigure', `-backend-config=${backend}`, `-backend-config=${this.stateKeyArg()}`]);
      return await fn();
    } finally {
      await this.removeOverride();
    }
  }

  private async writeOverride(): Promise<void> {
    await writeFile(this.paths.bootstrapOverride(this.adapter.id), backendBlock(this.adapter.backendType), 'utf8');
  }

  private async removeOverride(): Promise<void> {
    const file = this.paths.bootstrapOverride(this.adapter.id);
    if (existsSync(file)) await unlink(file);
  }

  private async planAndApply(kind: 'stack' | 'bootstrap', opts: ApplyOptions): Promise<boolean> {
    const varFile =
      kind === 'stack'
        ? this.paths.tfvars(this.adapter.id, this.ctx.env)
        : this.paths.bootstrapTfvars(this.adapter.id, this.ctx.env);
    if (!existsSync(varFile)) throw new Error(`Missing ${varFile}. Run \`pnpm velvet setup\` first.`);
    const planFile = join(this.paths.tfDataDir(this.adapter.id, kind, this.ctx.env), opts.destroy ? 'destroy.tfplan' : 'apply.tfplan');
    const args = ['plan', '-input=false', '-detailed-exitcode', `-var-file=${varFile}`, `-out=${planFile}`];
    if (opts.destroy) args.push('-destroy');
    for (const t of opts.targets ?? []) args.push(`-target=${t}`);
    for (const [k, v] of Object.entries(opts.vars ?? {})) args.push(`-var=${k}=${v}`);
    const plan = await this.tf(kind, args, true, false);
    if (plan.exitCode === 1 || (plan.exitCode !== 0 && plan.exitCode !== 2)) {
      throw new Error(`${kind} plan failed (exit ${plan.exitCode}).`);
    }
    if (plan.exitCode === 0) {
      log.info(`${kind}: no changes.`);
      return false;
    }
    if (!opts.autoApprove) {
      const ok = await askConfirm(`Apply this ${opts.destroy ? 'DESTROY ' : ''}plan to ${this.adapter.id}/${this.ctx.env} (${kind})?`, !opts.destroy);
      if (!ok) {
        log.warn('Apply skipped.');
        return false;
      }
    }
    await this.tf(kind, ['apply', '-input=false', planFile]);
    return true;
  }
}
