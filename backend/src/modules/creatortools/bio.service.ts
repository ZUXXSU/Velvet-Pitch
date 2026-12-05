import { Injectable } from '@nestjs/common';
import type { BioLink } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { EntitlementsService } from '../money/commerce/entitlements.service.js';
import { BIO_THEMES, FREE_THEME } from './creatortools.schemas.js';
import { FlairService } from './flair.service.js';
import { ToolSettingsService } from './settings.service.js';

const MAX_LINKS = 30;
const dayOf = (d: Date): Date => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const view = (l: BioLink) => ({ id: l.id, title: l.title, url: l.url, position: l.position, active: l.active, clicks: l.clicks });

@Injectable()
export class BioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly settings: ToolSettingsService,
    private readonly flair: FlairService,
  ) {}

  private async themesAllowed(user: AuthUser): Promise<boolean> {
    const { entitlements } = await this.entitlements.forUser(user);
    return Boolean(entitlements.profileThemes);
  }

  private links(creatorId: string) {
    return this.prisma.bioLink.findMany({ where: { creatorId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
  }

  async get(user: AuthUser, creatorId: string) {
    const [s, links, allowed] = await Promise.all([this.settings.get(creatorId), this.links(creatorId), this.themesAllowed(user)]);
    return { theme: allowed ? s.bioTheme : FREE_THEME, themesAllowed: allowed, themes: [...BIO_THEMES], links: links.map(view) };
  }

  async create(creatorId: string, b: { title: string; url: string }) {
    const count = await this.prisma.bioLink.count({ where: { creatorId } });
    if (count >= MAX_LINKS) throw AppError.badRequest('BIO_LINKS_LIMIT', `You can add up to ${MAX_LINKS} links`);
    return view(await this.prisma.bioLink.create({ data: { creatorId, title: b.title, url: b.url, position: count } }));
  }

  async update(creatorId: string, id: string, b: { title?: string; url?: string; active?: boolean }) {
    const cur = await this.prisma.bioLink.findFirst({ where: { id, creatorId }, select: { id: true } });
    if (!cur) throw AppError.notFound('Link');
    return view(await this.prisma.bioLink.update({ where: { id }, data: b }));
  }

  async remove(creatorId: string, id: string) {
    const res = await this.prisma.bioLink.deleteMany({ where: { id, creatorId } });
    if (!res.count) throw AppError.notFound('Link');
  }

  async reorder(creatorId: string, ids: string[]) {
    const owned = await this.links(creatorId);
    const known = new Set(owned.map((l) => l.id));
    if (ids.some((id) => !known.has(id))) throw AppError.notFound('Link');
    const order = [...ids, ...owned.map((l) => l.id).filter((id) => !ids.includes(id))];
    await this.prisma.$transaction(order.map((id, position) => this.prisma.bioLink.update({ where: { id }, data: { position } })));
    return { links: (await this.links(creatorId)).map(view) };
  }

  async setTheme(user: AuthUser, creatorId: string, theme: string) {
    if (theme !== FREE_THEME && !(await this.themesAllowed(user))) {
      throw new AppError('ENTITLEMENT_REQUIRED', 'Profile themes are a Creator Plus perk', 402, { entitlement: 'profileThemes' });
    }
    await this.settings.get(creatorId);
    await this.prisma.creatorToolSettings.update({ where: { creatorId }, data: { bioTheme: theme } });
    return { theme };
  }

  async analytics(creatorId: string, days: number) {
    const since = dayOf(new Date(Date.now() - (days - 1) * 86_400_000));
    const links = await this.links(creatorId);
    const rows = await this.prisma.bioLinkDaily.findMany({ where: { linkId: { in: links.map((l) => l.id) }, day: { gte: since } } });
    const byDay = new Map<string, number>();
    for (let i = 0; i < days; i++) byDay.set(new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10), 0);
    const byLink = new Map<string, number>();
    for (const r of rows) {
      const k = r.day.toISOString().slice(0, 10);
      byDay.set(k, (byDay.get(k) ?? 0) + r.clicks);
      byLink.set(r.linkId, (byLink.get(r.linkId) ?? 0) + r.clicks);
    }
    return {
      total: rows.reduce((s, r) => s + r.clicks, 0),
      days: [...byDay.entries()].map(([day, clicks]) => ({ day, clicks })),
      links: links.map((l) => ({ id: l.id, title: l.title, clicks: byLink.get(l.id) ?? 0 })).sort((a, b) => b.clicks - a.clicks),
    };
  }

  async publicBio(rawHandle: string) {
    const h = decodeURIComponent(rawHandle).trim().replace(/^@+/, '').toLowerCase();
    if (!h || h.length > 100) throw AppError.notFound('Creator');
    const c = await this.prisma.creator.findFirst({
      where: {
        status: 'active',
        deletedAt: null,
        terminatedAt: null,
        NOT: { flags: { hasSome: ['hidden', 'private', 'suspended'] } },
        OR: [{ handle: { equals: h, mode: 'insensitive' } }, { handle: { equals: `@${h}`, mode: 'insensitive' } }],
      },
      select: { id: true, userId: true },
    });
    if (!c) throw AppError.notFound('Creator');
    const [s, links, flair, ent] = await Promise.all([
      this.prisma.creatorToolSettings.findUnique({ where: { creatorId: c.id }, select: { bioTheme: true } }),
      this.prisma.bioLink.findMany({ where: { creatorId: c.id, active: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: { id: true, title: true, url: true } }),
      this.flair.forCreator(c.id),
      this.entitlements.forSubject({ subjectType: 'user', subjectId: c.userId, audience: 'creator' }),
    ]);
    const theme = s?.bioTheme && ent.entitlements.profileThemes ? s.bioTheme : FREE_THEME;
    return { theme, links, flair };
  }

  async click(id: string) {
    const link = await this.prisma.bioLink.findFirst({ where: { id, active: true }, select: { id: true } });
    if (!link) throw AppError.notFound('Link');
    const day = dayOf(new Date());
    await this.prisma.$transaction([
      this.prisma.bioLink.update({ where: { id }, data: { clicks: { increment: 1 } } }),
      this.prisma.bioLinkDaily.upsert({ where: { linkId_day: { linkId: id, day } }, create: { linkId: id, day, clicks: 1 }, update: { clicks: { increment: 1 } } }),
    ]);
  }
}
