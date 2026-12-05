'use client';

import { useCallback, type KeyboardEvent, type PointerEvent } from 'react';
import { pressIn, pressOut } from './press';

export interface PressHandlers<T extends HTMLElement> {
  onPointerDown: (e: PointerEvent<T>) => void;
  onPointerUp: (e: PointerEvent<T>) => void;
  onPointerLeave: (e: PointerEvent<T>) => void;
  onPointerCancel: (e: PointerEvent<T>) => void;
  onKeyDown: (e: KeyboardEvent<T>) => void;
  onKeyUp: (e: KeyboardEvent<T>) => void;
}

export function usePress<T extends HTMLElement = HTMLElement>(): PressHandlers<T> {
  const down = useCallback((e: PointerEvent<T>) => {
    if (e.button !== 0) return;
    pressIn(e.currentTarget, e.clientX, e.clientY);
  }, []);
  const up = useCallback((e: PointerEvent<T>) => pressOut(e.currentTarget), []);
  const keyDown = useCallback((e: KeyboardEvent<T>) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) pressIn(e.currentTarget);
  }, []);
  const keyUp = useCallback((e: KeyboardEvent<T>) => {
    if (e.key === 'Enter' || e.key === ' ') pressOut(e.currentTarget);
  }, []);
  return { onPointerDown: down, onPointerUp: up, onPointerLeave: up, onPointerCancel: up, onKeyDown: keyDown, onKeyUp: keyUp };
}
