'use client';

import { sessionApi, useMyBrands } from '@velvet/api-client';
import { ActionMenu, Avatar, toast } from '@velvet/ui';
import { useAuth } from '@velvet/web-auth';
import { useQueryClient } from '@tanstack/react-query';
import { Briefcase, Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

export function BrandSwitcher() {
  const router = useRouter();
  const qc = useQueryClient();
  const auth = useAuth();
  const brands = useMyBrands();
  const items = brands.data?.items ?? [];
  if (items.length < 2) return null;
  const active = items.find((b) => b.active) ?? items[0]!;
  const switchTo = async (brandId: string) => {
    if (brandId === active.brandId) return;
    try {
      await sessionApi.switchBrand(brandId);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] === 'brand' });
      await auth.reload();
      router.replace(routes.dashboard);
      toast.success(`Switched to ${items.find((b) => b.brandId === brandId)?.name ?? 'brand'}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <ActionMenu
      label={`Active brand: ${active.name}`}
      variant="ghost"
      icon={<Avatar src={active.logoUrl} name={active.name} size={44} />}
      items={[
        ...items.map((b) => ({
          key: b.brandId,
          label: b.agency ? `${b.name} · ${b.agency.agencyName}` : b.name,
          icon: b.active ? <Check /> : <Avatar src={b.logoUrl} name={b.name} size={20} />,
          onSelect: () => void switchTo(b.brandId),
        })),
        { key: 'portfolio', label: 'All brands', icon: <Briefcase />, onSelect: () => router.push(routes.agency) },
      ]}
    />
  );
}
