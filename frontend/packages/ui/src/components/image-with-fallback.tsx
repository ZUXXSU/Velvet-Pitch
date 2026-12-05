'use client';

import { useState, type ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { withBasePath } from '../lib/asset';

export interface ImageWithFallbackProps extends Omit<ComponentProps<'img'>, 'src' | 'onError' | 'alt'> {
  src?: string | null;
  fallback: string;
  alt: string;
  fill?: boolean;
  priority?: boolean;
  fit?: 'cover' | 'contain';
  position?: 'center' | 'top';
  onFallback?: () => void;
}

export function ImageWithFallback({ src, fallback, alt, fill, priority, fit = 'cover', position = 'center', className, loading, onLoad, onFallback, ...rest }: ImageWithFallbackProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const wanted = src && src.trim() !== '' ? src : null;
  const effective = !wanted || failedSrc === wanted ? fallback : wanted;
  const [fallbackBroken, setFallbackBroken] = useState(false);

  return (
    <img
      {...rest}
      ref={(img) => {
        if (img && img.complete && img.naturalWidth > 0) img.dataset.loaded = 'true';
      }}
      onLoad={(e) => {
        e.currentTarget.dataset.loaded = 'true';
        onLoad?.(e);
      }}
      src={withBasePath(effective)}
      alt={alt}
      loading={priority ? 'eager' : (loading ?? 'lazy')}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      className={cn(
        'blur-up',
        fill && 'absolute inset-0 size-full',
        fit === 'contain' ? 'object-contain' : 'object-cover',
        position === 'top' ? 'object-top' : 'object-center',
        fallbackBroken && 'invisible',
        className,
      )}
      onError={(e) => {
        e.currentTarget.dataset.loaded = 'true';
        if (effective !== fallback && wanted) {
          setFailedSrc(wanted);
          onFallback?.();
        }
        else setFallbackBroken(true);
      }}
    />
  );
}
