import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Avatar } from './avatar';
import { CountBadge } from './count-badge';

export interface AvatarListTileProps {
  avatarSrc?: string | null;
  avatarKind?: 'creator' | 'brand';
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  time?: ReactNode;
  count?: number;
  status?: 'online' | 'offline' | null;
  trailing?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  className?: string;
  nameForAlt?: string;
}

export function AvatarListTile({
  avatarSrc,
  avatarKind = 'creator',
  leading,
  title,
  subtitle,
  time,
  count,
  status,
  trailing,
  onClick,
  selected,
  className,
  nameForAlt,
}: AvatarListTileProps) {
  const content = (
    <>
      {leading ?? <Avatar src={avatarSrc} name={nameForAlt} kind={avatarKind} status={status} />}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-title text-on-surface">{title}</span>
        {subtitle ? <span className="mt-0.5 block truncate text-caption text-on-surface-variant">{subtitle}</span> : null}
      </span>
      {trailing ?? (time || count ? (
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          {time ? <span className="text-caption text-on-surface-variant">{time}</span> : null}
          {count ? <CountBadge count={count} /> : null}
        </span>
      ) : null)}
    </>
  );
  const cls = cn(
    'flex w-full items-center gap-3 rounded-card px-3 py-2.5 transition-colors',
    onClick && 'cursor-pointer hover:bg-surface-muted',
    selected && 'bg-accent-soft/60',
    className,
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}
