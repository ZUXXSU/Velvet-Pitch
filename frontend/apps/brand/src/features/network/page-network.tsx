'use client';

import type { BrandPage } from '@velvet/api-client';
import { useAuth } from '@velvet/web-auth';
import { GlassCard, PillButton } from '@velvet/ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { AuthorStoryRing, HighlightsRow } from './highlights-row';
import { StoryComposer } from './story-composer';

export function PageNetworkExtras({ page }: { page: Pick<BrandPage, 'id' | 'slug' | 'name' | 'logoUrl' | 'verified' | 'brands'> }) {
  const { user } = useAuth();
  const [compose, setCompose] = useState(false);
  const canEdit = user?.kind === 'brand_member' && !!user.brandId && page.brands.some((b) => b.id === user.brandId) && user.permissions.includes('brand.update');
  return (
    <GlassCard radius="xl" padding="md" className="fade-up min-w-0 space-y-3">
      <div className="flex min-w-0 items-center gap-3">
        <AuthorStoryRing kind="page" keyId={page.slug} author={{ kind: 'page', id: page.id, slug: page.slug, name: page.name, avatarUrl: page.logoUrl ?? null, verified: page.verified }} />
        <span className="min-w-0 flex-1 truncate text-label font-semibold text-on-surface">Stories & highlights</span>
        {canEdit ? (
          <PillButton size="sm" variant="secondary" onClick={() => setCompose(true)}>
            <Plus className="size-4" /> Story
          </PillButton>
        ) : null}
      </div>
      <HighlightsRow kind="page" keyId={page.slug} canEdit={canEdit} pageId={canEdit ? page.id : undefined} />
      {canEdit ? <StoryComposer open={compose} onOpenChange={setCompose} pageId={page.id} /> : null}
    </GlassCard>
  );
}
