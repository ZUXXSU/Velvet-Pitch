import { cn } from '@velvet/ui';
import type { ReactNode } from 'react';

export function KeyValue({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-caption text-on-surface-variant">{label}</dt>
      <dd className="mt-0.5 truncate text-body text-on-surface">{value ?? '—'}</dd>
    </div>
  );
}

export function KeyValueGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn('grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3', className)}>{children}</dl>;
}
