'use client';

import { useState } from 'react';
import { cn } from '../lib/cn';
import { brandCategoryImage, defaultImages } from '../lib/defaults';
import { ImageWithFallback } from './image-with-fallback';

export interface AvatarProps {
  src?: string | null;
  name?: string | null;
  size?: number;
  kind?: 'creator' | 'brand';
  status?: 'online' | 'offline' | null;
  className?: string;
  ring?: boolean;
  premium?: boolean;
  fallback?: { initials?: string; seed?: number; hue?: number } | null;
  seedKey?: string | null;
  category?: string | null;
}

function initials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0]!.charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1]!.charAt(0) : '';
  return (first + last).toUpperCase();
}

export function isGenericAvatar(src?: string | null): boolean {
  return !!src && /ui-avatars\.com|placeholder|default-(?:brand|logo)/i.test(src);
}

export function monogramHue(seed?: string | number | null): number {
  if (typeof seed === 'number') return (300 + Math.round((((seed % 360) + 360) % 360) * (80 / 360))) % 360;
  let h = 0;
  for (const ch of (seed ?? '').trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (300 + (h % 80)) % 360;
}

export function monogramBackground(seed?: string | number | null): string {
  const hue = monogramHue(seed);
  return `linear-gradient(135deg, hsl(${hue} 92% 74%), hsl(${(hue + 18) % 360} 78% 52%))`;
}

export function Avatar({ src, name, size = 56, kind = 'creator', status, className, ring = false, premium = false, fallback: mono, seedKey, category }: AvatarProps) {
  const fallback = kind === 'brand' ? defaultImages.brandLogo() : defaultImages.creatorAvatar();
  const [failed, setFailed] = useState<string | null>(null);
  const wanted = src && src.trim() !== '' && !isGenericAvatar(src) ? src : null;
  const monogram = kind === 'brand' && (!wanted || failed === wanted);
  return (
    <span
      className={cn('relative inline-block aspect-square shrink-0 rounded-full', ring && !premium && 'ring-2 ring-white/85 shadow-[0_4px_14px_rgba(214,39,127,0.22)] dark:ring-white/25', premium && 'bg-[linear-gradient(135deg,var(--accent),var(--gold))] p-[3px] shadow-[0_6px_16px_rgba(214,39,127,0.3),inset_0_1px_0_rgba(255,255,255,0.7)]', className)}
      style={{ width: size, height: size }}
    >
      <span
        className={cn(
          'flex items-center justify-center overflow-hidden rounded-full bg-accent-soft',
          kind === 'brand' && 'bg-surface-solid',
          premium ? 'absolute inset-[3px]' : 'absolute inset-0',
        )}
      >
        <span aria-hidden className="select-none font-semibold text-on-surface-variant" style={{ fontSize: size * 0.38 }}>
          {initials(name)}
        </span>
        {monogram ? (
          <img src={brandCategoryImage(category)} alt={name ? `${name} avatar` : 'Avatar'} data-brand-default className="absolute inset-0 h-full w-full rounded-full object-cover" />
        ) : (
        <ImageWithFallback
          src={wanted ?? src}
          fallback={fallback}
          alt={name ? `${name} avatar` : 'Avatar'}
          fill
          fit={kind === 'brand' ? 'contain' : 'cover'}
          position={kind === 'brand' ? 'center' : 'top'}
          className={kind === 'brand' ? 'p-[12%]' : undefined}
          width={size}
          height={size}
          onFallback={kind === 'brand' ? () => setFailed(wanted) : undefined}
        />
        )}
      </span>
      {status ? (
        <span
          aria-label={status}
          className={cn(
            'absolute bottom-0 right-0 rounded-full ring-2 ring-surface-solid',
            status === 'online' ? 'bg-success' : 'bg-danger',
          )}
          style={{ width: Math.max(10, size * 0.22), height: Math.max(10, size * 0.22) }}
        />
      ) : null}
    </span>
  );
}
