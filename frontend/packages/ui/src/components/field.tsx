import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, required, className, children }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label ? (
        <label htmlFor={htmlFor} className="px-2 text-label text-on-surface">
          {label}
          {required ? <span className="ml-0.5 text-accent-text">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p role="alert" className="px-2 text-caption text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="px-2 text-caption text-on-surface-variant">{hint}</p>
      ) : null}
    </div>
  );
}
