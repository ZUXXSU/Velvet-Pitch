import { cn } from '../lib/cn';

export function DrawCheck({ className, size = 20 }: { className?: string; size?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('draw-check', className)}
      data-testid="draw-check"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
