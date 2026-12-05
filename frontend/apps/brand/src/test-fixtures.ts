import type { BrandPageManaged, FeedItem } from '@velvet/api-client';

export function feedItem(over: Partial<FeedItem> = {}): FeedItem {
  return {
    id: 'c1',
    title: 'Glow serum launch',
    type: 'paid',
    contentType: 'reel',
    budgetPaise: 500000,
    deliverables: ['1 reel', '2 stories'],
    slots: 5,
    slotsFilled: 2,
    applicantsCount: 14,
    deadline: '2026-12-20',
    categoryKey: 'beauty',
    publishedAt: new Date(Date.now() - 3600_000).toISOString(),
    creditCost: 1,
    page: { id: 'p1', slug: 'kaya-glow', name: 'Kaya Glow', categoryKey: 'beauty', verified: true, followersCount: 1200 },
    brand: { id: 'b1', name: 'Kaya', verified: true },
    saved: false,
    hasApplied: false,
    ...over,
  };
}

export function managedPage(over: Partial<BrandPageManaged> = {}): BrandPageManaged {
  return {
    id: 'p1',
    slug: 'kaya-glow',
    name: 'Kaya Glow',
    categoryKey: 'beauty',
    verified: true,
    followersCount: 1200,
    bio: 'Skin first.',
    website: 'https://kaya.example',
    socials: { instagram: '@kaya' },
    campaignsCount: 3,
    following: false,
    brands: [{ id: 'b1', name: 'Kaya', verified: true }],
    createdAt: '2026-01-10T00:00:00.000Z',
    myRole: 'owner',
    accounts: [{ brandId: 'b1', name: 'Kaya', role: 'owner', addedAt: '2026-01-10T00:00:00.000Z' }],
    ...over,
  };
}
