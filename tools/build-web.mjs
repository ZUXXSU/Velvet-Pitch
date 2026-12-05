#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'backend', 'build', 'web');
const apps = [
  { name: 'brand', dir: path.join(root, 'frontend', 'apps', 'brand') },
  { name: 'admin', dir: path.join(root, 'frontend', 'apps', 'admin') },
];

const args = new Set(process.argv.slice(2));
const only = [...args].find((a) => a.startsWith('--only='))?.slice('--only='.length);
const skipBuild = args.has('--copy-only');
const strict = args.has('--strict') || process.env.CI === 'true';

function run(cmd, cmdArgs, cwd) {
  const res = spawnSync(cmd, cmdArgs, { cwd, stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, shell: process.platform === 'win32' });
  if (res.status !== 0) throw new Error(`${cmd} ${cmdArgs.join(' ')} failed in ${path.relative(root, cwd)} (exit ${res.status})`);
}

function packageName(dir) {
  const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
  return pkg.name;
}

let built = 0;
const missing = [];
for (const app of apps) {
  if (only && only !== app.name) continue;
  if (!existsSync(path.join(app.dir, 'package.json'))) {
    missing.push(app.name);
    continue;
  }
  const name = packageName(app.dir);
  if (!skipBuild) {
    console.log(`\n[build-web] building ${name} (static export)`);
    run('pnpm', ['--filter', `${name}...`, 'run', 'build'], root);
  }
  const out = path.join(app.dir, 'out');
  if (!existsSync(path.join(out, 'index.html'))) {
    throw new Error(`[build-web] ${name}: expected static export at ${path.relative(root, out)}/index.html (next.config output: 'export')`);
  }
  const dest = path.join(target, app.name);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  cpSync(out, dest, { recursive: true });
  console.log(`[build-web] ${name}: copied ${path.relative(root, out)} -> ${path.relative(root, dest)}`);
  built++;
}

if (missing.length) {
  const msg = `[build-web] app(s) not found: ${missing.join(', ')}`;
  if (strict) {
    console.error(msg);
    process.exit(1);
  }
  console.warn(`${msg} (skipped; the API serves only what exists)`);
}
console.log(`[build-web] done: ${built} app(s) in ${path.relative(root, target)}`);
