import { getAdapter, type CloudAdapter, type Ctx } from './clouds/index.js';
import { configuredEnvs, requireConfig, requireEnv, type VelvetConfig } from './config.js';
import { findRepoRoot } from './paths.js';
import { Tofu } from './tofu.js';
import { askSelect } from './ui.js';

export interface EnvContext {
  root: string;
  cfg: VelvetConfig;
  adapter: CloudAdapter;
  ctx: Ctx;
  tofu: Tofu;
}

export async function loadEnvContext(envArg?: string): Promise<EnvContext> {
  const root = findRepoRoot();
  const cfg = await requireConfig(root);
  let envName = envArg;
  if (!envName) {
    const envs = configuredEnvs(cfg);
    envName = await askSelect(
      'Environment',
      envs.map((e) => ({ value: e, label: e })),
      envs[0],
    );
  }
  const { env, envCfg } = requireEnv(cfg, envName);
  const adapter = getAdapter(cfg.cloud);
  const ctx: Ctx = { root, cfg, env, envCfg };
  return { root, cfg, adapter, ctx, tofu: new Tofu(ctx, adapter) };
}

export async function httpHealthy(
  url: string,
  attempts = 1,
  delayMs = 10_000,
  follow = false,
): Promise<{ ok: boolean; detail: string }> {
  let detail = '';
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: follow ? 'follow' : 'manual' });
      detail = `HTTP ${res.status}`;
      if (res.status === 200) return { ok: true, detail };
    } catch (err) {
      detail = (err as Error).message;
    }
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, delayMs));
  }
  return { ok: false, detail };
}
