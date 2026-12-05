import { cn } from '@velvet/ui';

type Card = { src: string; web?: boolean };

const m = (n: number): Card => ({ src: `/reel/m${n}.jpg` });
const w = (n: number): Card => ({ src: `/reel/w${n}.jpg`, web: true });

const ROWS: { cards: Card[]; reverse: boolean; seconds: number; mobileHidden?: boolean }[] = [
  { cards: [m(1), w(1), m(2), m(3), w(2), m(4), w(3)], reverse: false, seconds: 30 },
  { cards: [w(4), m(5), m(6), w(5), m(7), w(6), m(8)], reverse: true, seconds: 34 },
  { cards: [m(9), m(10), w(7), m(11), w(8), m(12), m(13)], reverse: false, seconds: 38 },
  { cards: [w(9), m(14), w(10), m(15), m(16), w(11), m(17)], reverse: true, seconds: 32, mobileHidden: true },
  { cards: [m(18), w(12), m(19), m(20), w(1), m(21), m(22)], reverse: false, seconds: 40, mobileHidden: true },
];

const CSS = `
@keyframes vp-reel-l { from { transform: translate3d(0,0,0) } to { transform: translate3d(-50%,0,0) } }
@keyframes vp-reel-r { from { transform: translate3d(-50%,0,0) } to { transform: translate3d(0,0,0) } }
.vp-reel-track { animation: vp-reel-l var(--vp-reel-dur) linear infinite; will-change: transform }
.vp-reel-track[data-reverse] { animation-name: vp-reel-r }
@media (prefers-reduced-motion: reduce) { .vp-reel-track { animation-play-state: paused } }
`;

function Strip({ cards }: { cards: Card[] }) {
  return (
    <div className="flex shrink-0 gap-4 pr-4 sm:gap-6 sm:pr-6">
      {cards.map((c, i) => (
        <img
          key={i}
          src={c.src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className={cn(
            'shrink-0 rounded-2xl bg-surface-muted object-cover object-top shadow-[0_12px_32px_rgba(43,15,32,0.18)]',
            c.web ? 'h-[150px] w-[240px] sm:h-[200px] sm:w-[320px]' : 'h-[150px] w-[70px] sm:h-[200px] sm:w-[92px]',
          )}
        />
      ))}
    </div>
  );
}

export function ScreensReel({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('pointer-events-none absolute inset-0 -z-10 overflow-hidden', className)}>
      <style>{CSS}</style>
      <div className="absolute left-1/2 top-1/2 flex w-[220%] -translate-x-1/2 -translate-y-1/2 -rotate-12 flex-col gap-4 opacity-70 sm:w-[180%] sm:gap-6">
        {ROWS.map((r, i) => (
          <div key={i} className={cn('overflow-hidden', r.mobileHidden && 'hidden sm:block')}>
            <div
              className="vp-reel-track flex w-max"
              data-reverse={r.reverse ? '' : undefined}
              style={{ ['--vp-reel-dur' as string]: `${r.seconds}s` }}
            >
              <Strip cards={r.cards} />
              <Strip cards={r.cards} />
            </div>
          </div>
        ))}
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--surface-fallback)_15%,color-mix(in_srgb,var(--surface-fallback)_78%,transparent)_60%,color-mix(in_srgb,var(--surface-fallback)_45%,transparent)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,var(--surface-fallback),transparent_18%,transparent_82%,var(--surface-fallback))]" />
    </div>
  );
}
