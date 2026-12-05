'use client';

import { PillInput, circleIconButtonClass } from '@velvet/ui';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export function SearchBar({
  value,
  onChange,
  onSubmit,
  label = 'Search',
  placeholder = 'Search pages and opportunities',
  debounceMs = 300,
  className,
}: {
  value: string;
  onChange?: (v: string) => void;
  onSubmit?: (v: string) => void;
  label?: string;
  placeholder?: string;
  debounceMs?: number;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    if (!onChange || draft === value) return;
    const t = setTimeout(() => onChange(draft.trim()), debounceMs);
    return () => clearTimeout(t);
  }, [draft, value, onChange, debounceMs]);

  return (
    <form
      role="search"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(draft.trim());
      }}
    >
      <PillInput
        aria-label={label}
        type="search"
        placeholder={placeholder}
        leadingIcon={<Search />}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        trailing={
          draft ? (
            <button type="button" aria-label="Clear search" onClick={() => setDraft('')} className={circleIconButtonClass('muted', 'md')}>
              <X />
            </button>
          ) : undefined
        }
      />
    </form>
  );
}
