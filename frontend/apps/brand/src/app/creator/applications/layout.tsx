import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'My applications' };

export default function RouteLayout({ children }: { children: ReactNode }) {
  return children;
}
