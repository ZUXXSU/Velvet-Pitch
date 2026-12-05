import { useId } from 'react';
import { cn } from '../lib/cn';
import { STAR_PATH, V_PATH } from './logo';

export interface VelvetLoaderProps {
  size?: number;
  label?: string;
  className?: string;
}

export function VelvetLoader({ size = 64, label = 'Loading', className }: VelvetLoaderProps) {
  const id = useId();
  return (
    <span role="status" aria-label={label} aria-live="polite" data-testid="velvet-loader" className={cn('vl-root', className)}>
      <svg aria-hidden focusable="false" viewBox="-375.45 -376.07 2252.64 2252.64" width={size} height={size} data-loader-id={id}>
        <circle className="vl-disc" cx="750.88" cy="750.25" r="991.16" style={{ fill: 'var(--brand-logo, #D6277F)' }} />
        <path className="vl-v-stroke" d={V_PATH} pathLength={1} data-part="v-stroke" />
        <path className="vl-v-fill" d={V_PATH} data-part="v-fill" />
        <path className="vl-star" d={STAR_PATH} data-part="star" />
      </svg>
    </span>
  );
}
