'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Field } from './field';

const controlBase =
  'w-full bg-surface-solid text-body text-on-surface placeholder:text-on-surface-variant/80 outline-none transition-[box-shadow] duration-150 focus-visible:outline-none disabled:opacity-50';
const ringClass = 'focus-within:ring-2 focus-within:ring-accent/50 focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--accent)_14%,transparent)]';

export interface PillInputProps extends Omit<ComponentProps<'input'>, 'size'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
  prefix?: string;
  containerClassName?: string;
}

export function PillInput({
  label,
  hint,
  error,
  leadingIcon,
  trailing,
  prefix,
  className,
  containerClassName,
  id,
  required,
  ...props
}: PillInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={required} className={containerClassName}>
      <div
        className={cn(
          'flex h-cta items-center gap-2 rounded-pill bg-surface-solid pl-6 pr-1.5 shadow-[inset_0_1px_2px_rgba(43,15,32,0.06),0_0_0_1px_var(--outline)] transition-shadow duration-[var(--dur-hover)]',
          ringClass,
          error && 'ring-2 ring-danger/50',
          !trailing && 'pr-6',
        )}
      >
        {leadingIcon ? <span className="shrink-0 text-on-surface-variant [&_svg]:size-5">{leadingIcon}</span> : null}
        {prefix ? <span className="shrink-0 font-medium text-on-surface-variant">{prefix}</span> : null}
        <input
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          className={cn(controlBase, 'h-full min-w-0 flex-1 bg-transparent', className)}
          {...props}
        />
        {trailing ? <span className="flex shrink-0 items-center">{trailing}</span> : null}
      </div>
    </Field>
  );
}

export interface PillTextareaProps extends ComponentProps<'textarea'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  containerClassName?: string;
}

export function PillTextarea({ label, hint, error, className, containerClassName, id, required, rows = 4, ...props }: PillTextareaProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={required} className={containerClassName}>
      <textarea
        id={inputId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        className={cn(
          controlBase,
          'resize-y rounded-input px-6 py-4 focus:ring-2 focus:ring-accent/50',
          error && 'ring-2 ring-danger/50',
          className,
        )}
        {...props}
      />
    </Field>
  );
}

export interface PillSelectOption {
  value: string;
  label: string;
}

export interface PillSelectProps extends Omit<ComponentProps<'select'>, 'children'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  options: PillSelectOption[];
  placeholder?: string;
  containerClassName?: string;
}

export function PillSelect({ label, hint, error, options, placeholder, className, containerClassName, id, required, ...props }: PillSelectProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={required} className={containerClassName}>
      <div className="relative">
        <select
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          className={cn(
            controlBase,
            'h-cta appearance-none rounded-pill pl-6 pr-14 focus:ring-2 focus:ring-accent/50',
            error && 'ring-2 ring-danger/50',
            className,
          )}
          {...props}
        >
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span aria-hidden className="glass-flat icon-3d pointer-events-none absolute right-1.5 top-1.5 flex size-12 items-center justify-center rounded-full text-on-surface">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
    </Field>
  );
}
