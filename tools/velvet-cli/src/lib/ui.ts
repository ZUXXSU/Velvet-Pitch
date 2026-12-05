import * as p from '@clack/prompts';
import pc from 'picocolors';

let assumeYes = false;

export function setAssumeYes(value: boolean): void {
  assumeYes = value;
}

export function isAssumeYes(): boolean {
  return assumeYes;
}

export function guard<V>(value: V): Exclude<V, symbol> {
  if (p.isCancel(value)) {
    p.cancel('Cancelled.');
    process.exit(130);
  }
  return value as Exclude<V, symbol>;
}

export interface TextOptions {
  message: string;
  initial?: string;
  placeholder?: string;
  optional?: boolean;
  validate?: (value: string) => string | undefined;
}

export async function askText(opts: TextOptions): Promise<string> {
  if (assumeYes && opts.initial !== undefined) return opts.initial;
  const value = guard(
    await p.text({
      message: opts.message,
      placeholder: opts.placeholder,
      initialValue: opts.initial,
      validate: (raw: string | undefined) => {
        const v = (raw ?? '').trim();
        if (!v && !opts.optional) return 'Required';
        if (!v) return undefined;
        return opts.validate ? opts.validate(v) : undefined;
      },
    }),
  );
  return String(value ?? '').trim();
}

export async function askPassword(message: string, optional = true): Promise<string> {
  const value = guard(
    await p.password({
      message: optional ? `${message} ${pc.dim('(leave empty to skip)')}` : message,
      validate: (raw: string | undefined) => (!optional && !(raw ?? '').trim() ? 'Required' : undefined),
    }),
  );
  return String(value ?? '').trim();
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

export async function askSelect<T extends string>(message: string, options: Choice<T>[], initial?: T): Promise<T> {
  const first = options[0];
  if (!first) throw new Error(`No options available for: ${message}`);
  if (assumeYes) return initial ?? first.value;
  if (options.length === 1) {
    p.log.info(`${message} ${pc.cyan(first.label)}`);
    return first.value;
  }
  const value = guard(
    await p.select<T>({
      message,
      options: options.map((o) => ({ value: o.value, label: o.label, hint: o.hint })) as unknown as Parameters<
        typeof p.select<T>
      >[0]['options'],
      initialValue: initial,
    }),
  );
  return value;
}

export async function askMulti<T extends string>(message: string, options: Choice<T>[], initial: T[]): Promise<T[]> {
  if (assumeYes) return initial;
  const value = guard(
    await p.multiselect<T>({
      message,
      options: options.map((o) => ({ value: o.value, label: o.label, hint: o.hint })) as unknown as Parameters<
        typeof p.multiselect<T>
      >[0]['options'],
      initialValues: initial,
      required: true,
    }),
  );
  return value;
}

export async function askConfirm(message: string, initial = true): Promise<boolean> {
  if (assumeYes) return initial;
  return guard(await p.confirm({ message, initialValue: initial }));
}

export async function askTyped(message: string, expected: string): Promise<boolean> {
  const value = guard(
    await p.text({
      message: `${message}\n  Type ${pc.bold(expected)} to continue`,
      validate: (raw: string | undefined) => ((raw ?? '').trim() === expected ? undefined : `Type exactly: ${expected}`),
    }),
  );
  return String(value ?? '').trim() === expected;
}

export const log = p.log;
export const note = p.note;
export const intro = p.intro;
export const outro = p.outro;
export const spinner = p.spinner;

export function table(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)));
  const line = (cells: string[]) => cells.map((c, i) => (c ?? '').padEnd(widths[i] ?? 0)).join('  ');
  return [pc.bold(line(headers)), widths.map((w) => '-'.repeat(w)).join('  '), ...rows.map(line)].join('\n');
}

export function fail(message: string): never {
  p.log.error(message);
  process.exit(1);
}
