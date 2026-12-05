'use client';

import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  side?: 'auto' | 'bottom' | 'center';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  hideClose?: boolean;
}

const widthClass = { sm: 'md:w-[420px]', md: 'md:w-[520px]', lg: 'md:w-[680px]' } as const;
const centerWidth = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  side = 'auto',
  size = 'md',
  className,
  hideClose = false,
}: SheetProps) {
  const popupClass =
    side === 'center'
      ? cn(
          'fixed left-1/2 top-1/2 z-50 flex max-h-[88dvh] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-card-xl bg-surface-solid shadow-soft outline-none',
          'transition-[opacity,scale] duration-[var(--dur-spring)] [transition-timing-function:var(--ease-spring)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0',
          centerWidth[size],
        )
      : side === 'bottom'
        ? cn(
            'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-card-xl bg-surface-solid shadow-soft outline-none',
            'transition-[translate] duration-[420ms] [transition-timing-function:var(--ease-spring)] data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full data-[ending-style]:duration-200 data-[ending-style]:[transition-timing-function:var(--ease-exit)]',
          )
        : cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] w-full flex-col rounded-t-card-xl bg-surface-solid shadow-soft outline-none',
            'transition-[translate] duration-[420ms] [transition-timing-function:var(--ease-spring)] data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full data-[ending-style]:duration-200 data-[ending-style]:[transition-timing-function:var(--ease-exit)]',
            'md:inset-y-3 md:left-auto md:right-3 md:bottom-3 md:max-h-none md:rounded-card-xl',
            'md:data-[starting-style]:translate-x-[110%] md:data-[starting-style]:translate-y-0 md:data-[ending-style]:translate-x-[110%] md:data-[ending-style]:translate-y-0',
            widthClass[size],
          );

  return (
    <BaseDialog.Root open={open} onOpenChange={(next: boolean) => onOpenChange(next)}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-[rgb(43_15_32/0.32)] backdrop-blur-[3px] transition-opacity duration-[var(--dur-enter-lg)] data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <BaseDialog.Popup className={cn(popupClass, className)}>
          {side !== 'center' ? (
            <div aria-hidden className="flex justify-center pt-3 md:hidden">
              <span className="glass-flat depth-0 h-1.5 w-11 rounded-pill" />
            </div>
          ) : null}
          <div className="flex items-start gap-3 px-6 pb-2 pt-5">
            <div className="min-w-0 flex-1">
              <BaseDialog.Title className="text-h2 text-on-surface">{title}</BaseDialog.Title>
              {description ? (
                <BaseDialog.Description className="mt-1 text-body text-on-surface-variant">{description}</BaseDialog.Description>
              ) : null}
            </div>
            {!hideClose ? (
              <BaseDialog.Close
                aria-label="Close"
                className="glass-strong press glint icon-3d relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-on-surface"
              >
                <X className="size-5" />
              </BaseDialog.Close>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-2">{children}</div>
          {footer ? (
            <div className="glass-edge rounded-b-[inherit] border-t border-outline px-6 pb-[max(16px,env(safe-area-inset-bottom))] pt-4 [--edge:inset_0_1px_0_rgb(255_255_255/0.6)]">{footer}</div>
          ) : null}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

export function Dialog(props: Omit<SheetProps, 'side'>) {
  return <Sheet {...props} side="center" />;
}

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="sm"
      footer={
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="glass-strong press glint relative h-12 flex-1 rounded-pill text-label font-semibold text-on-surface"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={cn(
              'press glint relative h-12 flex-1 rounded-pill text-label font-semibold disabled:opacity-50',
              destructive ? 'glass-danger' : 'glass-rose',
            )}
          >
            {loading ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      }
    >
      {children}
    </Dialog>
  );
}
