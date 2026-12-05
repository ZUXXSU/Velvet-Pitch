import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pc from 'picocolors';
import type { ImageSpec } from '../lib/clouds/index.js';
import { httpHealthy, loadEnvContext } from '../lib/context.js';
import { printDnsRecords } from '../lib/dns.js';
import { run } from '../lib/exec.js';
import { basePreflight, reportChecks } from '../lib/preflight.js';
import { requireOutputs } from '../lib/tofu.js';
import { fail, intro, log, outro } from '../lib/ui.js';

export interface DeployFlags {
  env?: string;
  allowDirty?: boolean;
  skipBuild?: boolean;
  tag?: string;
}

export const IMAGES: Readonly<Record<string, ImageSpec>> = {
  api: { dockerfile: 'backend/Dockerfile.api', context: '.' },
  worker: { dockerfile: 'backend/Dockerfile.worker', context: '.' },
};

async function resolveTag(root: string, flags: DeployFlags): Promise<string> {
  if (flags.tag) {
    if (!/^[\w][\w.-]{0,127}$/.test(flags.tag)) fail(`Invalid image tag: ${flags.tag}`);
    return flags.tag;
  }
  const status = await run('git', ['status', '--porcelain'], { cwd: root });
  if (status.stdout.trim() && !flags.allowDirty) {
    fail('Working tree has uncommitted changes. Commit first, or pass --allow-dirty (tag gets a -dirty suffix).');
  }
  const sha = (await run('git', ['rev-parse', 'HEAD'], { cwd: root })).stdout.trim();
  return status.stdout.trim() ? `${sha}-dirty` : sha;
}

export async function deployCommand(flags: DeployFlags): Promise<void> {
  intro(pc.inverse(' velvet deploy '));
  const { root, cfg, adapter, ctx, tofu } = await loadEnvContext(flags.env);
  log.info(`${adapter.id}/${ctx.env} -> ${cfg.subdomains.api}.${cfg.domain}`);

  const checks = [...(await basePreflight({ needGh: false, needDocker: !flags.skipBuild })), ...(await adapter.preflight(ctx.envCfg))];
  if (!reportChecks(checks)) fail('Preflight failed.');

  const tag = await resolveTag(root, flags);
  log.info(`Image tag: ${pc.cyan(tag)}`);

  await tofu.initStack();
  await tofu.applyStack({ targets: ['module.registry'] });
  const registry = (await tofu.stackOutputs()).image_registry;
  if (!registry) fail('image_registry output missing after the registry apply.');

  if (!flags.skipBuild) {
    await adapter.imageLogin(ctx, registry);
    const images: Record<string, ImageSpec> = { ...IMAGES, ...adapter.extraImages };
    for (const [name, spec] of Object.entries(images)) {
      const dockerfile = join(root, spec.dockerfile);
      if (!existsSync(dockerfile)) {
        if (name in IMAGES) fail(`Missing ${spec.dockerfile}`);
        log.warn(`Skipping ${name}: ${spec.dockerfile} not found.`);
        continue;
      }
      const ref = `${registry}/${name}:${tag}`;
      log.step(`Building ${ref} (${adapter.imagePlatform})`);
      await run(
        'docker',
        [
          'buildx',
          'build',
          '--platform',
          adapter.imagePlatform,
          '--file',
          dockerfile,
          '--tag',
          ref,
          '--label',
          `org.opencontainers.image.revision=${tag}`,
          '--label',
          `org.opencontainers.image.source=https://github.com/${cfg.githubRepo}`,
          '--provenance=false',
          '--push',
          join(root, spec.context),
        ],
        { stream: true, cwd: root },
      );
    }
  } else {
    log.warn(`--skip-build: assuming ${registry}/<image>:${tag} already exists.`);
  }

  await tofu.applyStack({ targets: ['module.migrate'], vars: { image_tag: tag } });
  const preOutputs = requireOutputs(await tofu.stackOutputs(), ['migrate_job_name', 'platform']);
  await adapter.runMigrate(ctx, preOutputs);
  log.success('Migrations applied.');

  await tofu.applyStack({ vars: { image_tag: tag } });
  const outputs = requireOutputs(await tofu.stackOutputs());
  await adapter.waitStable(ctx, outputs);

  const healthUrl = `${outputs.api_url.replace(/\/$/, '')}/v1/health`;
  log.step(`Smoke test ${healthUrl}`);
  const health = await httpHealthy(healthUrl, 30, 10_000);
  if (!health.ok) fail(`Smoke test failed: ${health.detail}. Check DNS/certificates (pnpm velvet doctor --dns) and service logs.`);
  log.success(`API healthy (${health.detail})`);
  for (const [label, url] of [
    ['brand web', outputs.web_url],
    ['admin web', outputs.admin_url],
  ] as const) {
    const r = await httpHealthy(url, 6, 10_000, true);
    if (!r.ok) fail(`${label} ${url} is not serving (${r.detail}). The api image must include build/web (tools/build-web.mjs).`);
    log.success(`${label} ${url} (${r.detail})`);
  }

  await adapter.purgeCdn(ctx, outputs);

  printDnsRecords(`DNS records (${ctx.env})`, outputs.dns_records);
  outro(`Deployed ${tag} to ${ctx.env}: ${outputs.web_url} · ${outputs.admin_url} · ${outputs.api_url}`);
}
