'use client';

import { isApiError, useAppeal, useMyEnforcement, type EnforcementAction } from '@velvet/api-client';
import { Banner, DrawCheck, PillButton, PillTextarea, Sheet, formatDate } from '@velvet/ui';
import { useState } from 'react';

export function activeNotices(list: EnforcementAction[]): EnforcementAction[] {
  return list.filter((a) => a.status === 'applied' && a.action !== 'reinstate');
}

export function EnforcementNotice() {
  const q = useMyEnforcement();
  const appeal = useAppeal();
  const [target, setTarget] = useState<EnforcementAction | null>(null);
  const [text, setText] = useState('');
  const list = activeNotices(q.data ?? []);
  if (!list.length) return null;

  return (
    <div className="fade-up mb-4 space-y-2">
      {list.map((a) => (
        <Banner
          key={a.id}
          tone="danger"
          title={`${a.targetName} was ${a.action === 'terminate' ? 'terminated' : 'suspended'} on ${formatDate(a.appliedAt ?? a.createdAt)}`}
          action={
            a.appealable && !a.appeal ? (
              <PillButton size="sm" variant="secondary" trailingIcon={null} onClick={() => setTarget(a)}>
                Appeal
              </PillButton>
            ) : a.appeal ? (
              <span className="text-caption font-semibold">Appeal {a.appeal.status}</span>
            ) : undefined
          }
        >
          {a.reason}
        </Banner>
      ))}
      <Sheet
        open={!!target}
        onOpenChange={(o) => {
          if (!o) {
            setTarget(null);
            appeal.reset();
            setText('');
          }
        }}
        title={appeal.isSuccess ? 'Appeal sent' : 'Appeal this decision'}
        footer={
          appeal.isSuccess ? (
            <PillButton fullWidth onClick={() => setTarget(null)}>
              Done
            </PillButton>
          ) : (
            <PillButton fullWidth disabled={text.trim().length < 20} loading={appeal.isPending} onClick={() => target && appeal.mutate({ id: target.id, text: text.trim() })}>
              Send appeal
            </PillButton>
          )
        }
      >
        {appeal.isSuccess ? (
          <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="pop-in flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
              <DrawCheck size={32} />
            </span>
            <p className="text-body text-on-surface-variant">A different admin will review your appeal.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {appeal.isError ? (
              <Banner tone="danger">{isApiError(appeal.error) && appeal.error.code === 'APPEAL_EXISTS' ? 'You have already appealed this decision.' : 'Could not send the appeal.'}</Banner>
            ) : null}
            <PillTextarea label="Why should we reconsider?" hint="At least 20 characters." rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        )}
      </Sheet>
    </div>
  );
}
