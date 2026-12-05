import { cn } from '../lib/cn';
import { monogramHue } from './avatar';

export function BrandedCover({ seed, label, className }: { seed?: string | number | null; label?: string | null; className?: string }) {
  const hue = monogramHue(seed);
  const initials = (label ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return (
    <div
      data-branded-cover
      aria-hidden
      className={cn('absolute inset-0 overflow-hidden', className)}
      style={{
        background: `radial-gradient(120% 90% at 0% 0%, hsl(${hue} 95% 82%) 0%, transparent 55%), linear-gradient(135deg, hsl(${hue} 88% 70%), hsl(${(hue + 24) % 360} 72% 48%))`,
      }}
    >
      <div
        className="absolute inset-0 opacity-35 mix-blend-soft-light"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.9) 1.2px, transparent 1.6px), repeating-linear-gradient(45deg, rgba(255,255,255,0.18) 0 2px, transparent 2px 18px)',
          backgroundSize: '18px 18px, auto',
        }}
      />
      <div className="glitter absolute inset-0 opacity-60" />
      {initials ? (
        <span className="absolute -bottom-6 right-4 select-none font-brand text-[120px] leading-none text-white/30">{initials}</span>
      ) : null}
    </div>
  );
}
