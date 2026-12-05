'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';
import { CircleIconButton, type CircleIconButtonVariant } from './circle-icon-button';
import { SegmentedPills } from './segmented-pills';

type Mode = 'light' | 'dark';

const noopSubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export interface ThemeToggleProps {
  variant?: 'segmented' | 'icon';
  iconVariant?: CircleIconButtonVariant;
  size?: 'lg' | 'md' | 'sm';
  className?: string;
  labels?: { light: string; dark: string };
}

export function ThemeToggle({
  variant = 'segmented',
  iconVariant = 'muted',
  size = 'lg',
  className,
  labels = { light: 'Light', dark: 'Dark' },
}: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const current: Mode = mounted && theme === 'dark' ? 'dark' : 'light';

  if (variant === 'icon') {
    const next: Mode = current === 'light' ? 'dark' : 'light';
    const icon = current === 'dark' ? <Moon /> : <Sun />;
    return (
      <CircleIconButton
        label={`Theme: ${labels[current]} (switch to ${labels[next]})`}
        icon={<span key={current} className="pop-in inline-flex">{icon}</span>}
        variant={iconVariant}
        size={size}
        className={className}
        onClick={() => setTheme(next)}
      />
    );
  }

  return (
    <SegmentedPills<Mode>
      ariaLabel="Theme"
      className={className}
      value={current}
      onChange={(m) => setTheme(m)}
      options={[
        { value: 'light', label: labels.light, icon: <Sun /> },
        { value: 'dark', label: labels.dark, icon: <Moon /> },
      ]}
    />
  );
}
