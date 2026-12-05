import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, adminLogin, sleep } from '../flows-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const require = createRequire(path.resolve(root, 'backend/package.json'));
const pg = require('pg');
const { Queue } = require('bullmq');
const { Redis } = require('ioredis');

const outDir = path.join(root, '.local/shots/pdf');
mkdirSync(outDir, { recursive: true });

const dbUrl = (process.env.DATABASE_URL || 'postgresql://velvet@localhost:5432/velvetpitch?schema=public').replace(/\?schema=.*$/, '');
const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const prefix = process.env.QUEUE_PREFIX || '{velvet}';
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;

const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
const queue = new Queue('pdf', { connection, prefix });

const admin = (await db.query(`SELECT id FROM users WHERE email = 'admin@velvetpitch.com'`)).rows[0];
const token = (await adminLogin()).token;

const cleanup = [];

async function cloneInvoice(srcId, lineCount) {
  const id = randomUUID();
  const cols = (await db.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'invoices' AND table_schema = current_schema() ORDER BY ordinal_position`)).rows.map((r) => r.column_name);
  const list = cols.map((c) => `"${c}"`).join(',');
  const sel = cols.map((c) => (c === 'id' ? `'${id}'::uuid` : c === 'number' ? `number || '-LONG'` : `"${c}"`)).join(',');
  await db.query(`INSERT INTO invoices (${list}) SELECT ${sel} FROM invoices WHERE id = $1`, [srcId]);
  const base = (await db.query(`SELECT description, sac, unit_paise, taxable FROM invoice_lines WHERE invoice_id = $1 ORDER BY position LIMIT 1`, [srcId])).rows[0];
  for (let i = 0; i < lineCount; i++) {
    await db.query(
      `INSERT INTO invoice_lines (id, invoice_id, position, description, sac, quantity, unit_paise, amount_paise, taxable) VALUES ($1,$2,$3,$4,$5,1,$6,$6,$7)`,
      [randomUUID(), id, i, `${base.description} - deliverable ${i + 1} with a deliberately long description to exercise wrapping inside the table cell`, base.sac, base.unit_paise, base.taxable],
    );
  }
  cleanup.push(id);
  return id;
}

async function pick() {
  const brand = (await db.query(`SELECT id FROM invoices WHERE kind = 'brand' AND status = 'paid' AND EXISTS (SELECT 1 FROM invoice_lines l WHERE l.invoice_id = invoices.id) ORDER BY number LIMIT 1`)).rows[0];
  const creator = (await db.query(`SELECT id, creator_id FROM invoices WHERE kind = 'creator' AND creator_id IS NOT NULL AND EXISTS (SELECT 1 FROM invoice_lines l WHERE l.invoice_id = invoices.id) ORDER BY number LIMIT 1`)).rows[0];
  const cn = (await db.query(`SELECT id FROM credit_notes ORDER BY number LIMIT 1`)).rows[0];
  const creatorWithItems = (await db.query(`SELECT creator_id FROM portfolio_items GROUP BY 1 ORDER BY count(*) DESC LIMIT 1`)).rows[0];
  return { brand: brand.id, creatorInv: creator.id, cn: cn.id, creatorId: creatorWithItems.creator_id };
}

async function runJob(kind, payload) {
  const jobId = randomUUID();
  await db.query(`INSERT INTO jobs (id, type, queue, status, owner_id, payload) VALUES ($1, $2, 'pdf', 'queued', $3, $4)`, [jobId, `pdf.${kind}`, admin.id, JSON.stringify(payload)]);
  await queue.add(kind, { ...payload, jobId }, { jobId: `pdf-${jobId}` });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    const r = (await db.query(`SELECT status, error FROM jobs WHERE id = $1`, [jobId])).rows[0];
    if (r.status === 'done') {
      const j = await api('GET', `/v1/jobs/${jobId}`, { token });
      const url = j.json?.resultUrl ?? j.json?.data?.resultUrl;
      if (!url) throw new Error(`no resultUrl: ${j.text.slice(0, 200)}`);
      const res = await fetch(url);
      return Buffer.from(await res.arrayBuffer());
    }
    if (r.status === 'failed') throw new Error(r.error);
  }
  throw new Error('timeout');
}

const results = [];
try {
  const p = await pick();
  const longBrand = await cloneInvoice(p.brand, 45);
  const longCreator = await cloneInvoice(p.creatorInv, 30);
  const rateItems = Array.from({ length: 28 }, (_, i) => ({ label: `Deliverable ${i + 1}: Instagram Reel with usage rights and two rounds of revisions`, ratePaise: (i + 1) * 1250000 }));
  const cases = [
    ['invoice', 'invoice', { invoiceId: p.brand }],
    ['invoice-long', 'invoice', { invoiceId: longBrand }],
    ['creator-invoice', 'creator-invoice', { invoiceId: p.creatorInv }],
    ['creator-invoice-long', 'creator-invoice', { invoiceId: longCreator }],
    ['credit-note', 'credit-note', { creditNoteId: p.cn }],
    ['rate-card', 'rate-card', { creatorId: p.creatorId, input: { brandName: 'Nykaa Beauty', deliverables: rateItems.slice(0, 4), ratePaise: 12345678, validDays: 30, notes: 'Rates exclusive of GST. Usage rights for 90 days.' } }],
    ['rate-card-long', 'rate-card', { creatorId: p.creatorId, input: { brandName: 'Nykaa Beauty', deliverables: rateItems, ratePaise: 1234567800, validDays: 30 } }],
    ...['tpl_min', 'tpl_edito', 'tpl_bold', 'tpl_soft', 'tpl_dark'].map((t) => [`portfolio-${t}`, 'portfolio', { creatorId: p.creatorId, templateId: t, itemIds: [] }]),
  ];
  for (const [name, kind, payload] of cases) {
    if (only && !only.test(name)) continue;
    try {
      const buf = await runJob(kind, payload);
      const pdf = path.join(outDir, `${name}.pdf`);
      writeFileSync(pdf, buf);
      const pages = execFileSync('python3', ['-I', path.join(here, 'pdf2png.py'), pdf, outDir, name], { encoding: 'utf8' }).trim();
      results.push({ name, ok: true, pages });
    } catch (e) {
      results.push({ name, ok: false, error: String(e.message).slice(0, 300) });
    }
  }
} finally {
  for (const id of cleanup) await db.query(`DELETE FROM invoices WHERE id = $1`, [id]);
  await queue.close();
  connection.disconnect();
  await db.end();
}
console.log(JSON.stringify(results, null, 1));
