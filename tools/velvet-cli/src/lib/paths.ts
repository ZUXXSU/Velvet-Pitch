import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { CloudId, EnvName } from './clouds/types.js';

export function findRepoRoot(start: string = process.env.INIT_CWD ?? process.cwd()): string {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) return dir;
    if (existsSync(join(dir, 'infra', 'contract', 'outputs.md')) && existsSync(join(dir, 'tools', 'velvet-cli'))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error(`Could not find the Velvet Pitch repository root (pnpm-workspace.yaml) above ${start}.`);
    }
    dir = parent;
  }
}

export interface RepoPaths {
  root: string;
  velvetDir: string;
  configFile: string;
  stateDir: string;
  envLocal: string;
  tfDataDir(cloud: CloudId, kind: 'stack' | 'bootstrap', env: EnvName): string;
  bootstrapLocalState(cloud: CloudId, env: EnvName): string;
  cloudDir(cloud: CloudId): string;
  stackDir(cloud: CloudId): string;
  bootstrapDir(cloud: CloudId): string;
  bootstrapOverride(cloud: CloudId): string;
  envDir(cloud: CloudId, env: EnvName): string;
  tfvars(cloud: CloudId, env: EnvName): string;
  bootstrapTfvars(cloud: CloudId, env: EnvName): string;
  backendHcl(cloud: CloudId, env: EnvName): string;
}

export function repoPaths(root: string): RepoPaths {
  const velvetDir = join(root, '.velvet');
  const cloudDir = (cloud: CloudId) => join(root, 'infra', cloud);
  const envDir = (cloud: CloudId, env: EnvName) => join(cloudDir(cloud), 'envs', env);
  return {
    root,
    velvetDir,
    configFile: join(velvetDir, 'config.json'),
    stateDir: join(velvetDir, 'state'),
    envLocal: join(root, '.env.local'),
    tfDataDir: (cloud, kind, env) => join(velvetDir, 'tf', `${cloud}-${kind}-${env}`),
    bootstrapLocalState: (cloud, env) => join(velvetDir, 'state', `${cloud}-bootstrap-${env}.tfstate`),
    cloudDir,
    stackDir: (cloud) => join(cloudDir(cloud), 'stack'),
    bootstrapDir: (cloud) => join(cloudDir(cloud), 'bootstrap'),
    bootstrapOverride: (cloud) => join(cloudDir(cloud), 'bootstrap', 'backend_override.tf'),
    envDir,
    tfvars: (cloud, env) => join(envDir(cloud, env), 'terraform.tfvars'),
    bootstrapTfvars: (cloud, env) => join(envDir(cloud, env), 'bootstrap.tfvars'),
    backendHcl: (cloud, env) => join(envDir(cloud, env), 'backend.hcl'),
  };
}
