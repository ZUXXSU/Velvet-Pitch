'use client';

import { useEffect, useState } from 'react';

export function useScrolled(threshold = 8, enabled = true): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const read = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setScrolled(window.scrollY > threshold));
    };
    read();
    window.addEventListener('scroll', read, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', read);
    };
  }, [threshold, enabled]);
  return scrolled;
}
