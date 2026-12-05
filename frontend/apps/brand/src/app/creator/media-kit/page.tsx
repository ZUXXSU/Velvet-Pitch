'use client';

import { useMediaKit, useRegenerateMediaKit } from '@velvet/api-client';
import { Banner, ErrorState, GlassCard, PageHeader, PillButton, VelvetLoader, formatDateTime, pillButtonClass } from '@velvet/ui';
import { Copy, ExternalLink, FileDown, RefreshCw, Share2 } from 'lucide-react';
import { useState } from 'react';
import { MediaKitView } from '@/features/creator-tools/media-kit-view';
import { errorMessage } from '@/lib/errors';

export default function MediaKitPage() {
  const q = useMediaKit();
  const regen = useRegenerateMediaKit();
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const share = async () => {
    if (!q.data) return;
    const url = q.data.shareUrl;
    try {
      if (navigator.share) await navigator.share({ title: `${q.data.data.creator.name} · Media kit`, url });
      else {
        await navigator.clipboard.writeText(url);
        setMsg({ tone: 'success', text: 'Link copied' });
      }
    } catch {
      return;
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader align="start" title="Media kit" subtitle="Your stats, audience, rates and best work — always up to date." />
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {!q.data && !q.isError ? <VelvetLoader /> : null}
      {q.data ? (
        <>
          <GlassCard radius="xl" padding="lg" className="fade-up space-y-3">
            {msg ? <Banner tone={msg.tone}>{msg.text}</Banner> : null}
            <div className="flex flex-wrap items-center gap-2">
              <PillButton
                size="md"
                variant="accent"
                leadingIcon={<RefreshCw />}
                loading={regen.isPending}
                onClick={() =>
                  regen.mutate(undefined, {
                    onSuccess: () => setMsg({ tone: 'success', text: 'Fresh PDF generated' }),
                    onError: (e) => setMsg({ tone: 'danger', text: errorMessage(e) }),
                  })
                }
              >
                {q.data.pdfUrl ? 'Regenerate PDF' : 'Generate PDF'}
              </PillButton>
              {q.data.pdfUrl ? (
                <a href={q.data.pdfUrl} target="_blank" rel="noopener noreferrer" className={pillButtonClass({ variant: 'secondary', size: 'md' })}>
                  <FileDown className="size-4" /> Download PDF
                </a>
              ) : null}
              <PillButton size="md" variant="secondary" leadingIcon={<Share2 />} onClick={() => void share()}>
                Share
              </PillButton>
              <PillButton
                size="md"
                variant="ghost"
                leadingIcon={<Copy />}
                onClick={() => void navigator.clipboard.writeText(q.data!.shareUrl).then(() => setMsg({ tone: 'success', text: 'Link copied' }))}
              >
                Copy link
              </PillButton>
              <a href={q.data.shareUrl} target="_blank" rel="noopener noreferrer" className={pillButtonClass({ variant: 'ghost', size: 'md' })}>
                <ExternalLink className="size-4" /> Web version
              </a>
            </div>
            <p className="text-caption text-on-surface-variant">
              {q.data.generatedAt ? `PDF generated ${formatDateTime(q.data.generatedAt)}` : 'No PDF yet'} · The web version updates live. Contact happens only through Velvet Pitch.
            </p>
          </GlassCard>
          <MediaKitView data={q.data.data} />
        </>
      ) : null}
    </div>
  );
}
