'use client';

import { CountUp, LivePill, StatPill, VelvetVideo, prefersReducedMotion } from '@velvet/ui';
import { BadgeCheck, Eye, Heart, Sparkles, UserCheck } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

function Floater({ depth, className, children, delay }: { depth: number; className: string; children: ReactNode; delay: number }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute z-20 ${className}`}
      style={
        {
          transform: `translate3d(calc(var(--hx, 0) * ${depth}px), calc(var(--hy, 0) * ${depth}px + var(--hs, 0) * ${depth * 0.6}px), 0) rotateX(calc(var(--hy, 0) * -6deg)) rotateY(calc(var(--hx, 0) * 6deg))`,
        } as CSSProperties
      }
    >
      <div className="float-in" style={{ animationDelay: `${delay}ms` }}>
        {children}
      </div>
    </div>
  );
}

export function HeroStage() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    let raf = 0;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--hx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
        el.style.setProperty('--hy', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
      });
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const k = Math.max(-1, Math.min(1, -r.top / Math.max(1, r.height)));
        el.style.setProperty('--hs', (k * -1).toFixed(3));
      });
    };
    if (fine) window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div ref={ref} className="relative [perspective:900px]" data-testid="hero-stage">
      <div
        className="glass-strong depth-3 relative rounded-card-xl p-3 transition-transform duration-300 [transform:rotateX(calc(var(--hy,0)*-2deg))_rotateY(calc(var(--hx,0)*3deg))] [transform-style:preserve-3d]"
      >
        <span aria-hidden className="pop-in absolute -right-3 -top-4 z-10 text-4xl text-gold">✦</span>
        <span aria-hidden className="pop-in absolute -bottom-4 -left-3 z-10 text-3xl text-accent-text [animation-delay:200ms]">♡</span>
        <div className="relative aspect-video w-full overflow-hidden rounded-media bg-surface-muted">
          <VelvetVideo id="landingHeroLoop" priority className="absolute inset-0 dark:hidden" />
          <VelvetVideo id="landingHeroLoopDark" priority className="absolute inset-0 hidden dark:block" />
          <div className="absolute right-3 top-3 flex gap-2">
            <StatPill icon={<Eye />} value="2.4L" label="views" />
            <LivePill />
          </div>
          <div className="absolute bottom-3 left-3 flex gap-2">
            <StatPill icon={<Heart />} value="18.2K" label="likes" />
            <StatPill icon={<UserCheck />} value="Trust 92" label="trust score" />
          </div>
        </div>
      </div>

      <Floater depth={14} delay={180} className="-left-3 top-[18%] hidden sm:block lg:-left-10">
        <div className="glass-strong depth-3 flex items-center gap-3 rounded-[22px] py-2.5 pl-2.5 pr-4">
          <span className="glass-rose icon-3d flex size-10 items-center justify-center rounded-full [&_svg]:size-5">
            <Sparkles />
          </span>
          <div>
            <p className="text-caption text-on-surface-variant">New applications</p>
            <p className="text-title tabular text-on-surface">
              +<CountUp value={128} />
            </p>
          </div>
        </div>
      </Floater>

      <Floater depth={-18} delay={320} className="-right-2 bottom-[16%] hidden sm:block lg:-right-8">
        <div className="glass-strong depth-3 flex items-center gap-2.5 rounded-[22px] px-3.5 py-2.5">
          <span className="glass-edge icon-3d flex size-9 items-center justify-center rounded-full bg-success-soft text-[color-mix(in_oklab,var(--success)_72%,var(--on-surface))] [&_svg]:size-5">
            <BadgeCheck />
          </span>
          <div>
            <p className="text-label font-semibold text-on-surface">Trust 92</p>
            <p className="text-caption text-on-surface-variant">Verified creator</p>
          </div>
        </div>
      </Floater>

      <Floater depth={24} delay={460} className="-top-5 left-[38%] hidden md:block">
        <span className="glass-rose depth-2 inline-flex h-9 items-center gap-1.5 rounded-pill px-4 text-label font-semibold">
          <Heart className="size-4 fill-current" /> Shortlisted
        </span>
      </Floater>
    </div>
  );
}
