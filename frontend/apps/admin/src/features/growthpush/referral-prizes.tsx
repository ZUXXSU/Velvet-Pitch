'use client';

import { useAdminReferralPrizes, useAwardReferralPrizes, useSaveReferralPrizes } from '@velvet/api-client';
import { EmptyState, ErrorState, GlassCard, PageHeader, PillButton, PillInput, SectionTitle, SkeletonList, formatCount, formatDate, toast } from '@velvet/ui';
import { Award, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/errors';

const thisMonth = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 7);

export function ReferralPrizesAdmin() {
  const [month, setMonth] = useState(thisMonth());
  const q = useAdminReferralPrizes(month);
  const save = useSaveReferralPrizes();
  const award = useAwardReferralPrizes();
  const [rows, setRows] = useState<{ rank: string; gems: string }[]>([]);
  useEffect(() => {
    if (q.data) setRows(q.data.prizes.map((p) => ({ rank: String(p.rank), gems: String(p.gems) })));
  }, [q.data]);
  const num = (s: string) => s.replace(/\D/g, '');
  const onSave = () =>
    save.mutate(
      { month, prizes: rows.filter((r) => r.rank && r.gems).map((r) => ({ rank: Number(r.rank), gems: Number(r.gems) })) },
      { onSuccess: () => toast.success('Prizes saved ✦'), onError: (e) => toast.error(errorMessage(e)) },
    );
  const onAward = () => award.mutate(month, { onSuccess: () => toast.success('Prizes awarded'), onError: (e) => toast.error(errorMessage(e)) });
  return (
    <div className="space-y-5">
      <PageHeader align="start" title="Referral leaderboard" subtitle="Monthly gem prizes for top referrers. Awards run automatically on the 1st." />
      <div className="fade-up flex flex-wrap items-end gap-3">
        <PillInput label="Month" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} containerClassName="w-48" />
        <PillButton size="sm" variant="secondary" leadingIcon={<Award />} trailingIcon={null} loading={award.isPending} disabled={month >= thisMonth()} onClick={onAward}>
          Award now
        </PillButton>
      </div>
      {q.isPending ? (
        <SkeletonList rows={4} />
      ) : q.isError ? (
        <GlassCard>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </GlassCard>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <GlassCard className="fade-up space-y-3">
            <SectionTitle className="mt-0" title="Prizes" />
            {rows.map((r, i) => (
              <div key={i} className="flex items-end gap-2">
                <PillInput label="Rank" inputMode="numeric" value={r.rank} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, rank: num(e.target.value) } : x)))} containerClassName="w-24" />
                <PillInput label="Gems" inputMode="numeric" value={r.gems} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, gems: num(e.target.value) } : x)))} containerClassName="flex-1" />
                <PillButton size="sm" variant="ghost" aria-label="Remove" trailingIcon={null} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </PillButton>
              </div>
            ))}
            <div className="flex flex-wrap justify-between gap-2">
              <PillButton size="sm" variant="secondary" leadingIcon={<Plus />} trailingIcon={null} onClick={() => setRows([...rows, { rank: String(rows.length + 1), gems: '100' }])}>
                Add rank
              </PillButton>
              <PillButton size="sm" loading={save.isPending} onClick={onSave}>
                Save prizes
              </PillButton>
            </div>
          </GlassCard>
          <GlassCard className="fade-up">
            <SectionTitle className="mt-0" title="Awards" />
            {q.data.awards.length === 0 ? (
              <EmptyState title="Not awarded yet" />
            ) : (
              <ul className="space-y-2">
                {q.data.awards.map((a) => (
                  <li key={a.rank} className="flex items-center justify-between gap-2 text-body">
                    <span className="min-w-0 truncate">
                      #{a.rank} {a.name}
                    </span>
                    <span className="shrink-0 tabular">
                      {formatCount(a.gems)} gems · {formatDate(a.awardedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>
        </div>
      )}
    </div>
  );
}
