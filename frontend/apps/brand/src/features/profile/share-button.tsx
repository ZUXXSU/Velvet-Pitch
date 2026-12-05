'use client';

import { PillButton, withBasePath, toast, type PillButtonSize, type PillButtonVariant } from '@velvet/ui';
import { Share2 } from 'lucide-react';

export async function shareLink(path: string, title: string, text?: string): Promise<void> {
  const url = new URL(withBasePath(path), window.location.origin).toString();
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast.success('Link copied');
  } catch {
    toast.error('Could not copy the link');
  }
}

export function ShareButton({
  path,
  title,
  text,
  label = 'Share',
  size = 'sm',
  variant = 'secondary',
}: {
  path: string;
  title: string;
  text?: string;
  label?: string;
  size?: PillButtonSize;
  variant?: PillButtonVariant;
}) {
  return (
    <PillButton size={size} variant={variant} trailingIcon={null} leadingIcon={<Share2 />} onClick={() => void shareLink(path, title, text)}>
      {label}
    </PillButton>
  );
}
