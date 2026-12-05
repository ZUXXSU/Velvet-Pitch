'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { motion } from '@velvet/theme/tokens';
import { cn } from '../lib/cn';
import { prefersReducedMotion } from './press';

export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    const reduced = prefersReducedMotion();
    const anim = el.animate(
      reduced
        ? [{ opacity: 0.6 }, { opacity: 1 }]
        : [
            { opacity: 0, translate: `0 ${motion.pageOffset}px` },
            { opacity: 1, translate: '0 0' },
          ],
      { duration: reduced ? 120 : motion.duration.page, easing: motion.easing.enter },
    );
    return () => anim.cancel();
  }, [pathname]);
  return (
    <div ref={ref} className={cn('page-stagger min-w-0', className)} data-page={pathname}>
      {children}
    </div>
  );
}
