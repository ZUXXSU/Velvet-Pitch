'use client';

import { isApiError, useMyBranchRequests, useRequestBranch, useSearch, type BrandPageManaged, type PageSummary } from '@velvet/api-client';
import { Banner, DrawCheck, GlassCard, PillButton, PillTextarea, SectionTitle, Sheet, StatusChip, cn, PageAvatar } from '@velvet/ui';
import { GitBranch } from 'lucide-react';
import { useState } from 'react';
import { SearchBar } from '@/features/search/search-bar';

export function branchErrorMessage(e: unknown): string {
  if (isApiError(e)) {
    if (e.code === 'REQUEST_PENDING') return 'A request for this page is already waiting for review.';
    if (e.code === 'ALREADY_BRANCH') return 'This page is already a branch.';
    if (e.code === 'NOT_A_MASTER') return 'That page is not a master page.';
    return e.message;
  }
  return 'Could not send the request.';
}

export function BranchRequestCard({ page }: { page: BrandPageManaged }) {
  const mine = useMyBranchRequests();
  const request = useRequestBranch();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [master, setMaster] = useState<PageSummary | null>(null);
  const [message, setMessage] = useState('');
  const search = useSearch(q, 'pages', 10);
  const masters = (search.data?.pages ?? []).filter((p) => p.kind === 'master');
  const requests = (mine.data ?? []).filter((r) => r.page.id === page.id);
  const pending = requests.some((r) => r.status === 'pending');

  if (page.kind === 'branch' || page.kind === 'master') {
    return page.kind === 'branch' && page.parent ? (
      <GlassCard radius="xl" padding="lg" className="fade-up flex items-center gap-3">
        <GitBranch className="size-5 text-accent" />
        <p className="text-body text-on-surface">
          Branch of <span className="font-semibold">{page.parent.name}</span>
        </p>
      </GlassCard>
    ) : null;
  }

  return (
    <GlassCard radius="xl" padding="lg" className="fade-up space-y-4" aria-label="Branch page">
      <SectionTitle
        title="Become a branch"
        action={
          page.myRole === 'owner' && !pending ? (
            <PillButton size="sm" variant="secondary" trailingIcon={null} leadingIcon={<GitBranch />} onClick={() => setOpen(true)}>
              Request branch page
            </PillButton>
          ) : undefined
        }
      />
      <p className="text-body text-on-surface-variant">
        Link this page under a master brand page so creators see the whole family together.
      </p>
      {requests.length ? (
        <ul aria-label="Branch requests" className="stagger-in space-y-2">
          {requests.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-card bg-surface-muted/60 p-3">
              <PageAvatar page={r.master} size={36} />
              <span className="min-w-0 flex-1 truncate text-label text-on-surface">{r.master.name}</span>
              <StatusChip status={r.status} />
              {r.reason ? <span className="text-caption text-on-surface-variant">{r.reason}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <Sheet
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) request.reset();
        }}
        title={request.isSuccess ? 'Request sent' : 'Request branch page'}
        description={request.isSuccess ? undefined : 'The Velvet Pitch team reviews every branch request.'}
        footer={
          request.isSuccess ? (
            <PillButton fullWidth onClick={() => setOpen(false)}>
              Done
            </PillButton>
          ) : (
            <PillButton
              fullWidth
              disabled={!master}
              loading={request.isPending}
              onClick={() => master && request.mutate({ pageId: page.id, masterPageId: master.id, message: message.trim() || undefined })}
            >
              Send request
            </PillButton>
          )
        }
      >
        {request.isSuccess ? (
          <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="pop-in flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
              <DrawCheck size={32} />
            </span>
            <p className="text-body text-on-surface-variant">We'll notify you once {master?.name} approves.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {request.isError ? <Banner tone="danger">{branchErrorMessage(request.error)}</Banner> : null}
            <SearchBar value={q} label="Find master page" placeholder="Search master pages" onChange={setQ} onSubmit={setQ} />
            <ul role="listbox" aria-label="Master pages" className="stagger-in max-h-60 space-y-2 overflow-y-auto">
              {masters.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={master?.id === m.id}
                    onClick={() => setMaster(m)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-card bg-surface-solid p-3 text-left ring-2 transition-shadow',
                      master?.id === m.id ? 'ring-primary' : 'ring-transparent hover:ring-outline',
                    )}
                  >
                    <PageAvatar page={m} size={36} />
                    <span className="text-label font-semibold text-on-surface">{m.name}</span>
                  </button>
                </li>
              ))}
              {q && !search.isPending && masters.length === 0 ? (
                <li className="px-2 text-caption text-on-surface-variant">No master pages match.</li>
              ) : null}
            </ul>
            <PillTextarea label="Message" rows={3} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
        )}
      </Sheet>
    </GlassCard>
  );
}
