'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from '@velvet/theme/tokens';
import { prefersReducedMotion } from './press';

const NUM = /-?\d[\d,]*(?:\.\d+)?/;

export function parseCountable(text: string): { prefix: string; value: number; decimals: number; suffix: string; grouped: boolean } | null {
  const m = NUM.exec(text);
  if (!m) return null;
  const raw = m[0];
  const value = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  const dot = raw.indexOf('.');
  return {
    prefix: text.slice(0, m.index),
    value,
    decimals: dot >= 0 ? raw.length - dot - 1 : 0,
    suffix: text.slice(m.index + raw.length),
    grouped: raw.includes(','),
  };
}

export function formatCountFrame(p: NonNullable<ReturnType<typeof parseCountable>>, v: number): string {
  const n = v.toFixed(p.decimals);
  const body = p.grouped ? Number(n).toLocaleString('en-IN', { minimumFractionDigits: p.decimals, maximumFractionDigits: p.decimals }) : n;
  return `${p.prefix}${body}${p.suffix}`;
}

export interface CountUpProps {
  value: number | string;
  duration?: number;
  className?: string;
}

export function CountUp({ value, duration = motion.duration.countUp, className }: CountUpProps) {
  const final = String(value);
  const ref = useRef<HTMLSpanElement>(null);
  const [frame, setFrame] = useState<string | null>(null);
  useEffect(() => {
    const parsed = parseCountable(final);
    const el = ref.current;
    if (!parsed || !el || prefersReducedMotion() || parsed.value === 0 || typeof requestAnimationFrame === 'undefined') return;
    let raf = 0;
    let start = 0;
    const run = () => {
      const step = (t: number) => {
        if (!start) start = t;
        const k = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - k, 3);
        setFrame(k >= 1 ? null : formatCountFrame(parsed, parsed.value * eased));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    if (typeof IntersectionObserver === 'undefined') {
      run();
      return () => {
        cancelAnimationFrame(raf);
        setFrame(null);
      };
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        run();
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      setFrame(null);
    };
  }, [final, duration]);
  return (
    <span ref={ref} className={className} data-count-up={final}>
      {frame ?? final}
    </span>
  );
}
