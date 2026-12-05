'use client';

import { useMentionSuggest, type MentionSuggestion } from '@velvet/api-client';
import { Avatar } from '@velvet/ui';
import { BadgeCheck } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

function activeToken(value: string, caret: number): { start: number; q: string } | null {
  const before = value.slice(0, caret);
  const m = /(^|[^a-z0-9_@])@([a-z0-9._-]{0,60})$/i.exec(before);
  if (!m) return null;
  return { start: caret - m[2]!.length - 1, q: m[2]! };
}

export function MentionTextarea({
  value,
  onChange,
  placeholder,
  maxLength,
  rows = 3,
  label,
  onSubmit,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength: number;
  rows?: number;
  label: string;
  onSubmit?: () => void;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [token, setToken] = useState<{ start: number; q: string } | null>(null);
  const [debounced, setDebounced] = useState('');
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(token?.q ?? ''), 180);
    return () => clearTimeout(t);
  }, [token?.q]);
  const suggest = useMentionSuggest(token && debounced.length >= 1 ? debounced : '');
  const items = token ? (suggest.data?.data ?? []) : [];

  const sync = (v: string) => {
    const caret = ref.current?.selectionStart ?? v.length;
    setToken(activeToken(v, caret));
    setIndex(0);
  };

  const pick = (s: MentionSuggestion) => {
    if (!token) return;
    const caret = token.start + 1 + token.q.length;
    const next = `${value.slice(0, token.start)}@${s.key} ${value.slice(caret)}`;
    onChange(next.slice(0, maxLength));
    setToken(null);
    requestAnimationFrame(() => {
      const pos = token.start + s.key.length + 2;
      ref.current?.focus();
      ref.current?.setSelectionRange(pos, pos);
    });
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (items.length) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIndex((i) => (i + 1) % items.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setIndex((i) => (i - 1 + items.length) % items.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        pick(items[index]!);
        return;
      }
      if (e.key === 'Escape') {
        setToken(null);
        return;
      }
    }
    if (onSubmit && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="relative min-w-0">
      <textarea
        ref={ref}
        aria-label={label}
        autoFocus={autoFocus}
        rows={rows}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          sync(e.target.value);
        }}
        onClick={() => sync(value)}
        onKeyDown={onKey}
        onBlur={() => setTimeout(() => setToken(null), 150)}
        className="glass block w-full resize-none rounded-card px-4 py-3 text-body text-on-surface placeholder:text-on-surface-variant focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      {items.length ? (
        <ul role="listbox" aria-label="Mention suggestions" className="glass-strong fade-up absolute inset-x-0 top-full z-30 mt-2 max-h-64 overflow-y-auto rounded-card p-1 shadow-[var(--shadow-soft)]">
          {items.map((s, i) => (
            <li key={`${s.type}-${s.id}`} role="option" aria-selected={i === index}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
                className={`flex w-full min-w-0 items-center gap-3 rounded-card px-3 py-2 text-left ${i === index ? 'bg-chip' : ''}`}
              >
                <Avatar src={s.avatarUrl} name={s.name} size={32} kind={s.type === 'page' ? 'brand' : 'creator'} seedKey={s.id} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 truncate text-label font-semibold text-on-surface">
                    <span className="truncate">{s.name}</span>
                    {s.verified ? <BadgeCheck aria-label="Verified" className="size-3.5 shrink-0 text-accent" /> : null}
                  </span>
                  <span className="block truncate text-caption text-on-surface-variant">
                    @{s.key} · {s.type === 'page' ? 'Brand page' : 'Creator'}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
