'use client';

import { Dialog, PillButton, PillTextarea } from '@velvet/ui';
import { useEffect, useState, type ReactNode } from 'react';

export interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  label?: string;
  placeholder?: string;
  confirmLabel?: string;
  destructive?: boolean;
  required?: boolean;
  minLength?: number;
  loading?: boolean;
  onConfirm: (reason: string) => void;
  children?: ReactNode;
}

export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  label = 'Reason',
  placeholder = 'Explain the decision. This is recorded in the audit log.',
  confirmLabel = 'Confirm',
  destructive = false,
  required = true,
  minLength = 5,
  loading = false,
  onConfirm,
  children,
}: ReasonDialogProps) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason('');
  }, [open]);
  const valid = !required || reason.trim().length >= minLength;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <div className="flex w-full gap-2">
          <PillButton variant="secondary" size="md" className="flex-1" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </PillButton>
          <PillButton
            variant={destructive ? 'danger' : 'ink'}
            size="md"
            className="flex-1"
            loading={loading}
            disabled={!valid}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </PillButton>
        </div>
      }
    >
      <div className="space-y-4">
        {children}
        <PillTextarea
          label={label}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={placeholder}
          rows={4}
          maxLength={1000}
          hint={required ? `At least ${minLength} characters.` : 'Optional.'}
        />
      </div>
    </Dialog>
  );
}
