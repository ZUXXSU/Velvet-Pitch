'use client';

import { ActionMenu, Avatar, PageAvatar } from '@velvet/ui';
import { Check, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useActivePage } from '@/lib/active-page';
import { routes } from '@/lib/routes';

export function PageSwitcher() {
  const router = useRouter();
  const { page, pages, setActive } = useActivePage();
  if (!page) return null;
  return (
    <ActionMenu
      label={`Active page: ${page.name}`}
      variant="ghost"
      icon={<PageAvatar page={page} size={44} />}
      items={[
        ...pages.map((p) => ({
          key: p.id,
          label: p.name,
          icon: p.id === page.id ? <Check /> : <PageAvatar page={p} size={20} />,
          onSelect: () => setActive(p.id),
        })),
        { key: 'manage', label: 'Manage pages', icon: <Plus />, onSelect: () => router.push(routes.myPages) },
      ]}
    />
  );
}
