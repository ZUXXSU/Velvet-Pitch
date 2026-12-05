import { readFile } from 'node:fs/promises';
import pc from 'picocolors';
import { loadEnvContext } from '../lib/context.js';
import {
  OPERATOR_SECRET_KEYS,
  SECRET_DESCRIPTIONS,
  generateJwtPrivateKey,
  isOperatorKey,
  randomSecret,
  readPemFile,
  readServiceAccountJson,
  valueFor,
  type OperatorSecretKey,
} from '../lib/secrets.js';
import { requireOutputs } from '../lib/tofu.js';
import { askConfirm, askPassword, askSelect, fail, intro, log, outro } from '../lib/ui.js';

export interface SecretsFlags {
  env?: string;
  key?: string;
  file?: string;
  restart?: boolean;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function interactiveValue(key: OperatorSecretKey, ctx: Parameters<typeof valueFor>[0]): Promise<string | undefined> {
  if (key === 'JWT_PRIVATE_KEY' || key === 'RAZORPAY_WEBHOOK_SECRET' || key === 'RAZORPAYX_WEBHOOK_SECRET') {
    const how = await askSelect(
      `${key}`,
      [
        { value: 'generate', label: 'Generate a new value', hint: key === 'JWT_PRIVATE_KEY' ? 'Ed25519 PEM; signs out all users' : 'update the webhook in the provider dashboard too' },
        { value: 'paste', label: 'Paste a value' },
      ],
      'generate',
    );
    if (how === 'generate') return key === 'JWT_PRIVATE_KEY' ? generateJwtPrivateKey() : randomSecret(32);
    return (await askPassword(SECRET_DESCRIPTIONS[key], false)) || undefined;
  }
  return valueFor(ctx, key);
}

export async function secretsSetCommand(flags: SecretsFlags): Promise<void> {
  intro(pc.inverse(' velvet secrets set '));
  const { adapter, ctx, tofu } = await loadEnvContext(flags.env);

  let key: OperatorSecretKey;
  if (flags.key) {
    if (!isOperatorKey(flags.key)) {
      fail(`${flags.key} is not operator-managed. Choose one of: ${OPERATOR_SECRET_KEYS.join(', ')}. (DATABASE_URL / REDIS_URL are written by the stack.)`);
    }
    key = flags.key;
  } else {
    key = await askSelect<OperatorSecretKey>(
      'Secret',
      OPERATOR_SECRET_KEYS.map((k) => ({ value: k, label: k, hint: SECRET_DESCRIPTIONS[k] })),
    );
  }

  let value: string | undefined;
  if (flags.file) {
    value =
      key === 'FCM_CREDENTIALS'
        ? await readServiceAccountJson(flags.file)
        : key === 'CASHFREE_PAYOUT_PUBLIC_KEY'
          ? await readPemFile(flags.file)
          : (await readFile(flags.file, 'utf8')).replace(/\r?\n$/, '');
  } else if (!process.stdin.isTTY) {
    value = await valueFor(ctx, key, await readStdin());
  } else {
    value = await interactiveValue(key, ctx);
  }
  if (!value) fail('No value provided; nothing changed.');

  await tofu.initStack(true);
  const outputs = await tofu.stackOutputs();
  const ref = outputs.app_secret_refs?.[key];
  if (!ref) fail(`app_secret_refs.${key} not found. Run \`pnpm velvet setup\` (creates module.secrets) first.`);

  await adapter.writeSecret(ctx, ref, value);
  log.success(`${key} updated for ${ctx.env} (${ref}).`);

  const restart = flags.restart ?? (await askConfirm('Restart services now so they pick up the new value?', true));
  if (restart) {
    if (!outputs.platform) {
      log.warn('Stack not fully applied yet; nothing to restart.');
    } else {
      await adapter.restartServices(ctx, requireOutputs(outputs, ['platform']));
    }
  } else {
    log.info('Services keep the old value until their next deploy/restart.');
  }
  outro('Done.');
}
