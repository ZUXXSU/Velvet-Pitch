import { cn } from '@velvet/ui';
import { Check } from 'lucide-react';
import { passwordChecks } from './schemas';

export function PasswordHints({ value }: { value: string }) {
  return (
    <ul className="flex flex-wrap gap-2 px-1" aria-label="Password requirements">
      {passwordChecks(value).map((c) => (
        <li
          key={c.label}
          className={cn(
            'inline-flex h-7 items-center gap-1 rounded-pill px-2.5 text-caption transition-colors',
            c.ok ? 'bg-success-soft text-success' : 'bg-surface-muted text-on-surface-variant',
          )}
        >
          <Check aria-hidden className={cn('size-3.5', !c.ok && 'opacity-30')} />
          {c.label}
        </li>
      ))}
    </ul>
  );
}
