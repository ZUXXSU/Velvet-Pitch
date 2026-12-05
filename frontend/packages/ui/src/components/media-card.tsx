import { Eye } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { formatCount } from '../lib/format';
import { ImageWithFallback } from './image-with-fallback';
import { LivePill } from './live-pill';
import { StatPill } from './stat-pill';

export interface MediaStat {
  icon: ReactNode;
  value: number | string;
  label: string;
}

export interface MediaCardProps {
  image?: string | null;
  fallback: string;
  alt: string;
  aspect?: 'video' | 'square' | 'portrait' | 'wide';
  views?: number | null;
  live?: boolean;
  stats?: MediaStat[];
  topLeft?: ReactNode;
  title?: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  className?: string;
  priority?: boolean;
  fit?: 'cover' | 'contain';
  position?: 'center' | 'top';
}

const aspectClass = {
  video: 'aspect-video',
  square: 'aspect-square',
  portrait: 'aspect-[4/5]',
  wide: 'aspect-[3/1]',
} as const;

export function MediaCard({
  image,
  fallback,
  alt,
  aspect = 'video',
  views,
  live,
  stats,
  topLeft,
  title,
  subtitle,
  meta,
  children,
  onClick,
  selected,
  className,
  priority,
  fit,
  position,
}: MediaCardProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'card-solid group flex w-full flex-col rounded-card p-2.5 text-left',
        onClick && 'press',
        selected && 'ring-2 ring-primary',
        className,
      )}
    >
      <div className={cn('relative w-full overflow-hidden rounded-media bg-surface-muted', aspectClass[aspect])}>
        <ImageWithFallback
          src={image}
          fallback={fallback}
          alt={alt}
          fill
          priority={priority}
          fit={fit}
          position={position}
          className="group-hover:scale-[1.03]"
        />
        {topLeft ? <div className="absolute left-3 top-3 flex items-center gap-2">{topLeft}</div> : null}
        {typeof views === 'number' || live ? (
          <div className="absolute right-3 top-3 flex items-center gap-2">
            {typeof views === 'number' ? <StatPill icon={<Eye />} value={formatCount(views)} label="views" /> : null}
            {live ? <LivePill /> : null}
          </div>
        ) : null}
        {stats && stats.length > 0 ? (
          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-2">
            {stats.map((s) => (
              <StatPill
                key={s.label}
                icon={s.icon}
                value={typeof s.value === 'number' ? formatCount(s.value) : s.value}
                label={s.label}
              />
            ))}
          </div>
        ) : null}
      </div>
      {title || subtitle || meta || children ? (
        <div className="px-2.5 pb-2 pt-3.5">
          {title ? <div className="line-clamp-2 text-title text-on-surface">{title}</div> : null}
          {subtitle ? <div className="mt-1 truncate text-caption text-on-surface-variant">{subtitle}</div> : null}
          {meta ? <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div> : null}
          {children}
        </div>
      ) : null}
    </Tag>
  );
}
