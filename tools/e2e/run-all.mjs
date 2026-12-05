import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const files = ['brand-auth', 'brand-wizard', 'brand-ops', 'brand-billing', 'brand-pages', 'web-unified', 'web-growth', 'admin-a', 'admin-b', 'admin-c', 'admin-trust', 'admin-money'];
let pass = 0;
let fail = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [`${dir}${f}.mjs`], { encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  process.stdout.write(out);
  pass += (out.match(/^PASS /gm) ?? []).length;
  fail += (out.match(/^FAIL /gm) ?? []).length + (r.status && !/RESULT/.test(out) ? 1 : 0);
}
console.log(`\nTOTAL ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
