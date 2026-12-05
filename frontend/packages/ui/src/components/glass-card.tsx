import type { ComponentProps, ElementType, ReactNode } from 'react';
import { cn } from '../lib/cn';

type Padding = 'none' | 'sm' | 'md' | 'lg';
type Radius = 'card' | 'xl' | 'media';

const paddingClass: Record<Padding, string> = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-5',
  lg: 'p-6 md:p-8',
};

const radiusClass: Record<Radius, string> = {
  card: 'rounded-card',
  xl: 'rounded-card-xl',
  media: 'rounded-media',
};

export interface GlassCardProps extends Omit<ComponentProps<'div'>, 'title'> {
  as?: ElementType;
  padding?: Padding;
  radius?: Radius;
  interactive?: boolean;
  solid?: boolean;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}

export function GlassCard({
  as: Tag = 'div',
  padding = 'md',
  radius = 'card',
  interactive = false,
  solid = false,
  title,
  description,
  actions,
  className,
  children,
  ...props
}: GlassCardProps) {
  return (
    <Tag
      className={cn(
        'card-solid relative',
        solid && 'depth-1',
        radiusClass[radius],
        paddingClass[padding],
        interactive &&
          'press cursor-pointer',
        className,
      )}
      {...props}
    >
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-40">
            {title ? <h3 className="text-title text-on-surface">{title}</h3> : null}
            {description ? <p className="mt-0.5 text-caption text-on-surface-variant">{description}</p> : null}
          </div>
          {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}

export const ContentCard = GlassCard;
