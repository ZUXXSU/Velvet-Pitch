'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { videoSources, type VideoId } from '../videos';

export interface VelvetVideoProps extends Omit<ComponentProps<'div'>, 'children'> {
  id: VideoId;
  loop?: boolean;
  decorative?: boolean;
  label?: string;
  fit?: 'cover' | 'contain';
  priority?: boolean;
}

function prefersPosterOnly(): boolean {
  if (typeof window === 'undefined') return false;
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return reduced || conn?.saveData === true;
}

function subscribeNone(): () => void {
  return () => undefined;
}

export function VelvetVideo({ id, loop, decorative = true, label, fit = 'cover', priority, className, ...rest }: VelvetVideoProps) {
  const src = videoSources(id);
  const ref = useRef<HTMLVideoElement | null>(null);
  const [failed, setFailed] = useState(false);
  const posterOnly = useSyncExternalStore(subscribeNone, prefersPosterOnly, () => false);
  const fitClass = fit === 'contain' ? 'object-contain' : 'object-cover';

  useEffect(() => {
    const el = ref.current;
    if (!el || failed || posterOnly) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          const p = el.play?.();
          if (p && typeof p.catch === 'function') p.catch(() => undefined);
        } else {
          el.pause?.();
        }
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [failed, posterOnly]);

  const a11y = decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label };

  if (failed || posterOnly) {
    return (
      <div {...rest} {...a11y} className={cn('relative overflow-hidden', className)}>
        <img
          src={src.poster}
          alt=""
          decoding="async"
          loading={priority ? 'eager' : 'lazy'}
          className={cn('absolute inset-0 size-full', fitClass)}
        />
      </div>
    );
  }

  return (
    <div {...rest} {...a11y} className={cn('relative overflow-hidden', className)}>
      <video
        ref={ref}
        autoPlay
        muted
        loop={loop ?? src.loop}
        playsInline
        preload={priority ? 'auto' : 'metadata'}
        poster={src.poster}
        tabIndex={-1}
        className={cn('absolute inset-0 size-full', fitClass)}
        onError={() => setFailed(true)}
      >
        <source src={src.webm} type="video/webm" />
        <source src={src.mp4} type="video/mp4" onError={() => setFailed(true)} />
      </video>
    </div>
  );
}
