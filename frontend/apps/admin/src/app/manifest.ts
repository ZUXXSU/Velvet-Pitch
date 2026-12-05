import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Velvet Pitch Admin',
    short_name: 'Velvet Admin',
    description: 'Internal console for the Velvet Pitch team.',
    start_url: '/admin/',
    scope: '/admin/',
    display: 'standalone',
    background_color: '#FFDDEB',
    theme_color: '#D6277F',
    icons: [
      { src: '/admin/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/admin/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/admin/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
