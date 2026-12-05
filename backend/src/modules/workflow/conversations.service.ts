import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { UploadsService } from '../core/uploads/uploads.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { ModerationService } from '../marketplace/moderation/moderation.service.js';
import { MarketplaceNotifier } from '../marketplace/notifier.service.js';
import { ReportsService } from '../marketplace/trust/reports.service.js';
import { BRAND_DECIDER_ROLES } from '../marketplace/marketplace.constants.js';
import { requireBrand } from '../marketplace/access.js';
import {
  ATTACHMENT_URL_TTL_SEC,
  CLOSED_STATUSES,
  CONVERSATION_STATUSES,
  TYPING_TTL_MS,
  applicationScope,
  isUnmasked,
  sideOf,
  type SideActor,
} from './workflow.access.js';
import type { MessagesQuery, SendMessageBody, ThreadReportBody } from './workflow.schemas.js';

const CONVERSATION_INCLUDE = {
  application: {
    select: {
      id: true,
      status: true,
      boardCard: { select: { hiredAt: true } },
      campaign: { select: { id: true, title: true, brandId: true, brand: { select: { id: true, name: true, logoUrl: true } } } },
      creator: { select: { id: true, name: true, handle: true, avatarUrl: true } },
    },
  },
} as const;

type MessageRow = {
  id: string;
  senderSide: string;
  kind: string;
  body: string;
  bodyMasked: boolean;
  attachmentKey: string | null;
  attachmentName: string | null;
  attachmentType: string | null;
  createdAt: Date;
};

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly uploads: UploadsService,
    private readonly moderation: ModerationService,
    private readonly notifier: MarketplaceNotifier,
    private readonly reports: ReportsService,
  ) {}

  async ensureFor(applicationId: string): Promise<string> {
    const app = await this.prisma.application.findUniqueOrThrow({
      where: { id: applicationId },
      select: { id: true, creatorId: true, campaign: { select: { brandId: true } } },
    });
    const row = await this.prisma.conversation.upsert({
      where: { applicationId },
      create: { applicationId, brandId: app.campaign.brandId, creatorId: app.creatorId },
      update: {},
      select: { id: true },
    });
    return row.id;
  }

  private async ensureAll(actor: SideActor): Promise<void> {
    const missing = await this.prisma.application.findMany({
      where: { ...applicationScope(actor), status: { in: [...CONVERSATION_STATUSES] }, conversation: null },
      select: { id: true, creatorId: true, campaign: { select: { brandId: true } } },
      take: 200,
    });
    if (!missing.length) return;
    await this.prisma.conversation.createMany({
      data: missing.map((a) => ({ applicationId: a.id, brandId: a.campaign.brandId, creatorId: a.creatorId })),
      skipDuplicates: true,
    });
  }

  private scope(actor: SideActor) {
    return actor.side === 'creator' ? { creatorId: actor.creatorId! } : { brandId: actor.brandId! };
  }

  private async load(actor: SideActor, id: string) {
    const row = await this.prisma.conversation.findFirst({ where: { id, ...this.scope(actor) }, include: CONVERSATION_INCLUDE });
    if (!row) throw AppError.notFound('Conversation');
    return row;
  }

  private async unreadFor(actor: SideActor, conversationId: string, lastReadAt: Date | null): Promise<number> {
    return this.prisma.message.count({
      where: { conversationId, senderSide: { not: actor.side }, ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}) },
    });
  }

  private summary(actor: SideActor, row: Awaited<ReturnType<ConversationsService['load']>>, unread: number) {
    const app = row.application;
    const counterpart =
      actor.side === 'creator'
        ? { name: app.campaign.brand.name, avatarUrl: app.campaign.brand.logoUrl ?? null }
        : { name: app.creator.name, avatarUrl: app.creator.avatarUrl ?? null };
    return {
      id: row.id,
      applicationId: app.id,
      applicationStatus: app.status,
      campaignId: app.campaign.id,
      campaignTitle: app.campaign.title,
      counterpartName: counterpart.name,
      counterpartHandle: actor.side === 'brand' ? app.creator.handle : null,
      counterpartAvatarUrl: counterpart.avatarUrl,
      lastMessage: row.lastMessagePreview ?? null,
      lastMessageAt: row.lastMessageAt?.toISOString() ?? null,
      unread,
      blocked: row.blockedBy !== null,
      blockedByMe: row.blockedBy === actor.side,
      masked: !isUnmasked(app.status, app.boardCard?.hiredAt),
    };
  }

  async list(user: AuthUser) {
    const actor = sideOf(user);
    await this.ensureAll(actor);
    const rows = await this.prisma.conversation.findMany({
      where: this.scope(actor),
      include: CONVERSATION_INCLUDE,
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: 200,
    });
    const data = await Promise.all(
      rows.map(async (r) => this.summary(actor, r, await this.unreadFor(actor, r.id, actor.side === 'brand' ? r.brandLastReadAt : r.creatorLastReadAt))),
    );
    return { data };
  }

  async unreadCount(user: AuthUser) {
    const actor = sideOf(user);
    const rows = await this.prisma.conversation.findMany({
      where: { ...this.scope(actor), lastMessageAt: { not: null } },
      select: { id: true, brandLastReadAt: true, creatorLastReadAt: true },
      take: 500,
    });
    const counts = await Promise.all(rows.map((r) => this.unreadFor(actor, r.id, actor.side === 'brand' ? r.brandLastReadAt : r.creatorLastReadAt)));
    return { count: counts.reduce((a, b) => a + b, 0) };
  }

  async get(user: AuthUser, id: string) {
    const actor = sideOf(user);
    const row = await this.load(actor, id);
    const mine = actor.side === 'brand' ? row.brandLastReadAt : row.creatorLastReadAt;
    const theirRead = actor.side === 'brand' ? row.creatorLastReadAt : row.brandLastReadAt;
    const theirTyping = actor.side === 'brand' ? row.creatorTypingAt : row.brandTypingAt;
    return {
      ...this.summary(actor, row, await this.unreadFor(actor, row.id, mine)),
      counterpartLastReadAt: theirRead?.toISOString() ?? null,
      counterpartTyping: Boolean(theirTyping && Date.now() - theirTyping.getTime() < TYPING_TTL_MS),
      canSend: row.blockedBy === null && !CLOSED_STATUSES.includes(row.application.status),
      canSendBrief: actor.side === 'brand',
    };
  }

  private async toMessage(actor: SideActor, m: MessageRow) {
    const attachmentUrl = m.attachmentKey
      ? await this.storage.presignGet({ bucket: 'private', key: m.attachmentKey, ttlSec: ATTACHMENT_URL_TTL_SEC, downloadName: m.attachmentName ?? undefined })
      : null;
    return {
      id: m.id,
      side: m.senderSide,
      mine: m.senderSide === actor.side,
      kind: m.kind,
      body: m.body,
      masked: m.bodyMasked,
      attachmentUrl,
      attachmentName: m.attachmentName,
      attachmentType: m.attachmentType,
      createdAt: m.createdAt.toISOString(),
    };
  }

  async messages(user: AuthUser, id: string, query: MessagesQuery) {
    const actor = sideOf(user);
    const row = await this.load(actor, id);
    const createdAt = query.after ? { gt: new Date(query.after) } : query.before ? { lt: new Date(query.before) } : undefined;
    const rows = await this.prisma.message.findMany({
      where: { conversationId: row.id, ...(createdAt ? { createdAt } : {}) },
      orderBy: { createdAt: query.after ? 'asc' : 'desc' },
      take: query.limit,
    });
    const ordered = query.after ? rows : rows.reverse();
    const theirRead = actor.side === 'brand' ? row.creatorLastReadAt : row.brandLastReadAt;
    const theirTyping = actor.side === 'brand' ? row.creatorTypingAt : row.brandTypingAt;
    return {
      data: await Promise.all(ordered.map((m) => this.toMessage(actor, m))),
      counterpartLastReadAt: theirRead?.toISOString() ?? null,
      counterpartTyping: Boolean(theirTyping && Date.now() - theirTyping.getTime() < TYPING_TTL_MS),
    };
  }

  private async post(actor: SideActor, row: Awaited<ReturnType<ConversationsService['load']>>, input: { kind: string; body: string; attachment?: { key: string; name: string | null; type: string } }) {
    if (row.blockedBy !== null) throw new AppError('CONVERSATION_BLOCKED', 'This conversation is blocked', 409);
    if (CLOSED_STATUSES.includes(row.application.status)) throw new AppError('CONVERSATION_CLOSED', 'This collaboration is closed', 409);
    const messageId = randomUUID();
    const masked = !isUnmasked(row.application.status, row.application.boardCard?.hiredAt);
    const scanned = input.body && masked
      ? await this.moderation.scan('message', messageId, 'body', input.body, { userId: actor.userId })
      : { text: input.body, masked: false };
    const now = new Date();
    const preview = scanned.text ? scanned.text.slice(0, 140) : input.attachment ? (input.attachment.type.startsWith('image/') ? 'Photo' : 'Attachment') : '';
    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          id: messageId,
          conversationId: row.id,
          senderId: actor.userId,
          senderSide: actor.side,
          kind: input.kind,
          body: scanned.text,
          bodyMasked: scanned.masked,
          attachmentKey: input.attachment?.key ?? null,
          attachmentName: input.attachment?.name ?? null,
          attachmentType: input.attachment?.type ?? null,
          createdAt: now,
        },
      });
      await tx.conversation.update({
        where: { id: row.id },
        data: {
          lastMessageAt: now,
          lastMessagePreview: preview,
          ...(actor.side === 'brand' ? { brandLastReadAt: now, brandTypingAt: null } : { creatorLastReadAt: now, creatorTypingAt: null }),
        },
      });
      return created;
    });
    const notice = { type: 'system' as const, title: 'New message', body: `${row.application.campaign.title}: ${preview}`.slice(0, 160) };
    if (actor.side === 'brand') {
      await this.notifier.toCreator(row.creatorId, { ...notice, deepLink: `/messages/${row.id}` });
    } else {
      await this.notifier.toBrand(row.brandId, { ...notice, deepLink: `/messages/thread/?id=${row.id}` });
    }
    return this.toMessage(actor, message);
  }

  async send(user: AuthUser, id: string, body: SendMessageBody) {
    const actor = sideOf(user);
    const row = await this.load(actor, id);
    let attachment: { key: string; name: string | null; type: string } | undefined;
    if (body.attachmentKey) {
      const consumed = await this.uploads.consume(user.userId, body.attachmentKey, 'message_attachment', { type: 'message', id: row.id });
      attachment = { key: consumed.key, name: body.attachmentName ?? null, type: consumed.contentType };
    }
    const kind = attachment ? (attachment.type.startsWith('image/') ? 'image' : 'file') : 'text';
    return this.post(actor, row, { kind, body: body.body ?? '', attachment });
  }

  async sendBrief(user: AuthUser, id: string) {
    requireBrand(user, BRAND_DECIDER_ROLES);
    const actor = sideOf(user);
    const row = await this.load(actor, id);
    const campaign = await this.prisma.campaign.findUniqueOrThrow({
      where: { id: row.application.campaign.id },
      select: { title: true, guidelines: true, deadline: true, deliverables: { orderBy: { position: 'asc' }, select: { label: true, quantity: true } } },
    });
    const lines = [
      `Brief: ${campaign.title}`,
      `Due ${campaign.deadline.toISOString().slice(0, 10)}`,
      ...campaign.deliverables.map((d) => `• ${d.quantity ? `${d.quantity} × ` : ''}${d.label}`),
      campaign.guidelines ? `\n${campaign.guidelines}` : '',
    ].filter(Boolean);
    return this.post(actor, row, { kind: 'brief', body: lines.join('\n').slice(0, 4000) });
  }

  async markRead(user: AuthUser, id: string) {
    const actor = sideOf(user);
    const row = await this.load(actor, id);
    const now = new Date();
    await this.prisma.conversation.update({ where: { id: row.id }, data: actor.side === 'brand' ? { brandLastReadAt: now } : { creatorLastReadAt: now } });
    return { ok: true, readAt: now.toISOString() };
  }

  async typing(user: AuthUser, id: string) {
    const actor = sideOf(user);
    const row = await this.load(actor, id);
    const now = new Date();
    await this.prisma.conversation.update({ where: { id: row.id }, data: actor.side === 'brand' ? { brandTypingAt: now } : { creatorTypingAt: now } });
    return { ok: true };
  }

  async block(user: AuthUser, id: string, blocked: boolean) {
    const actor = sideOf(user);
    const row = await this.load(actor, id);
    if (blocked) {
      if (row.blockedBy === null) await this.prisma.conversation.update({ where: { id: row.id }, data: { blockedBy: actor.side } });
    } else if (row.blockedBy === actor.side) {
      await this.prisma.conversation.update({ where: { id: row.id }, data: { blockedBy: null } });
    } else if (row.blockedBy !== null) {
      throw AppError.forbidden('Only the side that blocked can unblock');
    }
    return this.get(user, id);
  }

  async report(user: AuthUser, id: string, body: ThreadReportBody, ip?: string) {
    const actor = sideOf(user);
    const row = await this.load(actor, id);
    const target = actor.side === 'brand' ? { targetType: 'creator' as const, targetId: row.creatorId } : { targetType: 'brand' as const, targetId: row.brandId };
    const details = [`Conversation ${row.id} (${row.application.campaign.title})`, body.details].filter(Boolean).join(' — ');
    return this.reports.create(user, { ...target, reason: body.reason, details, evidenceUrls: [] }, ip);
  }
}
