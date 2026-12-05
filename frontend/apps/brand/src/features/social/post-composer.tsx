'use client';

import { uploadsApi, usePageCampaigns, useSavePost, useSession, type Post, type SessionPageRef } from '@velvet/api-client';
import { PageAvatar, PillButton, Sheet, toast } from '@velvet/ui';
import { ImagePlus, Link2, Video, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { MentionTextarea } from './mention-input';

const MAX_IMAGES = 10;

interface Item {
  key: string;
  url: string;
  type: 'image' | 'video';
}

export function useEditablePages(): SessionPageRef[] {
  const session = useSession();
  return useMemo(() => {
    const active = session.data?.brandMemberships.find((m) => m.active);
    return (active?.pages ?? []).filter((p) => p.role === 'owner' || p.role === 'editor');
  }, [session.data]);
}

export function useCanPost(): { creator: boolean; pages: SessionPageRef[] } {
  const session = useSession();
  const pages = useEditablePages();
  return { creator: !!session.data?.creator, pages };
}

export function PostComposer({
  open,
  onOpenChange,
  post,
  defaultPageId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  post?: Post;
  defaultPageId?: string;
}) {
  const { creator, pages } = useCanPost();
  const [text, setText] = useState(post?.text ?? '');
  const [items, setItems] = useState<Item[]>(post?.media.map((m) => ({ key: m.key, url: m.url, type: m.type })) ?? []);
  const [pageId, setPageId] = useState<string | undefined>(post?.author.type === 'page' ? post.author.id : (defaultPageId ?? (creator ? undefined : pages[0]?.id)));
  const [campaignId, setCampaignId] = useState<string | null>(post?.campaign?.id ?? null);
  const [uploading, setUploading] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const save = useSavePost();
  const page = pages.find((p) => p.id === pageId);
  const campaigns = usePageCampaigns(page?.slug ?? null);
  const liveCampaigns = campaigns.data?.pages.flatMap((p) => p.data) ?? [];
  const hasVideo = items.some((i) => i.type === 'video');
  const canAddMore = !hasVideo && items.length < MAX_IMAGES;

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files];
    const videos = list.filter((f) => f.type.startsWith('video/'));
    if (videos.length && (items.length || list.length > 1)) {
      toast.error('A post can have up to 10 images or one video');
      return;
    }
    const room = MAX_IMAGES - items.length;
    const take = videos.length ? videos.slice(0, 1) : list.slice(0, room);
    setUploading((n) => n + take.length);
    for (const f of take) {
      try {
        const key = await uploadsApi.uploadFile('post_media', f);
        setItems((cur) => [...cur, { key, url: URL.createObjectURL(f), type: f.type.startsWith('video/') ? 'video' : 'image' }]);
      } catch (e) {
        toast.error(e);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const submit = () => {
    if (!text.trim() && !items.length) {
      toast.error('Add some text or media');
      return;
    }
    const body = post
      ? { text: text.trim(), mediaKeys: items.map((i) => i.key), campaignId }
      : { text: text.trim(), mediaKeys: items.map((i) => i.key), ...(pageId ? { asPageId: pageId } : {}), ...(campaignId ? { campaignId } : {}) };
    save.mutate(
      { postId: post?.id, body },
      {
        onSuccess: () => {
          toast.success(post ? 'Post updated' : 'Posted');
          onOpenChange(false);
          if (!post) {
            setText('');
            setItems([]);
            setCampaignId(null);
          }
        },
        onError: (e) => toast.error(e),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={post ? 'Edit post' : 'New post'}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <span className="text-caption text-on-surface-variant">{text.length}/3000</span>
          <PillButton onClick={submit} loading={save.isPending} disabled={uploading > 0}>
            {post ? 'Save' : 'Post'}
          </PillButton>
        </div>
      }
    >
      <div className="space-y-4">
        {!post && (pages.length > 0 || creator) ? (
          <div className="flex min-w-0 flex-wrap gap-2" role="radiogroup" aria-label="Post as">
            {creator ? (
              <button type="button" role="radio" aria-checked={!pageId} onClick={() => setPageId(undefined)} className={`press pearl rounded-pill px-3 py-1.5 text-label ${!pageId ? 'glass-rose' : 'bg-chip text-on-surface'}`}>
                Me
              </button>
            ) : null}
            {pages.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={pageId === p.id}
                onClick={() => {
                  setPageId(p.id);
                  setCampaignId(null);
                }}
                className={`press pearl inline-flex max-w-full items-center gap-2 rounded-pill px-3 py-1.5 text-label ${pageId === p.id ? 'glass-rose' : 'bg-chip text-on-surface'}`}
              >
                <PageAvatar page={p} size={20} showVerified={false} />
                <span className="truncate">{p.name}</span>
              </button>
            ))}
          </div>
        ) : null}
        <MentionTextarea value={text} onChange={setText} maxLength={3000} rows={5} label="Post text" placeholder="Share an update. Type @ to mention a creator or page." onSubmit={submit} autoFocus />
        {items.length ? (
          <ul aria-label="Attached media" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {items.map((i) => (
              <li key={i.key} className="fade-up relative aspect-square overflow-hidden rounded-card bg-surface-muted">
                {i.type === 'video' ? <video src={i.url} className="size-full object-cover" muted /> : <img src={i.url} alt="" className="size-full object-cover" />}
                <button
                  type="button"
                  aria-label="Remove"
                  onClick={() => setItems((cur) => cur.filter((x) => x.key !== i.key))}
                  className="press absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60 text-white"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime" onChange={(e) => { void onFiles(e.target.files); e.target.value = ''; }} />
          <PillButton size="sm" variant="secondary" leadingIcon={<ImagePlus />} trailingIcon={null} disabled={!canAddMore || uploading > 0} onClick={() => fileRef.current?.click()}>
            {uploading > 0 ? 'Uploading…' : `Photos / video${items.length && !hasVideo ? ` (${items.length}/10)` : ''}`}
          </PillButton>
          {hasVideo ? (
            <span className="inline-flex items-center gap-1 text-caption text-on-surface-variant">
              <Video className="size-4" /> 1 video
            </span>
          ) : null}
        </div>
        {page && liveCampaigns.length ? (
          <label className="block space-y-1">
            <span className="inline-flex items-center gap-1 text-label font-semibold text-on-surface">
              <Link2 className="size-4" /> Link a campaign
            </span>
            <select
              value={campaignId ?? ''}
              onChange={(e) => setCampaignId(e.target.value || null)}
              className="glass block w-full min-w-0 rounded-pill px-4 py-2 text-body text-on-surface"
            >
              <option value="">No campaign</option>
              {liveCampaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
    </Sheet>
  );
}
