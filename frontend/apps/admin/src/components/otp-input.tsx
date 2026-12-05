'use client';

import { cn } from '@velvet/ui';
import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

export interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  length?: number;
  disabled?: boolean;
  error?: boolean;
  autoFocus?: boolean;
  label?: string;
}

export function OtpInput({ value, onChange, onComplete, length = 6, disabled, error, autoFocus = true, label = 'Verification code' }: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');

  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const commit = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  const setAt = (i: number, d: string) => {
    const arr = digits.slice();
    arr[i] = d;
    commit(arr.join(''));
  };

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (digits[i]) {
        setAt(i, '');
      } else if (i > 0) {
        setAt(i - 1, '');
        focus(i - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focus(i + 1);
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!text) return;
    e.preventDefault();
    commit(text);
    focus(Math.min(text.length, length - 1));
  };

  return (
    <div role="group" aria-label={label} className="flex w-full justify-between gap-2 sm:gap-3">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          aria-label={`Digit ${i + 1} of ${length}`}
          aria-invalid={error || undefined}
          onPaste={onPaste}
          onKeyDown={(e) => onKeyDown(i, e)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, '');
            if (!raw) return;
            if (raw.length > 1) {
              commit(value.slice(0, i) + raw);
              focus(i + raw.length);
              return;
            }
            setAt(i, raw);
            if (i < length - 1) focus(i + 1);
          }}
          className={cn(
            'h-14 min-w-0 max-w-14 flex-1 rounded-[20px] bg-surface-solid shadow-[inset_0_1px_2px_rgba(43,15,32,0.06),0_0_0_1px_var(--outline)] text-center text-h2 tabular text-on-surface outline-none transition-shadow sm:h-16 sm:max-w-16',
            'focus:ring-2 focus:ring-accent/60 disabled:opacity-50',
            error && 'ring-2 ring-danger/60',
          )}
        />
      ))}
    </div>
  );
}
