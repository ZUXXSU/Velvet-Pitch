'use client';

import { GlassCard, PageHeader, SectionTitle, SegmentedPills } from '@velvet/ui';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';

type Mode = 'light' | 'dark' | 'system';
const noop = () => () => {};

export function AppearanceView() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const value: Mode = mounted && (theme === 'light' || theme === 'dark' || theme === 'system') ? theme : 'system';

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader align="start" title="Appearance" subtitle="Choose how Velvet Pitch looks on this device." />
      <GlassCard radius="xl" padding="lg" className="fade-up space-y-4">
        <SectionTitle title="Theme" />
        <SegmentedPills<Mode>
          ariaLabel="Theme"
          value={value}
          onChange={(m) => setTheme(m)}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
        />
        <p className="text-caption text-on-surface-variant">{mounted ? `Currently showing ${resolvedTheme === 'dark' ? 'dark' : 'light'} mode.` : ' '}</p>
      </GlassCard>
      <GlassCard radius="xl" padding="lg" className="fade-up grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        {(['light', 'dark'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setTheme(m)}
            aria-pressed={mounted && resolvedTheme === m}
            className={`press overflow-hidden rounded-card border-2 text-left ${mounted && resolvedTheme === m ? 'border-accent' : 'border-transparent'}`}
          >
            <span className={`block space-y-2 p-4 ${m === 'dark' ? 'bg-[#1d1418] text-white' : 'bg-[#fff6f8] text-[#2a1a20]'}`}>
              <span className="block h-2.5 w-2/3 rounded-pill bg-current opacity-80" />
              <span className="block h-2 w-1/2 rounded-pill bg-current opacity-40" />
              <span className="block h-6 w-20 rounded-pill bg-[#e0567f]" />
            </span>
            <span className="block bg-surface-muted/60 px-4 py-2 text-label font-semibold capitalize text-on-surface">{m}</span>
          </button>
        ))}
      </GlassCard>
    </div>
  );
}
