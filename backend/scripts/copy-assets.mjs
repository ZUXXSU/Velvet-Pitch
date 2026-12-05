import { cpSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(backend, 'src');
const dist = path.join(backend, 'dist');
const skip = /\.(ts|tsx|mts|cts)$/;
let copied = 0;

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    const st = statSync(abs);
    if (st.isDirectory()) {
      walk(abs);
      continue;
    }
    if (skip.test(entry) || entry.endsWith('.d.ts')) continue;
    const dest = path.join(dist, path.relative(src, abs));
    mkdirSync(path.dirname(dest), { recursive: true });
    cpSync(abs, dest);
    copied++;
  }
}

if (existsSync(src)) walk(src);
console.log(`[copy-assets] ${copied} asset(s) copied to dist`);
