import { createHash } from 'node:crypto';
import type { PrismaClient } from '../../src/generated/prisma/client.js';

function sid(tag: string): string {
  const h = createHash('sha256').update(`velvet-network:${tag}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-7${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const CAPTIONS = ['Behind the scenes today', 'New drop is live', 'Shoot day with the team', 'Morning routine edit', 'Collab coming soon', 'Swipe for the reveal'];

export async function seedNetwork(db: PrismaClient): Promise<Record<string, number>> {
  const creators = await db.creator.findMany({
    where: { status: 'active', deletedAt: null },
    orderBy: [{ followers: 'desc' }, { id: 'asc' }],
    take: 24,
    select: { id: true, userId: true, avatarUrl: true, coverUrl: true },
  });
  const pages = await db.brandPage.findMany({
    where: { status: 'active', deletedAt: null },
    orderBy: [{ followersCount: 'desc' }, { id: 'asc' }],
    take: 8,
    select: { id: true, logoUrl: true, coverUrl: true, accounts: { take: 1, select: { brand: { select: { members: { take: 1, where: { removedAt: null }, select: { userId: true } } } } } } },
  });
  const counts = { follows: 0, stories: 0, views: 0, highlights: 0 };
  if (creators.length < 2) return counts;

  for (let i = 0; i < creators.length; i++) {
    const me = creators[i]!;
    for (const step of [1, 2, 3, 5]) {
      const target = creators[(i + step) % creators.length]!;
      if (target.id === me.id) continue;
      const r = await db.creatorFollow.createMany({ data: [{ creatorId: target.id, followerUserId: me.userId, followerCreatorId: me.id }], skipDuplicates: true });
      counts.follows += r.count;
    }
  }
  for (const [pi, p] of pages.entries()) {
    const userId = p.accounts[0]?.brand.members[0]?.userId;
    if (!userId) continue;
    for (const c of creators.slice(pi, pi + 4)) {
      const r = await db.creatorFollow.createMany({ data: [{ creatorId: c.id, followerUserId: userId, followerPageId: p.id }], skipDuplicates: true });
      counts.follows += r.count;
    }
  }

  const now = Date.now();
  const live = await db.campaign.findFirst({ where: { status: 'live', deletedAt: null }, select: { id: true } });
  const storyRows: Array<{ id: string; creatorId: string | null; pageId: string | null; authorUserId: string; mediaUrl: string; ageH: number; linkType: string | null; linkId: string | null }> = [];
  creators.slice(0, 6).forEach((c, i) => {
    const url = c.coverUrl ?? c.avatarUrl;
    if (!url) return;
    storyRows.push({ id: sid(`c-live-${c.id}`), creatorId: c.id, pageId: null, authorUserId: c.userId, mediaUrl: url, ageH: 1 + i * 2, linkType: null, linkId: null });
    storyRows.push({ id: sid(`c-old-${c.id}`), creatorId: c.id, pageId: null, authorUserId: c.userId, mediaUrl: url, ageH: 72 + i, linkType: null, linkId: null });
  });
  pages.slice(0, 3).forEach((p, i) => {
    const url = p.coverUrl ?? p.logoUrl;
    const userId = p.accounts[0]?.brand.members[0]?.userId;
    if (!url || !userId) return;
    storyRows.push({ id: sid(`p-live-${p.id}`), creatorId: null, pageId: p.id, authorUserId: userId, mediaUrl: url, ageH: 2 + i * 3, linkType: live ? 'campaign' : null, linkId: live?.id ?? null });
    storyRows.push({ id: sid(`p-old-${p.id}`), creatorId: null, pageId: p.id, authorUserId: userId, mediaUrl: url, ageH: 96 + i, linkType: null, linkId: null });
  });
  for (const [i, s] of storyRows.entries()) {
    const createdAt = new Date(now - s.ageH * 3600 * 1000);
    const expiresAt = new Date(createdAt.getTime() + 24 * 3600 * 1000);
    const expiredAt = expiresAt.getTime() <= now ? expiresAt : null;
    const data = {
      creatorId: s.creatorId,
      pageId: s.pageId,
      authorUserId: s.authorUserId,
      mediaUrl: s.mediaUrl,
      mediaType: 'image',
      durationMs: 5000,
      caption: CAPTIONS[i % CAPTIONS.length] ?? null,
      linkType: s.linkType,
      linkId: s.linkId,
      createdAt,
      expiresAt,
      expiredAt,
      deletedAt: null,
    };
    await db.story.upsert({ where: { id: s.id }, create: { id: s.id, ...data }, update: data });
    counts.stories++;
    for (const v of creators.slice(6, 6 + (i % 5) + 2)) {
      const r = await db.storyView.createMany({ data: [{ storyId: s.id, viewerUserId: v.userId }], skipDuplicates: true });
      counts.views += r.count;
    }
    const total = await db.storyView.count({ where: { storyId: s.id } });
    await db.story.update({ where: { id: s.id }, data: { viewsCount: total } });
  }

  const owners: Array<{ creatorId: string | null; pageId: string | null; key: string }> = [
    ...creators.slice(0, 3).map((c) => ({ creatorId: c.id, pageId: null, key: c.id })),
    ...pages.slice(0, 2).map((p) => ({ creatorId: null, pageId: p.id, key: p.id })),
  ];
  for (const o of owners) {
    const stories = storyRows.filter((s) => (o.creatorId ? s.creatorId === o.creatorId : s.pageId === o.pageId));
    if (!stories.length) continue;
    const id = sid(`h-${o.key}`);
    const title = o.creatorId ? 'Collabs' : 'Launches';
    await db.storyHighlight.upsert({
      where: { id },
      create: { id, creatorId: o.creatorId, pageId: o.pageId, title, coverUrl: stories[0]!.mediaUrl, position: 0 },
      update: { title, coverUrl: stories[0]!.mediaUrl },
    });
    await db.storyHighlightItem.deleteMany({ where: { highlightId: id } });
    await db.storyHighlightItem.createMany({ data: stories.map((s, i) => ({ highlightId: id, storyId: s.id, position: i })) });
    counts.highlights++;
  }
  return counts;
}
