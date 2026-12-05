import { uid, type DemoCtx } from './demo.lib.js';

const MIN = 60_000;

const SCRIPT: Array<{ side: 'brand' | 'creator'; body: string; kind?: string }> = [
  { side: 'brand', body: 'Hi! Loved your profile — excited to have you on this campaign.' },
  { side: 'creator', body: 'Thank you so much! Happy to be here. Any must-have shots?' },
  { side: 'brand', kind: 'brief', body: 'Brief: hero product in natural light, a close-up of the texture, and a 3-second hook in the first frame.' },
  { side: 'creator', body: 'Perfect, I will share a first draft by Friday.' },
];

export async function seedWorkflow(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const apps = await db.application.findMany({
    where: { status: { in: ['shortlisted', 'content_submitted', 'live', 'completed'] }, campaign: { deletedAt: null } },
    orderBy: { appliedAt: 'asc' },
    take: 8,
    select: {
      id: true,
      status: true,
      creatorId: true,
      creator: { select: { userId: true } },
      campaign: { select: { brandId: true, deliverables: { orderBy: { position: 'asc' }, take: 1, select: { id: true } } } },
    },
  });
  const base = process.env.PUBLIC_WEB_URL?.replace(/\/$/, '') ?? 'http://localhost:8090';
  let convs = 0;
  let msgs = 0;
  let drafts = 0;
  for (const [i, app] of apps.entries()) {
    const member = await db.brandMember.findFirst({ where: { brandId: app.campaign.brandId, removedAt: null }, orderBy: { role: 'asc' }, select: { userId: true } });
    if (!member) continue;
    const convId = uid('conversation', app.id);
    const start = new Date(ctx.anchor.getTime() - (i + 2) * 86_400_000);
    const last = new Date(start.getTime() + SCRIPT.length * 7 * MIN);
    await db.conversation.upsert({
      where: { applicationId: app.id },
      create: {
        id: convId,
        applicationId: app.id,
        brandId: app.campaign.brandId,
        creatorId: app.creatorId,
        lastMessageAt: last,
        lastMessagePreview: SCRIPT[SCRIPT.length - 1]!.body,
        brandLastReadAt: i % 2 === 0 ? null : last,
        creatorLastReadAt: last,
      },
      update: {},
    });
    const conv = await db.conversation.findUniqueOrThrow({ where: { applicationId: app.id }, select: { id: true } });
    convs += 1;
    for (const [j, line] of SCRIPT.entries()) {
      const id = uid('message', `${app.id}:${j}`);
      await db.message.upsert({
        where: { id },
        create: {
          id,
          conversationId: conv.id,
          senderId: line.side === 'brand' ? member.userId : app.creator.userId,
          senderSide: line.side,
          kind: line.kind ?? 'text',
          body: line.body,
          createdAt: new Date(start.getTime() + (j + 1) * 7 * MIN),
        },
        update: {},
      });
      msgs += 1;
    }
    if (app.status === 'shortlisted') {
      await db.boardCard.upsert({ where: { applicationId: app.id }, create: { applicationId: app.id, hiredAt: start }, update: {} });
      const v1 = uid('content_draft', `${app.id}:1`);
      const v2 = uid('content_draft', `${app.id}:2`);
      const deliverableId = app.campaign.deliverables[0]?.id ?? null;
      await db.contentDraft.upsert({
        where: { id: v1 },
        create: {
          id: v1,
          applicationId: app.id,
          deliverableId,
          version: 1,
          caption: 'First cut — morning routine with the hero product ✨',
          mediaKeys: [`${base}/images/onboarding/creator_1.png`],
          mediaTypes: ['image/png'],
          status: 'superseded',
          createdAt: new Date(last.getTime() + 60 * MIN),
        },
        update: {},
      });
      await db.draftComment.upsert({
        where: { id: uid('draft_comment', `${v1}:0`) },
        create: { id: uid('draft_comment', `${v1}:0`), draftId: v1, authorId: member.userId, side: 'brand', body: 'Can we see the label more clearly here?', timestampSec: 3, createdAt: new Date(last.getTime() + 90 * MIN) },
        update: {},
      });
      await db.contentDraft.upsert({
        where: { id: v2 },
        create: {
          id: v2,
          applicationId: app.id,
          deliverableId,
          version: 2,
          caption: 'Updated cut with the label up front. #ad',
          mediaKeys: [`${base}/images/onboarding/creator_2.png`, `${base}/images/onboarding/creator_3.png`],
          mediaTypes: ['image/png', 'image/png'],
          status: 'in_review',
          createdAt: new Date(last.getTime() + 180 * MIN),
        },
        update: {},
      });
      await db.draftComment.upsert({
        where: { id: uid('draft_comment', `${v2}:0`) },
        create: { id: uid('draft_comment', `${v2}:0`), draftId: v2, authorId: app.creator.userId, side: 'creator', body: 'Label is now in the first frame, let me know!', createdAt: new Date(last.getTime() + 181 * MIN) },
        update: {},
      });
      drafts += 2;
    }
  }
  ctx.log('workflow_conversations', convs);
  ctx.log('workflow_messages', msgs);
  ctx.log('workflow_drafts', drafts);
}
