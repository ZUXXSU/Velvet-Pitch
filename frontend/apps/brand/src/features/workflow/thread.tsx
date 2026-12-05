'use client';

import { useQueryClient } from '@tanstack/react-query';
import { uploadsApi, useConversation, workflowApi, workflowKeys, type ChatMessage, type WorkflowSide } from '@velvet/api-client';
import {
  ActionMenu,
  Avatar,
  Banner,
  CircleIconButton,
  ConfirmDialog,
  EmptyState,
  GlassCard,
  PageHeader,
  PillSelect,
  PillTextarea,
  Sheet,
  Skeleton,
  formatDateTime,
  pillButtonClass,
  toast,
} from '@velvet/ui';
import { Ban, Check, CheckCheck, FileText, Flag, ImagePlus, MoreHorizontal, Paperclip, ScrollText, Send, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

const REASONS = [
  { value: 'harassment', label: 'Harassment' },
  { value: 'spam', label: 'Spam' },
  { value: 'fraud', label: 'Fraud or scam' },
  { value: 'contact_leak', label: 'Asking to move off-platform' },
  { value: 'other', label: 'Something else' },
];

function Bubble({ m, read }: { m: ChatMessage; read: boolean }) {
  const image = m.kind === 'image' && m.attachmentUrl;
  return (
    <div className={`flex ${m.mine ? 'justify-end' : 'justify-start'} pop-in`}>
      <div
        className={`max-w-[82%] rounded-card px-3.5 py-2.5 shadow-soft sm:max-w-[70%] ${
          m.kind === 'brief' ? 'glass-strong border border-[var(--accent)]/30' : m.mine ? 'glass-rose text-white' : 'glass-strong text-on-surface'
        }`}
      >
        {m.kind === 'brief' ? (
          <p className="mb-1 flex items-center gap-1.5 text-caption font-semibold text-accent-text">
            <ScrollText className="size-3.5" aria-hidden /> Campaign brief
          </p>
        ) : null}
        {image ? (
          <a href={m.attachmentUrl!} target="_blank" rel="noreferrer" className="mb-1 block overflow-hidden rounded-media">
            <img src={m.attachmentUrl!} alt={m.attachmentName ?? 'Shared image'} className="max-h-72 w-full object-cover" />
          </a>
        ) : m.attachmentUrl ? (
          <a href={m.attachmentUrl} target="_blank" rel="noreferrer" className="mb-1 flex items-center gap-2 rounded-media bg-black/10 px-3 py-2 text-body underline-offset-2 hover:underline">
            <FileText className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{m.attachmentName ?? 'Attachment'}</span>
          </a>
        ) : null}
        {m.body ? <p className="whitespace-pre-wrap break-words text-body">{m.body}</p> : null}
        <p className={`mt-1 flex items-center justify-end gap-1 text-[11px] ${m.mine && m.kind !== 'brief' ? 'text-white/80' : 'text-on-surface-variant'}`}>
          {m.masked ? <ShieldAlert className="size-3" aria-label="Contact details hidden" /> : null}
          {formatDateTime(m.createdAt)}
          {m.mine ? read ? <CheckCheck className="size-3.5" aria-label="Read" /> : <Check className="size-3.5" aria-label="Sent" /> : null}
        </p>
      </div>
    </div>
  );
}

export function Thread({ side, id, backHref, applicationHref, draftsHref }: { side: WorkflowSide; id: string; backHref: string; applicationHref: (id: string) => string; draftsHref: (id: string) => string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const conv = useConversation(side, id);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [meta, setMeta] = useState<{ read: string | null; typing: boolean }>({ read: null, typing: false });
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState('harassment');
  const [details, setDetails] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);
  const latest = messages.at(-1)?.createdAt;

  const merge = useCallback((incoming: ChatMessage[]) => {
    setMessages((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }, []);

  useEffect(() => {
    let alive = true;
    void workflowApi.messages(side, id, { limit: 60 }).then((page) => {
      if (!alive) return;
      merge(page.data);
      setMeta({ read: page.counterpartLastReadAt, typing: page.counterpartTyping });
      void workflowApi.read(side, id).then(() => qc.invalidateQueries({ queryKey: workflowKeys.unread(side) }));
    });
    return () => {
      alive = false;
    };
  }, [side, id, merge, qc]);

  useEffect(() => {
    const t = setInterval(() => {
      void workflowApi.messages(side, id, latest ? { after: latest } : { limit: 60 }).then((page) => {
        setMeta({ read: page.counterpartLastReadAt, typing: page.counterpartTyping });
        if (page.data.length) {
          merge(page.data);
          if (page.data.some((m) => !m.mine)) void workflowApi.read(side, id).then(() => qc.invalidateQueries({ queryKey: workflowKeys.unread(side) }));
        }
      });
    }, 4000);
    return () => clearInterval(t);
  }, [side, id, latest, merge, qc]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, meta.typing]);

  const onType = (v: string) => {
    setText(v);
    if (Date.now() - lastTyping.current > 3000) {
      lastTyping.current = Date.now();
      void workflowApi.typing(side, id).catch(() => undefined);
    }
  };

  const send = async (payload: { body?: string; attachmentKey?: string; attachmentName?: string }) => {
    setSending(true);
    try {
      const m = await workflowApi.send(side, id, payload);
      merge([m]);
      if (m.masked) toast('Contact details were hidden', { description: 'Phone numbers and emails stay private until the creator is hired.' });
      void qc.invalidateQueries({ queryKey: workflowKeys.inbox(side) });
    } catch (e) {
      toast.error(e);
    } finally {
      setSending(false);
    }
  };

  const onSubmit = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    await send({ body });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(0);
    try {
      const key = await uploadsApi.uploadFile('message_attachment', file, (f) => setUploading(f));
      await send({ attachmentKey: key, attachmentName: file.name.slice(0, 200) });
    } catch (e) {
      toast.error(e);
    } finally {
      setUploading(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onBrief = async () => {
    try {
      merge([await workflowApi.brief(id)]);
    } catch (e) {
      toast.error(e);
    }
  };

  const onBlock = async () => {
    try {
      await workflowApi.block(side, id, !conv.data?.blockedByMe);
      await conv.refetch();
      setBlockOpen(false);
    } catch (e) {
      toast.error(e);
    }
  };

  const onReport = async () => {
    try {
      await workflowApi.report(side, id, { reason, details: details.trim() || undefined });
      toast.success('Report sent', { description: 'Our trust team will review this conversation.' });
      setReportOpen(false);
      setDetails('');
    } catch (e) {
      toast.error(e);
    }
  };

  const c = conv.data;
  const readAt = meta.read ?? c?.counterpartLastReadAt ?? null;

  return (
    <div className="mx-auto flex h-[calc(100dvh-9rem)] w-full max-w-3xl flex-col gap-3">
      <PageHeader
        backHref={backHref}
        align="start"
        title={
          c ? (
            <span className="flex min-w-0 items-center gap-2">
              <Avatar src={c.counterpartAvatarUrl} name={c.counterpartName} size={36} kind={side === 'creator' ? 'brand' : 'creator'} />
              <span className="truncate">{c.counterpartName}</span>
            </span>
          ) : (
            <Skeleton className="h-8 w-40" />
          )
        }
        subtitle={c ? (meta.typing || c.counterpartTyping ? <span className="text-accent-text">typing…</span> : c.campaignTitle) : undefined}
        actions={
          <ActionMenu
            label="Conversation options"
            icon={<MoreHorizontal />}
            items={[
              ...(c ? [{ key: 'app', label: 'View application', icon: <FileText />, onSelect: () => router.push(applicationHref(c.applicationId)) }] : []),
              ...(c ? [{ key: 'drafts', label: 'Content drafts', icon: <ImagePlus />, onSelect: () => router.push(draftsHref(c.applicationId)) }] : []),
              { key: 'block', label: c?.blockedByMe ? 'Unblock' : 'Block', icon: <Ban />, destructive: !c?.blockedByMe, onSelect: () => setBlockOpen(true) },
              { key: 'report', label: 'Report', icon: <Flag />, destructive: true, onSelect: () => setReportOpen(true) },
            ]}
          />
        }
      />
      {c?.masked ? <Banner tone="info" title="Contact details are hidden">Phone numbers and emails are masked until the creator is hired. Keep the conversation on Velvet Pitch.</Banner> : null}
      <GlassCard padding="sm" className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-1" aria-live="polite">
          {conv.isLoading ? (
            <Skeleton className="h-16 w-2/3" />
          ) : messages.length === 0 ? (
            <EmptyState compact image="emptySearch" title="Start the conversation" description={side === 'brand' ? 'Share the brief or say hello.' : 'Introduce yourself to the brand.'} />
          ) : (
            messages.map((m) => <Bubble key={m.id} m={m} read={!!readAt && readAt >= m.createdAt} />)
          )}
          {meta.typing ? (
            <div className="flex justify-start">
              <span className="glass-strong inline-flex gap-1 rounded-pill px-3 py-2" aria-label="Typing">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="size-1.5 animate-bounce rounded-full bg-on-surface-variant" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </span>
            </div>
          ) : null}
          <div ref={endRef} />
        </div>
        {c && !c.canSend ? (
          <p className="border-t border-white/10 p-3 text-center text-caption text-on-surface-variant">{c.blocked ? 'This conversation is blocked.' : 'This collaboration is closed.'}</p>
        ) : (
          <form
            className="flex items-end gap-2 border-t border-white/10 pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              void onSubmit();
            }}
          >
            <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4" onChange={(e) => void onFile(e.target.files?.[0])} />
            <CircleIconButton label={uploading !== null ? `Uploading ${Math.round(uploading * 100)}%` : 'Attach a file'} icon={<Paperclip />} variant="muted" size="md" disabled={uploading !== null} onClick={() => fileRef.current?.click()} />
            {c?.canSendBrief ? <CircleIconButton label="Send campaign brief" icon={<ScrollText />} variant="muted" size="md" onClick={() => void onBrief()} /> : null}
            <textarea
              aria-label="Message"
              rows={1}
              value={text}
              maxLength={4000}
              placeholder="Write a message"
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void onSubmit();
                }
              }}
              className="glass-strong max-h-40 min-h-11 min-w-0 flex-1 resize-none rounded-card px-4 py-2.5 text-body text-on-surface outline-none placeholder:text-on-surface-variant"
            />
            <CircleIconButton label="Send" icon={<Send />} variant="solid" size="md" type="submit" disabled={sending || !text.trim()} />
          </form>
        )}
      </GlassCard>
      <ConfirmDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={c?.blockedByMe ? 'Unblock this conversation?' : 'Block this conversation?'}
        description={c?.blockedByMe ? 'You will both be able to send messages again.' : 'Neither side will be able to send new messages until you unblock.'}
        confirmLabel={c?.blockedByMe ? 'Unblock' : 'Block'}
        destructive={!c?.blockedByMe}
        onConfirm={() => void onBlock()}
      />
      <Sheet
        open={reportOpen}
        onOpenChange={setReportOpen}
        title="Report conversation"
        description="Reports are confidential."
        footer={
          <button type="button" className={pillButtonClass({ variant: 'danger', fullWidth: true })} onClick={() => void onReport()}>
            Send report
          </button>
        }
      >
        <div className="flex flex-col gap-3">
          <PillSelect label="Reason" options={REASONS} value={reason} onChange={(e) => setReason(e.target.value)} />
          <PillTextarea label="Details (optional)" rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
        </div>
      </Sheet>
      {c ? null : conv.isError ? (
        <p className="text-center text-caption">
          <Link href={backHref}>Back to messages</Link>
        </p>
      ) : null}
    </div>
  );
}
