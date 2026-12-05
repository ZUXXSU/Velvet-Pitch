import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.resolve(here, '../../backend/package.json'));
const pg = require('pg');

const from = process.env.OLD_INVOICE_PREFIX || 'HC';
const to = process.env.INVOICE_PREFIX || 'VP';
const url = (process.env.DATABASE_URL || 'postgresql://velvet@localhost:5432/velvetpitch?schema=public').replace(/\?schema=.*$/, '');

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query('BEGIN');
  const inv = await client.query(
    `UPDATE invoices SET number = $2 || substr(number, length($1) + 1) WHERE number LIKE $1 || '/%' AND NOT EXISTS (SELECT 1 FROM invoices i2 WHERE i2.issuer_key = invoices.issuer_key AND i2.number = $2 || substr(invoices.number, length($1) + 1))`,
    [from, to],
  );
  const seqs = await client.query(`SELECT key, next_value FROM invoice_sequences WHERE key LIKE $1 || ':%' OR key LIKE $1 || 'CN:%'`, [from]);
  for (const row of seqs.rows) {
    const nk = to + row.key.slice(from.length);
    await client.query(
      `INSERT INTO invoice_sequences (key, next_value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET next_value = GREATEST(invoice_sequences.next_value, EXCLUDED.next_value), updated_at = now()`,
      [nk, row.next_value],
    );
    await client.query(`DELETE FROM invoice_sequences WHERE key = $1`, [row.key]);
  }
  await client.query('COMMIT');
  console.log(JSON.stringify({ invoicesUpdated: inv.rowCount, sequencesMoved: seqs.rowCount }));
} catch (e) {
  await client.query('ROLLBACK');
  throw e;
} finally {
  await client.end();
}
