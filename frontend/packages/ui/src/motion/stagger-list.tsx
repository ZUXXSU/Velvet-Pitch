'use client';

import { type CSSProperties, type ElementType, type ReactNode } from 'react';
import { motion } from '@velvet/theme/tokens';
import { cn } from '../lib/cn';
import { useReducedMotion } from './use-reduced-motion';

export function staggerDelay(index: number, step: number = motion.staggerStep, max: number = motion.staggerMax): number {
  return Math.min(Math.max(index, 0), max - 1) * step;
}

export function useStagger(index: number): CSSProperties {
  const reduced = useReducedMotion();
  if (reduced) return {};
  return { animationDelay: `${staggerDelay(index)}ms` };
}

export interface StaggerListProps {
  as?: ElementType;
  className?: string;
  children: ReactNode;
}

export function StaggerList({ as: Tag = 'div', className, children }: StaggerListProps) {
  const reduced = useReducedMotion();
  return (
    <Tag className={cn(!reduced && 'stagger-in', className)} data-stagger={reduced ? 'off' : 'on'}>
      {children}
    </Tag>
  );
}
