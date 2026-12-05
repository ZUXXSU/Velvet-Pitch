import { seedAzure } from './azure.ts';
import { seedGcp } from './gcp.ts';
import { log, message } from './util.ts';

const appEnv = (process.env.APP_ENV ?? '').trim().toLowerCase();
if (appEnv !== 'local' && appEnv !== 'test') {
  process.stderr.write(`[cloud-seed] refusing to start: APP_ENV must be one of local|test (got "${appEnv || 'unset'}")\n`);
  process.exit(78);
}

const targets = (process.env.SEED_TARGETS ?? 'azure,gcp')
  .split(',')
  .map((v) => v.trim())
  .filter((v) => v.length > 0);

const tasks: Record<string, () => Promise<void>> = { azure: seedAzure, gcp: seedGcp };

let failed = false;
for (const target of targets) {
  const task = tasks[target];
  if (!task) {
    log('main', `unknown target ${target}`);
    failed = true;
    continue;
  }
  try {
    await task();
    log('main', `${target} done`);
  } catch (err) {
    log('main', `${target} failed: ${message(err)}`);
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
