import type { Metadata, Viewport } from 'next';
import { Figtree, Fraunces } from 'next/font/google';
import localFont from 'next/font/local';
import { images } from '@velvet/ui/images';
import { Providers } from '@/components/providers';
import './globals.css';

const figtree = Figtree({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-figtree',
  display: 'swap',
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
});

const fraunces = Fraunces({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-fraunces',
  display: 'swap',
  style: ['normal', 'italic'],
});

const brandFont = localFont({
  src: '../../public/fonts/GreatVibes-Regular.ttf',
  variable: '--font-brand',
  display: 'swap',
  weight: '400',
});

export const metadata: Metadata = {
  title: { default: 'Velvet Pitch Admin', template: '%s · Velvet Pitch Admin' },
  description: 'Internal console for the Velvet Pitch team.',
  applicationName: 'Velvet Pitch Admin',
  appleWebApp: { title: 'Velvet Pitch Admin', capable: true, statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/admin/icon.svg', type: 'image/svg+xml' },
      { url: '/admin/favicon.ico', sizes: 'any' },
      { url: '/admin/favicon.png', sizes: '32x32', type: 'image/png' },
      { url: '/admin/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/admin/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/admin/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    other: [{ rel: 'mask-icon', url: '/admin/safari-pinned-tab.svg', color: '#D6277F' }],
  },
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#D6277F',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning data-theme="velvet" className={`${figtree.variable} ${fraunces.variable} ${brandFont.variable}`}>
      <body className="bg-velvet antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
