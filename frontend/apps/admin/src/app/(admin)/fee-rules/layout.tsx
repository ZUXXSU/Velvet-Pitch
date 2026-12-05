import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Fee rules' };

export default function RouteLayout({ children }: { children: ReactNode }) {
  return children;
}
