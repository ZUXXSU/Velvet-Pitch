import { execa, type Options } from 'execa';
import pc from 'picocolors';

export interface RunOptions {
  cwd?: string;
  env?: Record<string, string | undefined>;
  input?: string;
  stream?: boolean;
  reject?: boolean;
  quiet?: boolean;
  timeoutMs?: number;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export class CommandError extends Error {
  constructor(
    readonly command: string,
    readonly exitCode: number,
    readonly stderr: string,
  ) {
    super(`Command failed (exit ${exitCode}): ${command}${stderr.trim() ? `\n${tail(stderr, 25)}` : ''}`);
    this.name = 'CommandError';
  }
}

function tail(text: string, lines: number): string {
  return text.trimEnd().split('\n').slice(-lines).join('\n');
}

function shellQuote(arg: string): string {
  return /^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`;
}

export function formatCommand(cmd: string, args: readonly string[]): string {
  return [cmd, ...args].map(shellQuote).join(' ');
}

const verbose = (): boolean => process.env.VELVET_VERBOSE === '1';

export async function run(cmd: string, args: readonly string[], opts: RunOptions = {}): Promise<RunResult> {
  const printable = formatCommand(cmd, args);
  if (!opts.quiet && (opts.stream || verbose())) {
    process.stderr.write(`${pc.dim(`$ ${printable}`)}\n`);
  }
  const options: Options = {
    cwd: opts.cwd,
    env: opts.env,
    extendEnv: true,
    reject: false,
    timeout: opts.timeoutMs,
    stripFinalNewline: true,
    ...(opts.input !== undefined ? { input: opts.input } : {}),
    ...(opts.stream
      ? {
          stdin: opts.input !== undefined ? ('pipe' as const) : ('inherit' as const),
          stdout: 'inherit' as const,
          stderr: 'inherit' as const,
        }
      : {}),
  };
  const result = await execa(cmd, [...args], options);
  const stdout = typeof result.stdout === 'string' ? result.stdout : '';
  const stderr = typeof result.stderr === 'string' ? result.stderr : '';
  const exitCode = typeof result.exitCode === 'number' ? result.exitCode : result.failed ? 127 : 0;
  if (exitCode !== 0 && opts.reject !== false) {
    const reason = typeof result.exitCode !== 'number' ? `${stderr}\n${result.shortMessage ?? ''}` : stderr;
    throw new CommandError(printable, exitCode, reason);
  }
  return { stdout, stderr, exitCode };
}

export async function runJson<T>(cmd: string, args: readonly string[], opts: RunOptions = {}): Promise<T> {
  const { stdout } = await run(cmd, args, { ...opts, stream: false });
  try {
    return JSON.parse(stdout) as T;
  } catch {
    throw new Error(`Expected JSON from ${formatCommand(cmd, args)}, got: ${stdout.slice(0, 300)}`);
  }
}

export async function commandExists(cmd: string, versionArgs: readonly string[] = ['--version']): Promise<boolean> {
  try {
    const r = await run(cmd, versionArgs, { reject: false, quiet: true });
    return r.exitCode === 0;
  } catch {
    return false;
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}
