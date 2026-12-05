'use client';

import { AlertTriangle, Info, X, XCircle } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { DrawCheck } from '../motion/draw-check';

export type ToastKind = 'default' | 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  kind: ToastKind;
  title: ReactNode;
  description?: ReactNode;
  action?: { label: string; onClick: () => void };
  duration: number;
}

type Listener = () => void;

let items: ToastItem[] = [];
let seq = 0;
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function emit() {
  for (const l of listeners) l();
}

function dismiss(id: number) {
  const t = timers.get(id);
  if (t) clearTimeout(t);
  timers.delete(id);
  items = items.filter((i) => i.id !== id);
  emit();
}

interface ToastOptions {
  description?: ReactNode;
  action?: { label: string; onClick: () => void };
  duration?: number;
}

function push(kind: ToastKind, title: ReactNode, opts: ToastOptions = {}): number {
  const id = ++seq;
  const duration = opts.duration ?? (kind === 'error' ? 6000 : 4000);
  items = [...items.slice(-3), { id, kind, title, description: opts.description, action: opts.action, duration }];
  emit();
  if (duration > 0 && typeof window !== 'undefined') {
    timers.set(
      id,
      setTimeout(() => dismiss(id), duration),
    );
  }
  return id;
}

export const toast = Object.assign((title: ReactNode, opts?: ToastOptions) => push('default', title, opts), {
  success: (title: ReactNode, opts?: ToastOptions) => push('success', title, opts),
  error: (titleOrError: ReactNode | unknown, opts?: ToastOptions) => {
    const title =
      titleOrError instanceof Error
        ? titleOrError.message
        : typeof titleOrError === 'string' || typeof titleOrError === 'number'
          ? titleOrError
          : titleOrError && typeof titleOrError === 'object' && 'message' in (titleOrError as object)
            ? String((titleOrError as { message: unknown }).message)
            : 'Something went wrong';
    return push('error', title as ReactNode, opts);
  },
  warning: (title: ReactNode, opts?: ToastOptions) => push('warning', title, opts),
  info: (title: ReactNode, opts?: ToastOptions) => push('info', title, opts),
  dismiss,
});

function subscribe(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const emptyItems: ToastItem[] = [];

const iconFor: Record<ToastKind, ReactNode> = {
  default: null,
  success: (
    <span className="glass-edge relative inline-flex size-6 items-center justify-center rounded-full bg-[#17b26a] text-white">
      <DrawCheck size={14} />
    </span>
  ),
  error: <XCircle className="size-5 text-danger" />,
  warning: <AlertTriangle className="size-5 text-warning" />,
  info: <Info className="size-5 text-info" />,
};

export function Toaster() {
  const list = useSyncExternalStore(
    subscribe,
    () => items,
    () => emptyItems,
  );
  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4 md:inset-x-auto md:bottom-6 md:right-6 md:top-auto md:items-end"
    >
      {list.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={cn(
            'glass-ink depth-3 pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-card px-4 py-3.5',
            'animate-[hc-toast-in_var(--dur-spring)_var(--ease-spring)]',
          )}
        >
          {iconFor[t.kind] ? <span className="mt-0.5 shrink-0">{iconFor[t.kind]}</span> : null}
          <div className="min-w-0 flex-1">
            <p className="text-label font-semibold">{t.title}</p>
            {t.description ? <p className="mt-0.5 text-caption opacity-75">{t.description}</p> : null}
          </div>
          {t.action ? (
            <button
              type="button"
              onClick={() => {
                t.action?.onClick();
                dismiss(t.id);
              }}
              className="glass-flat press relative shrink-0 rounded-pill px-3 py-1.5 text-caption font-semibold text-[var(--glass-on-ink)]"
            >
              {t.action.label}
            </button>
          ) : null}
          <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="shrink-0 opacity-60 hover:opacity-100">
            <X className="size-4" />
          </button>
        </div>
      ))}
      <style>{`@keyframes hc-toast-in{from{opacity:0;transform:translateY(-12px) scale(.96)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[role=status].glass-ink,[role=alert].glass-ink{animation:none!important}}`}</style>
    </div>
  );
}
