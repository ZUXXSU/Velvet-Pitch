import { uid, type DemoCtx } from './demo.lib.js';

const BASE = Date.UTC(2026, 10, 28, 6);
const REACTIONS = ['like', 'heart', 'fire', 'heart_eyes', 'clap', 'laugh'] as const;

const PAGE_TEXTS = [
  'Our festive edit just dropped. Which shade are you picking first?',
  'Behind the scenes from this week\'s shoot. Huge thanks to the crew and every creator who joined us.',
  'Applications are open for our new campaign. Tap the link below to see the brief.',
];
const CREATOR_TEXTS = [
  'Morning routine, but make it calm. Full reel coming this weekend.',
  'Tried three new products this month. Honest review thread in the comments.',
];
const COMMENTS = ['Love this!', 'Where can I get this?', 'So good, saving it.', 'The colours are stunning.', 'Can\'t wait for the full video.'];
const REPLIES = ['Thank you so much!', 'Link is in the bio.', 'Coming soon!'];

function timeId(ns: string, key: string, at: Date): string {
  const hex = uid(ns, key).replace(/-/g, '');
  const ts = at.getTime().toString(16).padStart(12, '0').slice(-12);
  const h = `${ts}7${hex.slice(13, 16)}${((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16)}${hex.slice(17)}`;
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export async function seedSocial(ctx: DemoCtx): Promise<void> {
  const db = ctx.db;
  const pages = await db.brandPage.findMany({
    where: { status: 'active', deletedAt: null },
    orderBy: { followersCount: 'desc' },
    take: 8,
    select: { id: true, slug: true, accounts: { where: { role: 'owner' }, take: 1, select: { brand: { select: { id: true, members: { where: { removedAt: null }, take: 1, select: { userId: true } } } } } } },
  });
  const creators = await db.creator.findMany({ where: { status: 'active', deletedAt: null }, orderBy: { followers: 'desc' }, take: 10, select: { id: true, userId: true, handle: true, name: true } });
  if (!creators.length) return;
  const actors = creators.map((c) => ({ userId: c.userId, creatorId: c.id }));
  type Spec = { id: string; authorType: 'page' | 'creator'; pageId: string | null; creatorId: string | null; authorUserId: string; text: string; campaignId: string | null };
  const specs: Spec[] = [];
  let n = 0;
  for (const p of pages) {
    const ownerUser = p.accounts[0]?.brand.members[0]?.userId;
    if (!ownerUser) continue;
    const campaign = await db.campaign.findFirst({ where: { pageId: p.id, status: 'live', deletedAt: null }, select: { id: true } });
    PAGE_TEXTS.forEach((text, i) => {
      const mention = i === 1 ? ` Shout-out to ${creators[(n + i) % creators.length]!.handle}!` : '';
      const at = new Date(BASE - (n * 7 + i * 29 + 3) * 3600_000);
      specs.push({ id: timeId('social-post', `page:${p.slug}:${i}`, at), authorType: 'page', pageId: p.id, creatorId: null, authorUserId: ownerUser, text: text + mention, campaignId: i === 2 ? campaign?.id ?? null : null });
    });
    n += 1;
  }
  creators.slice(0, 8).forEach((c, ci) => {
    CREATOR_TEXTS.forEach((text, i) => {
      const at = new Date(BASE - (ci * 11 + i * 37 + 5) * 3600_000);
      const mention = i === 0 && pages[ci % Math.max(pages.length, 1)] ? ` Wearing @${pages[ci % pages.length]!.slug} today.` : '';
      specs.push({ id: timeId('social-post', `creator:${c.id}:${i}`, at), authorType: 'creator', pageId: null, creatorId: c.id, authorUserId: c.userId, text: text + mention, campaignId: null });
    });
  });
  for (const [si, s] of specs.entries()) {
    const mentions: { type: string; id: string; key: string; name: string }[] = [];
    for (const m of s.text.matchAll(/@([a-z0-9][a-z0-9._-]{1,59})/gi)) {
      const t = m[1]!.toLowerCase().replace(/[._-]+$/, '');
      const c = creators.find((x) => x.handle.replace(/^@+/, '').toLowerCase() === t);
      if (c) mentions.push({ type: 'creator', id: c.id, key: t, name: c.name });
      else {
        const pg = await db.brandPage.findUnique({ where: { slug: t }, select: { id: true, name: true } });
        if (pg) mentions.push({ type: 'page', id: pg.id, key: t, name: pg.name });
      }
    }
    const tsHex = s.id.replace(/-/g, '').slice(0, 12);
    const createdAt = new Date(parseInt(tsHex, 16));
    await db.socialPost.upsert({
      where: { id: s.id },
      create: { id: s.id, authorType: s.authorType, pageId: s.pageId, creatorId: s.creatorId, authorUserId: s.authorUserId, text: s.text, campaignId: s.campaignId, mentions, createdAt },
      update: { text: s.text, campaignId: s.campaignId, mentions },
    });
    const likers = actors.filter((a) => a.userId !== s.authorUserId).slice(0, 2 + (si % 6));
    for (const [li, a] of likers.entries()) {
      await db.socialPostReaction.upsert({
        where: { postId_userId: { postId: s.id, userId: a.userId } },
        create: { postId: s.id, userId: a.userId, type: REACTIONS[(si + li) % REACTIONS.length]! },
        update: {},
      });
    }
    const commenters = actors.filter((a) => a.userId !== s.authorUserId).slice((si % 3) + 1, (si % 3) + 3);
    for (const [ci, a] of commenters.entries()) {
      const cAt = new Date(createdAt.getTime() + (ci + 1) * 1800_000);
      const cid = timeId('social-comment', `${s.id}:${ci}`, cAt);
      await db.socialComment.upsert({
        where: { id: cid },
        create: { id: cid, postId: s.id, authorUserId: a.userId, authorType: 'creator', creatorId: a.creatorId, text: COMMENTS[(si + ci) % COMMENTS.length]!, createdAt: cAt },
        update: {},
      });
      if (ci === 0) {
        const rAt = new Date(cAt.getTime() + 900_000);
        const rid = timeId('social-reply', `${s.id}:${ci}`, rAt);
        await db.socialComment.upsert({
          where: { id: rid },
          create: {
            id: rid,
            postId: s.id,
            parentId: cid,
            authorUserId: s.authorUserId,
            authorType: s.authorType,
            pageId: s.pageId,
            creatorId: s.creatorId,
            text: REPLIES[si % REPLIES.length]!,
            createdAt: rAt,
          },
          update: {},
        });
      }
    }
    const groups = await db.socialPostReaction.groupBy({ by: ['type'], where: { postId: s.id }, _count: { _all: true } });
    const byType = Object.fromEntries(REACTIONS.map((t) => [t, 0])) as Record<string, number>;
    for (const g of groups) byType[g.type] = g._count._all;
    const total = groups.reduce((acc, g) => acc + g._count._all, 0);
    const comments = await db.socialComment.count({ where: { postId: s.id, deletedAt: null } });
    await db.$executeRaw`UPDATE social_comments c SET replies_count = (SELECT count(*) FROM social_comments r WHERE r.parent_id = c.id AND r.deleted_at IS NULL) WHERE c.post_id = ${s.id}::uuid AND c.parent_id IS NULL`;
    await db.socialPost.update({ where: { id: s.id }, data: { reactionsCount: total, reactionCounts: byType, commentsCount: comments } });
  }
  ctx.log('social', specs.length);
}
