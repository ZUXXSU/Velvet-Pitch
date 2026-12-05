import pc from 'picocolors';
import { loadEnvContext } from '../lib/context.js';
import { repoPaths } from '../lib/paths.js';
import { askTyped, fail, intro, log, note, outro } from '../lib/ui.js';

export interface DestroyFlags {
  env?: string;
}

const PROTECTION_NOTES: Record<string, string> = {
  aws: 'RDS deletion protection, S3 buckets with objects (KYC Object Lock), AWS Backup vault recovery points and KMS key deletion windows (7-30 days) may block or delay deletion.',
  azure: 'Key Vault purge protection keeps the vault name reserved for the retention period; PG Flexible Server and storage locks/immutability policies may block deletion.',
  gcp: 'Cloud SQL deletion_protection, bucket retention policies (KYC) and Cloud KMS keys (never deleted, only versions destroyed) may block or survive deletion.',
};

export async function destroyCommand(flags: DestroyFlags): Promise<void> {
  intro(pc.inverse(pc.red(' velvet destroy ')));
  if (!flags.env) fail('Usage: velvet destroy <staging|prod>');
  const { root, cfg, adapter, ctx, tofu } = await loadEnvContext(flags.env);
  const paths = repoPaths(root);

  note(
    [
      `Cloud: ${adapter.label}`,
      `Environment: ${ctx.env} (${ctx.envCfg.region})`,
      `Destroys every resource in infra/${adapter.id}/stack for this env: compute, database (ALL DATA), cache, buckets, CDN, secrets.`,
      `Kept: bootstrap (state backend + GitHub deploy identity) and DR backup copies subject to retention.`,
      '',
      pc.yellow(PROTECTION_NOTES[adapter.id] ?? ''),
    ].join('\n'),
    pc.red('Destructive operation'),
  );

  const expected = `destroy ${cfg.project}-${ctx.env}`;
  if (!(await askTyped('Confirm stack destruction.', expected))) fail('Confirmation mismatch.');
  if (ctx.env === 'prod') {
    log.warn('Production: take a final database backup/export first (see docs/RUNBOOK.md).');
    if (!(await askTyped('Production requires a second confirmation.', cfg.domain))) fail('Confirmation mismatch.');
  }

  await tofu.initStack();
  const changed = await tofu.applyStack({ destroy: true, autoApprove: true });
  if (changed) log.success(`Stack ${adapter.id}/${ctx.env} destroyed.`);

  const bootstrapDir = paths.bootstrapDir(adapter.id);
  const keyArg = adapter.backendType === 'gcs' ? `prefix=bootstrap/${ctx.env}` : `key=bootstrap/${ctx.env}.tfstate`;
  note(
    [
      'The bootstrap (state storage + deploy identity) was kept on purpose. To remove it as well:',
      `  cd ${bootstrapDir}`,
      `  printf 'terraform {\\n  backend "${adapter.backendType}" {}\\n}\\n' > backend_override.tf`,
      `  tofu init -reconfigure -backend-config=../envs/${ctx.env}/backend.hcl -backend-config=${keyArg}`,
      '  rm backend_override.tf && tofu init -migrate-state -force-copy   # pull state back to local first',
      `  tofu destroy -var-file=../envs/${ctx.env}/bootstrap.tfvars`,
      `Then set envs.${ctx.env}.bootstrapMigrated=false in .velvet/config.json (or re-run setup).`,
    ].join('\n'),
    'Bootstrap',
  );
  outro('Done.');
}
