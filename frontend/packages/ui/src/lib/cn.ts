import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['display', 'h1', 'h2', 'title', 'body', 'label', 'caption'],
      radius: ['card-xl', 'card', 'media', 'input', 'pill'],
      shadow: ['soft'],
      spacing: ['icon-btn', 'cta', 'cta-chip', 'nav', 'nav-item'],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
