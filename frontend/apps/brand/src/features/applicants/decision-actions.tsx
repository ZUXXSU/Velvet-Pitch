'use client';

import { useDecideApplication, type Application, type ApplicationDecision } from '@velvet/api-client';
import { CircleIconButton, ConfirmDialog, PillTextarea, SparkleBurst, toast } from '@velvet/ui';
import { Check, Star, X } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/lib/errors';

const decidable: Application['status'][] = ['applied', 'under_review', 'shortlisted'];

export function canDecide(a: Application): boolean {
  return decidable.includes(a.status);
}

export function DecisionActions({ application, size = 'md' }: { application: Application; size?: 'lg' | 'md' | 'sm' }) {
  const decide = useDecideApplication();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [burst, setBurst] = useState<{ key: string; n: number }>({ key: '', n: 0 });

  if (!canDecide(application)) return null;

  const run = (action: ApplicationDecision, r?: string) =>
    decide.mutate(
      { id: application.id, action, reason: r },
      {
        onSuccess: () => {
          toast.success(action === 'approve' ? 'Creator approved' : action === 'shortlist' ? 'Added to shortlist' : 'Application rejected');
          setRejectOpen(false);
          setReason('');
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  return (
    <>
      <CircleIconButton label="Reject" icon={<X />} variant="danger" size={size} disabled={decide.isPending} onClick={() => setRejectOpen(true)} />
      {application.status !== 'shortlisted' ? (
        <span className="relative inline-flex">
          <CircleIconButton
            label="Shortlist"
            icon={<Star />}
            variant="solid"
            size={size}
            disabled={decide.isPending}
            onClick={() => {
              setBurst((b) => ({ key: 'shortlist', n: b.n + 1 }));
              run('shortlist');
            }}
          />
          <SparkleBurst trigger={burst.key === 'shortlist' ? burst.n : 0} />
        </span>
      ) : null}
      <span className="relative inline-flex">
        <CircleIconButton
          label="Approve"
          icon={<Check />}
          variant="ink"
          size={size}
          disabled={decide.isPending}
          onClick={() => {
            setBurst((b) => ({ key: 'approve', n: b.n + 1 }));
            run('approve');
          }}
        />
        <SparkleBurst trigger={burst.key === 'approve' ? burst.n : 0} />
      </span>
      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject this application?"
        description="The creator is notified. Their credit is refunded per platform policy."
        confirmLabel="Reject"
        destructive
        loading={decide.isPending}
        onConfirm={() => run('reject', reason.trim() || undefined)}
      >
        <PillTextarea
          label="Reason (optional)"
          rows={3}
          maxLength={280}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Audience doesn’t match our target cities"
          hint="Keep it professional. Contact details are automatically removed."
        />
      </ConfirmDialog>
    </>
  );
}
