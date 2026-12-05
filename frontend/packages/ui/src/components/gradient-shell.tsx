import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

export interface GradientShellProps extends ComponentProps<'div'> {
  decorated?: boolean;
}

export function GradientShell({ className, decorated = false, children, ...props }: GradientShellProps) {
  return (
    <div className={cn('relative isolate min-h-dvh w-full bg-velvet text-on-surface', className)} {...props}>
      {decorated ? (
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -left-24 -top-24 size-[420px] rounded-full bg-accent/25 blur-3xl" />
          <div className="absolute -right-32 top-1/3 size-[380px] rounded-full bg-secondary/25 blur-3xl" />
          <div className="absolute -bottom-24 left-1/4 size-[320px] rounded-full bg-accent-soft/40 blur-3xl" />
        </div>
      ) : null}
      {children}
    </div>
  );
}
