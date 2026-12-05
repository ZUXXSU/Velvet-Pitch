import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ConfigService } from '../../config/config.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { MarketplaceNotifier } from '../marketplace/notifier.service.js';
import { PagesService } from '../marketplace/pages/pages.service.js';
import { creatorSearchWhere, normalizeCreatorFilters, searchCreators } from './creator-search.js';
import type { SavedSearchCreate, SavedSearchUpdate } from './discovery.schemas.js';

export const SAVED_SEARCH_QUEUE = 'notify' as const;
export const SAVED_SEARCH_JOB = 'saved-search-alerts';
const MAX_SAVED = 20;

type Row = Prisma.SavedSearchGetPayload<object>;

export function campaignFilterWhere(raw: Record<string, unknown>): Prisma.CampaignWhereInput {
  const s = (k: string) => (typeof raw[k] === 'string' && (raw[k] as string).trim() ? (raw[k] as string).trim() : undefined);
  const and: Prisma.CampaignWhereInput[] = [];
  const q = s('q');
  if (q) and.push({ OR: [{ title: { contains: q, mode: 'insensitive' } }, { brand: { name: { contains: q, mode: 'insensitive' } } }] });
  const category = s('category');
  if (category) and.push({ OR: [{ criteria: { categoryKey: category } }, { criteria: { categoryKey: null }, brand: { categoryKey: category } }] });
  const type = s('type');
  if (type === 'paid' || type === 'barter') and.push({ type });
  const ct = s('contentType');
  if (ct && ['reel', 'post', 'video', 'story', 'mixed'].includes(ct)) and.push({ contentType: ct as 'reel' });
  const city = s('city');
  if (city) and.push({ OR: [{ criteria: { anyLocation: true } }, { criteriaLocations: { none: {} } }, { criteriaLocations: { some: { cityName: { equals: city, mode: 'insensitive' } } } }] });
  const minBudget = Number(raw.minBudget);
  if (Number.isFinite(minBudget) && minBudget > 0) and.push({ budgetPaise: { gte: BigInt(Math.round(minBudget)) } });
  return { AND: and };
}

@Injectable()
export class SavedSearchesService {
  private readonly logger = new Logger(SavedSearchesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly pages: PagesService,
    private readonly notifier: MarketplaceNotifier,
  ) {}

  private dto(r: Row) {
    return { id: r.id, kind: r.kind as 'campaigns' | 'creators', name: r.name, filters: r.filters as Record<string, unknown>, alerts: r.alerts, newCount: r.newCount, lastNotifiedAt: r.lastNotifiedAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString() };
  }

  private allowedKind(user: AuthUser): 'campaigns' | 'creators' {
    if (user.kind === 'creator') return 'campaigns';
    if (user.kind === 'brand_member') return 'creators';
    throw AppError.forbidden('Saved searches are for creators and brands');
  }

  private async own(user: AuthUser, id: string): Promise<Row> {
    const row = await this.prisma.savedSearch.findFirst({ where: { id, userId: user.userId } });
    if (!row) throw AppError.notFound('Saved search');
    return row;
  }

  async list(user: AuthUser) {
    this.allowedKind(user);
    const rows = await this.prisma.savedSearch.findMany({ where: { userId: user.userId }, orderBy: { createdAt: 'desc' } });
    return { data: rows.map((r) => this.dto(r)) };
  }

  async create(user: AuthUser, body: SavedSearchCreate) {
    const kind = this.allowedKind(user);
    if (body.kind !== kind) throw AppError.badRequest('KIND_NOT_ALLOWED', `You can only save ${kind} searches`);
    const count = await this.prisma.savedSearch.count({ where: { userId: user.userId } });
    if (count >= MAX_SAVED) throw AppError.conflict('LIMIT_REACHED', `You can keep up to ${MAX_SAVED} saved searches`);
    const row = await this.prisma.savedSearch.create({ data: { userId: user.userId, kind, name: body.name, filters: body.filters as Prisma.InputJsonValue, alerts: body.alerts } });
    return this.dto(row);
  }

  async update(user: AuthUser, id: string, body: SavedSearchUpdate) {
    await this.own(user, id);
    const row = await this.prisma.savedSearch.update({ where: { id }, data: { ...(body.name !== undefined ? { name: body.name } : {}), ...(body.alerts !== undefined ? { alerts: body.alerts } : {}) } });
    return this.dto(row);
  }

  async remove(user: AuthUser, id: string) {
    await this.own(user, id);
    await this.prisma.savedSearch.delete({ where: { id } });
    return { deleted: true as const };
  }

  async results(user: AuthUser, id: string) {
    const row = await this.own(user, id);
    const filters = row.filters as Record<string, unknown>;
    const data =
      row.kind === 'campaigns'
        ? (await this.pages.campaignsWhere(user, campaignFilterWhere(filters), { limit: 30 })).data
        : await searchCreators(this.prisma, normalizeCreatorFilters(filters), this.config.get('HIDE_TEST_DATA'), 30);
    if (row.newCount) await this.prisma.savedSearch.update({ where: { id }, data: { newCount: 0 } });
    return { kind: row.kind, data };
  }

  private async newTargets(row: Row): Promise<string[]> {
    const filters = row.filters as Record<string, unknown>;
    const since = row.lastCheckedAt;
    if (row.kind === 'campaigns') {
      const items = (await this.pages.campaignsWhere(undefined, { AND: [campaignFilterWhere(filters), { publishedAt: { gt: since } }] }, { limit: 50 })).data;
      return items.map((i) => i.id);
    }
    const where = await creatorSearchWhere(this.prisma, normalizeCreatorFilters(filters), this.config.get('HIDE_TEST_DATA'));
    const rows = await this.prisma.creator.findMany({ where: { AND: [where, { createdAt: { gt: since } }] }, select: { id: true }, take: 50 });
    return rows.map((r) => r.id);
  }

  async runAlerts(): Promise<{ checked: number; notified: number }> {
    const rows = await this.prisma.savedSearch.findMany({ where: { alerts: true }, orderBy: { lastCheckedAt: 'asc' }, take: 500 });
    let notified = 0;
    for (const row of rows) {
      const startedAt = new Date();
      try {
        const ids = await this.newTargets(row);
        const seen = ids.length ? await this.prisma.savedSearchHit.findMany({ where: { savedSearchId: row.id, targetId: { in: ids } }, select: { targetId: true } }) : [];
        const fresh = ids.filter((i) => !seen.some((s) => s.targetId === i));
        if (fresh.length) {
          await this.prisma.savedSearchHit.createMany({ data: fresh.map((targetId) => ({ savedSearchId: row.id, targetId })), skipDuplicates: true });
          const noun = row.kind === 'campaigns' ? (fresh.length === 1 ? 'campaign' : 'campaigns') : fresh.length === 1 ? 'creator' : 'creators';
          await this.notifier.toUser(row.userId, {
            type: row.kind === 'campaigns' ? 'new_campaign' : 'system',
            title: `${fresh.length} new ${noun} for “${row.name}”`,
            body: row.kind === 'campaigns' ? 'Fresh campaigns match your saved search.' : 'New creators match your saved search.',
            deepLink: `/saved-searches?id=${row.id}`,
            data: { savedSearchId: row.id },
            channels: ['push'],
          });
          notified++;
        }
        await this.prisma.savedSearch.update({ where: { id: row.id }, data: { lastCheckedAt: startedAt, ...(fresh.length ? { newCount: { increment: fresh.length }, lastNotifiedAt: startedAt } : {}) } });
      } catch (error) {
        this.logger.warn(`saved search ${row.id} failed: ${String(error)}`);
      }
    }
    return { checked: rows.length, notified };
  }
}
