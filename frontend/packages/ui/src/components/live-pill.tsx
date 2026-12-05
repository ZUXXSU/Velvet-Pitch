import { cn } from '../lib/cn';

export interface LivePillProps {
  label?: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function LivePill({ label = 'Live', className, size = 'md' }: LivePillProps) {
  return (
    <span
      className={cn(
        'glass-edge depth-0 inline-flex items-center gap-1.5 rounded-pill bg-[#d61f45] font-semibold text-white',
        size === 'md' ? 'h-8 px-3 text-label' : 'h-6 px-2.5 text-caption',
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-white animate-pulse-dot" />
      {label}
    </span>
  );
}
