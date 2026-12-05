import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Festive campaigns' };

export default function RouteLayout({ children }: { children: ReactNode }) {
  return children;
}
