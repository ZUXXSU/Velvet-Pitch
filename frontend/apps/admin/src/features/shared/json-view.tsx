'use client';

import { cn } from '@velvet/ui';

export function JsonView({ value, className }: { value: unknown; className?: string }) {
  if (value === undefined || value === null) return <p className="text-caption text-on-surface-variant">—</p>;
  let text: string;
  try {
    text = JSON.stringify(value, null, 2);
  } catch {
    text = String(value);
  }
  return (
    <pre
      className={cn(
        'max-h-80 overflow-auto rounded-[20px] bg-surface-solid p-4 font-mono text-[12px] leading-5 text-on-surface ring-1 ring-outline',
        className,
      )}
    >
      {text}
    </pre>
  );
}
