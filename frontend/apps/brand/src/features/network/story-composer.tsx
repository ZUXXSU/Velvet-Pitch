'use client';

import { uploadsApi, useCreateStory, useSearch } from '@velvet/api-client';
import { Field, PillButton, Sheet, toast } from '@velvet/ui';
import { ImagePlus, Link2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

const ACCEPT = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime';

export function StoryComposer({ open, onOpenChange, pageId }: { open: boolean; onOpenChange: (v: boolean) => void; pageId?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const create = useCreateStory();
  const [linkQ, setLinkQ] = useState('');
  const [link, setLink] = useState<{ type: 'campaign' | 'page'; id: string; label: string } | null>(null);
  const found = useSearch(link ? '' : linkQ, 'all', 5);
  const options = [
    ...(found.data?.campaigns ?? []).map((c) => ({ type: 'campaign' as const, id: c.id, label: c.title })),
    ...(found.data?.pages ?? []).map((pg) => ({ type: 'page' as const, id: pg.id, label: pg.name })),
  ];

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const reset = () => {
    setFile(null);
    setCaption('');
    setProgress(null);
    setLink(null);
    setLinkQ('');
  };

  const submit = async () => {
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    if (file.size > (isVideo ? 50 : 10) * 1024 * 1024) return toast.error(isVideo ? 'Videos can be up to 50 MB' : 'Images can be up to 10 MB');
    try {
      setProgress(0);
      const mediaKey = await uploadsApi.uploadFile('story', file, setProgress);
      await create.mutateAsync({ mediaKey, mediaType: isVideo ? 'video' : 'image', caption: caption.trim() || undefined, pageId, link: link ? { type: link.type, id: link.id } : undefined });
      toast.success('Story shared for 24 hours');
      reset();
      onOpenChange(false);
    } catch (e) {
      setProgress(null);
      toast.error(e);
    }
  };

  const busy = progress !== null;

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
      title="New story"
      description="Image or a short video (up to 15 seconds). Visible for 24 hours."
      size="sm"
      footer={
        <PillButton onClick={() => void submit()} disabled={!file || busy} loading={busy} className="w-full">
          {busy ? `Uploading ${Math.round((progress ?? 0) * 100)}%` : 'Share story'}
        </PillButton>
      }
    >
      <div className="space-y-4">
        <label className="press relative flex aspect-[9/16] max-h-[50dvh] w-full cursor-pointer items-center justify-center overflow-hidden rounded-card-xl border border-dashed border-outline bg-surface-muted/60">
          {preview && file?.type.startsWith('video/') ? (
            <video src={preview} className="h-full w-full object-cover" muted autoPlay loop playsInline />
          ) : preview ? (
            <img src={preview} alt="Story preview" className="h-full w-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-2 text-on-surface-variant">
              <ImagePlus className="size-8" />
              <span className="text-label">Choose a photo or video</span>
            </span>
          )}
          <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <Field label="Caption (optional)">
          <input
            value={caption}
            maxLength={200}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full rounded-field bg-surface-muted px-3 py-2.5 text-body text-on-surface outline-none focus:ring-2 focus:ring-accent"
            placeholder="Say something…"
          />
        </Field>
        <Field label="Link a campaign or page (optional)">
          {link ? (
            <span className="flex items-center gap-2 rounded-field bg-surface-muted px-3 py-2.5 text-body text-on-surface">
              <Link2 className="size-4 shrink-0 text-accent-text" />
              <span className="min-w-0 flex-1 truncate">{link.label}</span>
              <button type="button" aria-label="Remove link" onClick={() => setLink(null)} className="press shrink-0 rounded-full p-1">
                <X className="size-4" />
              </button>
            </span>
          ) : (
            <div className="space-y-1.5">
              <input
                value={linkQ}
                maxLength={80}
                onChange={(e) => setLinkQ(e.target.value)}
                className="w-full rounded-field bg-surface-muted px-3 py-2.5 text-body text-on-surface outline-none focus:ring-2 focus:ring-accent"
                placeholder="Search campaigns or pages"
              />
              {linkQ.trim() && options.length ? (
                <ul className="fade-up space-y-1">
                  {options.map((o) => (
                    <li key={`${o.type}-${o.id}`}>
                      <button type="button" onClick={() => setLink(o)} className="press flex w-full min-w-0 items-center gap-2 rounded-card bg-surface-muted/60 px-3 py-2 text-left text-label text-on-surface">
                        <span className="min-w-0 flex-1 truncate">{o.label}</span>
                        <span className="shrink-0 text-caption text-on-surface-variant">{o.type === 'campaign' ? 'Campaign' : 'Page'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
        </Field>
      </div>
    </Sheet>
  );
}
