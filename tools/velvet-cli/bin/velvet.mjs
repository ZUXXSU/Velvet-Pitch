#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

let tsxCli;
try {
  tsxCli = require.resolve('tsx/cli');
} catch {
  console.error('velvet: tsx is not installed. Run `pnpm install` at the repository root first.');
  process.exit(1);
}

const child = spawn(process.execPath, [tsxCli, join(here, '..', 'src', 'index.ts'), ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => child.kill(sig));
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 1);
  }
});
