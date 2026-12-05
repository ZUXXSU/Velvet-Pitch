import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { PortfolioItem, PortfolioItemCreateBody, PortfolioItemUpdateBody, PortfolioTemplate } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { requireCreator } from '../access.js';
import { MODERATION_ENTITY } from '../marketplace.constants.js';
import { PORTFOLIO_SELECT, toPortfolioItem } from '../mappers.js';
import { MediaService } from '../media.service.js';
import { ModerationService } from '../moderation/moderation.service.js';

const MAX_PORTFOLIO_ITEMS = 60;

@Injectable()
export class PortfolioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly moderation: ModerationService,
    private readonly audit: AuditService,
  ) {}

  async list(creatorId: string): Promise<PortfolioItem[]> {
    const rows = await this.prisma.portfolioItem.findMany({
      where: { creatorId },
      orderBy: [{ position: 'asc' }, { createdAt: 'desc' }],
      select: PORTFOLIO_SELECT,
    });
    return rows.map(toPortfolioItem);
  }

  async listMine(user: AuthUser): Promise<PortfolioItem[]> {
    return this.list(requireCreator(user));
  }

  async templates(): Promise<PortfolioTemplate[]> {
    const rows = await this.prisma.portfolioTemplate.findMany({
      where: { active: true },
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      select: { id: true, key: true, name: true, previewUrl: true, accent: true, layout: true, font: true },
    });
    return rows.map((r) => ({ ...r, previewUrl: r.previewUrl ?? null }));
  }

  async create(user: AuthUser, body: PortfolioItemCreateBody): Promise<PortfolioItem> {
    const creatorId = requireCreator(user);
    const count = await this.prisma.portfolioItem.count({ where: { creatorId } });
    if (count >= MAX_PORTFOLIO_ITEMS) {
      throw AppError.conflict('PORTFOLIO_LIMIT', `A portfolio can hold at most ${MAX_PORTFOLIO_ITEMS} items`);
    }
    const id = randomUUID();
    const title = this.moderation.inspect(body.title);
    const brandName = this.moderation.inspect(body.brandName);
    const cover = body.coverKey ? await this.media.attachPublic(user.userId, body.coverKey, 'portfolio_cover', 'portfolio_item', id) : null;
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.portfolioItem.create({
        data: {
          id,
          creatorId,
          brandName: brandName.text,
          title: title.text,
          type: body.type,
          link: body.link,
          coverKey: cover?.key ?? null,
          coverUrl: cover?.url ?? null,
          views: body.views ?? null,
          likes: body.likes ?? null,
          position: body.position ?? count,
        },
        select: PORTFOLIO_SELECT,
      });
      await this.moderation.record(title, MODERATION_ENTITY.portfolio, id, 'title', user.userId, tx);
      await this.moderation.record(brandName, MODERATION_ENTITY.portfolio, id, 'brandName', user.userId, tx);
      return created;
    });
    await this.audit.record({ actorId: user.userId, action: 'portfolio.create', entityType: 'portfolio_item', entityId: id, after: { title: row.title } });
    return toPortfolioItem(row);
  }

  async update(user: AuthUser, id: string, body: PortfolioItemUpdateBody): Promise<PortfolioItem> {
    const creatorId = requireCreator(user);
    const existing = await this.prisma.portfolioItem.findFirst({ where: { id, creatorId } });
    if (!existing) throw AppError.notFound('Portfolio item');
    const title = body.title !== undefined ? this.moderation.inspect(body.title) : null;
    const brandName = body.brandName !== undefined ? this.moderation.inspect(body.brandName) : null;
    let coverKey: string | null | undefined;
    let coverUrl: string | null | undefined;
    if (body.coverKey === null) {
      coverKey = null;
      coverUrl = null;
    } else if (body.coverKey && body.coverKey !== existing.coverKey) {
      const cover = await this.media.attachPublic(user.userId, body.coverKey, 'portfolio_cover', 'portfolio_item', id);
      coverKey = cover.key;
      coverUrl = cover.url;
    }
    const row = await this.prisma.$transaction(async (tx) => {
      if (coverKey !== undefined && existing.coverKey && existing.coverKey !== coverKey) await this.media.release(existing.coverKey, tx);
      const updated = await tx.portfolioItem.update({
        where: { id },
        data: {
          ...(brandName ? { brandName: brandName.text } : {}),
          ...(title ? { title: title.text } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.link !== undefined ? { link: body.link } : {}),
          ...(body.views !== undefined ? { views: body.views } : {}),
          ...(body.likes !== undefined ? { likes: body.likes } : {}),
          ...(body.position !== undefined ? { position: body.position } : {}),
          ...(coverKey !== undefined ? { coverKey, coverUrl } : {}),
        },
        select: PORTFOLIO_SELECT,
      });
      if (title) await this.moderation.record(title, MODERATION_ENTITY.portfolio, id, 'title', user.userId, tx);
      if (brandName) await this.moderation.record(brandName, MODERATION_ENTITY.portfolio, id, 'brandName', user.userId, tx);
      return updated;
    });
    await this.audit.record({
      actorId: user.userId,
      action: 'portfolio.update',
      entityType: 'portfolio_item',
      entityId: id,
      before: { title: existing.title, link: existing.link },
      after: { title: row.title, link: row.link },
    });
    return toPortfolioItem(row);
  }

  async remove(user: AuthUser, id: string): Promise<{ ok: true }> {
    const creatorId = requireCreator(user);
    const existing = await this.prisma.portfolioItem.findFirst({ where: { id, creatorId } });
    if (!existing) throw AppError.notFound('Portfolio item');
    await this.prisma.$transaction(async (tx) => {
      await tx.portfolioItem.delete({ where: { id } });
      await this.media.release(existing.coverKey, tx);
    });
    await this.audit.record({ actorId: user.userId, action: 'portfolio.delete', entityType: 'portfolio_item', entityId: id, before: { title: existing.title } });
    return { ok: true };
  }
}
