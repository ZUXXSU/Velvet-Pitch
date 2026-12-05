import { cn } from '../lib/cn';

export function Sparkle({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('inline-block select-none text-accent-text', className)}>
      ✦
    </span>
  );
}

export function HeartOrnament({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('inline-block select-none text-accent-text', className)}>
      ♡
    </span>
  );
}

export function SparkleDivider({ className }: { className?: string }) {
  return (
    <div aria-hidden role="presentation" className={cn('flex items-center justify-center gap-3 text-accent-text', className)}>
      <span className="h-px w-16 bg-gradient-to-r from-transparent to-accent/50" />
      <span className="text-caption">♡</span>
      <span>✦</span>
      <span className="text-caption">♡</span>
      <span className="h-px w-16 bg-gradient-to-l from-transparent to-accent/50" />
    </div>
  );
}

export function GlitterField({ className }: { className?: string }) {
  return <div aria-hidden className={cn('glitter pointer-events-none absolute inset-0 -z-10 opacity-80', className)} />;
}

export function PremiumCrown({ className }: { className?: string }) {
  return (
    <span aria-label="Premium" role="img" className={cn('inline-flex items-center gap-0.5 text-[11px] font-bold text-gold', className)}>
      ✦
    </span>
  );
}
