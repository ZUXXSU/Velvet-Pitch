'use client';

import { useAdminCreatorDetail, useAdminKyc, useKycDecide, useKycDocumentViewUrl, type KycDocType } from '@velvet/api-client';
import {
  Banner,
  CircleIconButton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  GlassCard,
  PageHeader,
  PillButton,
  SkeletonCard,
  Spinner,
  VelvetLoader,
  StatusChip,
  formatDateTime,
  formatRelative,
  toast,
} from '@velvet/ui';
import { images } from '@velvet/ui/images';
import { useAuth } from '@velvet/web-auth';
import { Check, Eye, FileText, Landmark, Lock, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RequirePermission, useCan } from '@/components/guards';
import { useStepUpGate } from '@/components/step-up';
import { ReasonDialog } from '@/features/shared/reason-dialog';
import { formatDuration, useCountdown } from '@/features/shared/use-countdown';
import { errorMessage } from '@/lib/errors';
import { kycDocLabels, kycStatusOptions, labelFor } from '@/lib/labels';
import { P } from '@/lib/permissions';
import { routes } from '@/lib/routes';
import { useIdParam } from '@/lib/use-id-param';

interface Viewer {
  type: KycDocType;
  url: string;
  expiresAt: string;
}

function isPdf(url: string): boolean {
  try {
    return /\.pdf$/i.test(new URL(url, 'https://x').pathname);
  } catch {
    return false;
  }
}

function SecureViewer({ viewer, onClose }: { viewer: Viewer; onClose: () => void }) {
  const { user } = useAuth();
  const remaining = useCountdown(viewer.expiresAt);
  const [loaded, setLoaded] = useState(false);
  const pdf = isPdf(viewer.url);
  const stamp = `${user?.name ?? 'Staff'} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · CONFIDENTIAL`;

  useEffect(() => {
    if (remaining === 0) onClose();
  }, [remaining, onClose]);

  useEffect(() => {
    const block = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && ['s', 'p'].includes(e.key.toLowerCase())) e.preventDefault();
    };
    window.addEventListener('keydown', block);
    return () => window.removeEventListener('keydown', block);
  }, []);

  return (
    <GlassCard
      padding="sm"
      title={kycDocLabels[viewer.type]}
      description={`Link expires in ${formatDuration(remaining)}`}
      actions={<CircleIconButton label="Close viewer" icon={<X />} size="sm" onClick={onClose} />}
    >
      <div className="relative h-[70dvh] select-none overflow-hidden rounded-media bg-surface-muted" onContextMenu={(e) => e.preventDefault()}>
        {!loaded ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <VelvetLoader size={72} />
          </div>
        ) : null}
        {pdf ? (
          <iframe
            src={`${viewer.url}#toolbar=0&navpanes=0`}
            title={kycDocLabels[viewer.type]}
            className="absolute inset-0 size-full"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
          />
        ) : (
          <img
            src={viewer.url}
            alt={kycDocLabels[viewer.type]}
            draggable={false}
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => {
              setLoaded(true);
              toast.error('The document could not be loaded. Request a new link.');
            }}
            className="absolute inset-0 size-full object-contain"
          />
        )}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 grid grid-cols-2 content-around gap-y-16 overflow-hidden opacity-25 mix-blend-multiply dark:mix-blend-screen"
        >
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className="-rotate-[24deg] whitespace-nowrap text-center text-[13px] font-semibold uppercase tracking-widest text-danger">
              {stamp}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2 flex items-center gap-1.5 px-1 text-caption text-on-surface-variant">
        <Lock className="size-3.5" /> Viewing is audited. Do not screenshot, download or share.
      </p>
    </GlassCard>
  );
}

function KycView() {
  const creatorId = useIdParam();
  const can = useCan();
  const { withStepUp } = useStepUpGate();
  const kyc = useAdminKyc(creatorId);
  const creator = useAdminCreatorDetail(creatorId);
  const viewUrl = useKycDocumentViewUrl();
  const decide = useKycDecide();
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [opening, setOpening] = useState<KycDocType | null>(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  if (!creatorId) return <GlassCard><EmptyState image="emptySearch" title="No creator selected" /></GlassCard>;
  if (kyc.isPending) return <div className="space-y-4"><SkeletonCard lines={4} /><SkeletonCard lines={6} /></div>;
  if (kyc.isError || !kyc.data) {
    return (
      <GlassCard>
        <ErrorState error={kyc.error} onRetry={() => void kyc.refetch()} />
      </GlassCard>
    );
  }
  const k = kyc.data;
  const name = creator.data?.name ?? 'Creator';

  const open = async (type: KycDocType) => {
    setOpening(type);
    try {
      const r = await withStepUp(() => viewUrl.mutateAsync({ creatorId, type }), {
        title: 'Verify to view document',
        description: 'KYC documents are shown through a short-lived link. Each view is audited.',
      });
      if (r) setViewer({ type, url: r.url, expiresAt: r.expiresAt });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setOpening(null);
    }
  };

  const doDecide = (action: 'approve' | 'reject', reason?: string) =>
    decide.mutate(
      { creatorId, action, reason },
      {
        onSuccess: () => {
          toast.success(action === 'approve' ? 'KYC approved' : 'KYC rejected', { description: 'The creator has been notified.' });
          setApproveOpen(false);
          setRejectOpen(false);
          setViewer(null);
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  const canDecide = can(P.kycDecide) && (k.overallStatus === 'pending' || k.overallStatus === 'rejected');

  return (
    <div className="space-y-5">
      <PageHeader
        align="start"
        backHref={routes.kyc}
        title={`KYC · ${name}`}
        subtitle={
          <span className="inline-flex items-center gap-2">
            <StatusChip status={k.overallStatus} label={labelFor(kycStatusOptions, k.overallStatus)} size="sm" />
            {creator.data ? (
              <Link href={routes.creator(creatorId)} className="text-accent-text hover:underline">
                Open profile
              </Link>
            ) : null}
          </span>
        }
        actions={
          canDecide ? (
            <div className="flex gap-2">
              <PillButton size="md" variant="danger" trailingIcon={<X />} onClick={() => setRejectOpen(true)}>
                Reject
              </PillButton>
              <PillButton size="md" trailingIcon={<Check />} onClick={() => setApproveOpen(true)}>
                Approve
              </PillButton>
            </div>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-5">
          <GlassCard title="Documents">
            <ul className="divide-y divide-outline/60">
              {k.docs.map((d) => (
                <li key={d.type} className="flex items-center gap-3 py-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                    <FileText className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-label text-on-surface">{kycDocLabels[d.type]}</p>
                    <p className="truncate text-caption text-on-surface-variant">
                      {d.last4 ? `•••• ${d.last4}` : 'No number on file'}
                      {d.updatedAt ? ` · ${formatRelative(d.updatedAt)}` : ''}
                    </p>
                    {d.rejectReason ? <p className="text-caption text-danger">{d.rejectReason}</p> : null}
                  </div>
                  <StatusChip status={d.status} label={labelFor(kycStatusOptions, d.status)} size="sm" />
                  {can(P.kycViewDocument) && d.hasFile ? (
                    <CircleIconButton
                      label={`View ${kycDocLabels[d.type]}`}
                      icon={opening === d.type ? <Spinner /> : <Eye />}
                      size="sm"
                      variant={viewer?.type === d.type ? 'ink' : 'muted'}
                      disabled={!!opening}
                      onClick={() => void open(d.type)}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
            {!k.docs.length ? <EmptyState compact image="emptyApplications" title="No documents submitted" /> : null}
          </GlassCard>
          <GlassCard title="Payout account">
            {k.payoutAccount ? (
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-info-soft text-info">
                  <Landmark className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-label text-on-surface">{k.payoutAccount.holderName}</p>
                  <p className="font-mono text-caption text-on-surface-variant">
                    •••• {k.payoutAccount.accountLast4} · {k.payoutAccount.ifsc}
                  </p>
                </div>
                <StatusChip status={k.payoutAccount.verified ? 'verified' : 'pending'} label={k.payoutAccount.verified ? 'Penny-drop OK' : 'Unverified'} size="sm" />
              </div>
            ) : (
              <p className="text-caption text-on-surface-variant">No bank account added yet.</p>
            )}
          </GlassCard>
          {!can(P.kycViewDocument) ? (
            <Banner tone="locked" title="Documents hidden">
              Viewing documents needs the kyc.view_document permission.
            </Banner>
          ) : null}
        </div>
        {viewer ? (
          <SecureViewer viewer={viewer} onClose={() => setViewer(null)} />
        ) : (
          <GlassCard className="flex min-h-[50dvh] items-center justify-center">
            <EmptyState
              imageSrc={images.kycShield}
              title="Secure document viewer"
              description="Pick a document to open it through a short-lived signed link. You’ll be asked to verify with MFA."
              action={
                <span className="inline-flex items-center gap-1.5 text-caption text-on-surface-variant">
                  <ShieldCheck className="size-4" /> Watermarked with your name and time
                </span>
              }
            />
          </GlassCard>
        )}
      </div>

      <ConfirmDialog
        open={approveOpen}
        onOpenChange={setApproveOpen}
        title="Approve KYC?"
        description={`Confirm all documents for ${name} match and the bank account passed penny-drop. Payouts unlock after approval. Last updated ${
          k.docs[0]?.updatedAt ? formatDateTime(k.docs[0].updatedAt) : '—'
        }.`}
        confirmLabel="Approve"
        loading={decide.isPending}
        onConfirm={() => doDecide('approve')}
      />
      <ReasonDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject KYC"
        description="The creator sees this reason and can resubmit."
        placeholder="e.g. PAN name doesn’t match bank account holder"
        confirmLabel="Reject"
        destructive
        loading={decide.isPending}
        onConfirm={(reason) => doDecide('reject', reason)}
      />
    </div>
  );
}

export default function KycViewPage() {
  return (
    <RequirePermission permission={P.kycRead}>
      <KycView />
    </RequirePermission>
  );
}
