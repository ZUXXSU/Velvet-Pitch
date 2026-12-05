import nodemailer from 'nodemailer';

const appEnv = (process.env.APP_ENV ?? '').trim().toLowerCase();
if (appEnv !== 'local' && appEnv !== 'test') {
  process.stderr.write(`[az-mail-forwarder] refusing to start: APP_ENV must be one of local|test (got "${appEnv || 'unset'}")\n`);
  process.exit(78);
}

type Address = { address?: string; displayName?: string };
type Attachment = { name?: string; contentType?: string; contentInBase64?: string };
type AcsMessage = {
  senderAddress?: string;
  recipients?: { to?: Address[]; cc?: Address[]; bcc?: Address[] };
  content?: { subject?: string; plainText?: string; html?: string };
  replyTo?: Address[];
  headers?: Record<string, string>;
  attachments?: Attachment[];
};
type Captured = Record<string, unknown> & { id?: string; operationId?: string; messageId?: string };

const base = (process.env.FLOCI_AZ_URL ?? 'https://floci-az:4577').replace(/\/$/, '');
const interval = Number(process.env.POLL_INTERVAL_MS ?? '2000');
const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? 'mailpit',
  port: Number(process.env.SMTP_PORT ?? '1025'),
  secure: false,
  ignoreTLS: true,
});
const forwarded = new Set<string>();

function log(text: string): void {
  process.stdout.write(`[az-mail-forwarder] ${text}\n`);
}

function items(body: unknown): Captured[] {
  if (Array.isArray(body)) return body as Captured[];
  if (body && typeof body === 'object') {
    const o = body as Record<string, unknown>;
    for (const key of ['value', 'messages', 'emailMessages', 'items']) {
      if (Array.isArray(o[key])) return o[key] as Captured[];
    }
  }
  return [];
}

function idOf(item: Captured): string {
  return String(item.id ?? item.operationId ?? item.messageId ?? JSON.stringify(item));
}

function messageOf(item: Captured): AcsMessage {
  for (const key of ['message', 'request', 'payload', 'body', 'email']) {
    const v = item[key];
    if (v && typeof v === 'object') return v as AcsMessage;
    if (typeof v === 'string') {
      try {
        return JSON.parse(v) as AcsMessage;
      } catch {
        continue;
      }
    }
  }
  return item as AcsMessage;
}

function addresses(list: Address[] | undefined): string[] {
  return (list ?? [])
    .filter((a) => a.address)
    .map((a) => (a.displayName ? `"${a.displayName.replace(/"/g, '')}" <${a.address}>` : String(a.address)));
}

async function forward(id: string, msg: AcsMessage): Promise<void> {
  const to = addresses(msg.recipients?.to);
  const cc = addresses(msg.recipients?.cc);
  const bcc = addresses(msg.recipients?.bcc);
  if (to.length + cc.length + bcc.length === 0) {
    log(`skip ${id}: no recipients`);
    return;
  }
  await transport.sendMail({
    from: msg.senderAddress ?? 'no-reply@velvet.local',
    to,
    cc,
    bcc,
    replyTo: addresses(msg.replyTo),
    subject: msg.content?.subject ?? '(no subject)',
    text: msg.content?.plainText,
    html: msg.content?.html,
    headers: { ...(msg.headers ?? {}), 'X-Velvet-Source': 'floci-az-acs', 'X-Floci-Message-Id': id },
    attachments: (msg.attachments ?? [])
      .filter((a) => a.contentInBase64)
      .map((a) => ({
        filename: a.name ?? 'attachment',
        contentType: a.contentType,
        content: Buffer.from(String(a.contentInBase64), 'base64'),
      })),
  });
  log(`forwarded ${id} to ${[...to, ...cc, ...bcc].join(', ')}`);
}

async function remove(id: string): Promise<void> {
  try {
    await fetch(`${base}/emailMessages/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    return;
  }
}

async function poll(): Promise<void> {
  const res = await fetch(`${base}/emailMessages`, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`GET /emailMessages ${res.status}`);
  for (const item of items(await res.json())) {
    const id = idOf(item);
    if (forwarded.has(id)) continue;
    await forward(id, messageOf(item));
    forwarded.add(id);
    await remove(id);
  }
}

let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopping = true;
  });
}

log(`polling ${base}/emailMessages every ${interval}ms`);
while (!stopping) {
  try {
    await poll();
  } catch (err) {
    log(`poll failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  await new Promise((r) => setTimeout(r, interval));
}
transport.close();
process.exit(0);
