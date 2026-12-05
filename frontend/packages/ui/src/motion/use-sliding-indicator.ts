'use client';

import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

export function useSlidingIndicator(container: RefObject<HTMLElement | null>, selector: string, key: unknown): CSSProperties | null {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const measure = () => {
      const el = root.querySelector<HTMLElement>(selector);
      if (!el) {
        setStyle(null);
        return;
      }
      setStyle({
        width: el.offsetWidth,
        height: el.offsetHeight,
        transform: `translate(${el.offsetLeft}px, ${el.offsetTop}px)`,
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [container, selector, key]);
  return style;
}
