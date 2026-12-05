'use client';

import { useEffect, type RefObject } from 'react';
import { motion } from '@velvet/theme/tokens';
import { isFinePointer, prefersReducedMotion, tiltReset, tiltTo } from './press';

export function useTilt<T extends HTMLElement>(ref: RefObject<T | null>, max: number = motion.tiltMax): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !isFinePointer() || prefersReducedMotion()) return;
    let frame = 0;
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => tiltTo(el, e.clientX, e.clientY, max));
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      tiltReset(el);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      tiltReset(el);
    };
  }, [ref, max]);
}
