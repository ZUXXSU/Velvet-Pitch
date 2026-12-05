'use client';

import { useEffect } from 'react';
import { findPressTarget, isFinePointer, prefersReducedMotion, pressIn, pressOut, tiltReset, tiltTo } from './press';

export function MotionRoot() {
  useEffect(() => {
    let active: HTMLElement | null = null;
    let tilted: HTMLElement | null = null;
    let frame = 0;
    const release = () => {
      if (active) pressOut(active);
      active = null;
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const el = findPressTarget(e.target);
      if (!el) return;
      release();
      active = el;
      pressIn(el, e.clientX, e.clientY);
    };
    const keyDown = (e: KeyboardEvent) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
      const el = findPressTarget(e.target);
      if (!el || el.matches('input, textarea, select')) return;
      release();
      active = el;
      pressIn(el);
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') release();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const target = e.target instanceof Element ? (e.target.closest('.tilt') as HTMLElement | null) : null;
      if (tilted && tilted !== target) {
        tiltReset(tilted);
        tilted = null;
      }
      if (!target || !isFinePointer() || prefersReducedMotion()) return;
      tilted = target;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (tilted) tiltTo(tilted, e.clientX, e.clientY);
      });
    };
    document.addEventListener('pointerdown', down, { passive: true });
    document.addEventListener('pointerup', release, { passive: true });
    document.addEventListener('pointercancel', release, { passive: true });
    document.addEventListener('dragstart', release, { passive: true });
    document.addEventListener('keydown', keyDown);
    document.addEventListener('keyup', keyUp);
    document.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('blur', release);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', release);
      document.removeEventListener('pointercancel', release);
      document.removeEventListener('dragstart', release);
      document.removeEventListener('keydown', keyDown);
      document.removeEventListener('keyup', keyUp);
      document.removeEventListener('pointermove', move);
      window.removeEventListener('blur', release);
    };
  }, []);
  return null;
}
