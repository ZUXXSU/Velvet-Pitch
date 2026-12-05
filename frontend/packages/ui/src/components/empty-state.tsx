import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { emptyImage, type EmptyImageKey } from '../lib/defaults';
import { withBasePath } from '../lib/asset';

export interface EmptyStateProps {
  image?: EmptyImageKey;
  imageSrc?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({ image = 'emptySearch', imageSrc, title, description, action, className, compact = false }: EmptyStateProps) {
  const src = imageSrc ?? emptyImage(image);
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'gap-3 py-8' : 'gap-4 py-14', className)}>
      {src ? (
        <img
          src={withBasePath(src)}
          alt=""
          aria-hidden
          loading="lazy"
          decoding="async"
          width={208}
          height={208}
          className={cn('float-in rounded-card-xl object-contain drop-shadow-[0_18px_30px_rgba(214,39,127,0.22)]', compact ? 'size-28' : 'size-44 md:size-52')}
        />
      ) : null}
      <div className="fade-up max-w-sm [animation-delay:120ms]">
        <p aria-hidden className="mb-1 text-accent-text">♡ ✦ ♡</p>
        <h3 className="text-title text-on-surface">{title}</h3>
        {description ? <p className="mt-1.5 text-body text-on-surface-variant">{description}</p> : null}
      </div>
      {action ? <div className="fade-up mt-1 [animation-delay:200ms]">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  error?: unknown;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ title = 'Something went wrong', error, onRetry, className }: ErrorStateProps) {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Please try again in a moment.';
  return (
    <EmptyState
      image="errorGeneric"
      title={title}
      description={message}
      className={className}
      action={
        onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="glass-rose press glint inline-flex h-11 items-center rounded-pill px-6 text-label font-semibold"
          >
            Try again
          </button>
        ) : null
      }
    />
  );
}
