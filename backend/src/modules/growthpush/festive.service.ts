import { Injectable } from '@nestjs/common';
import type { FestiveCampaign } from '../../generated/prisma/client.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

export interface FestiveInput {
  key: string;
  name: string;
  theme: 'diwali' | 'holi' | 'eoss' | 'custom';
  audience: 'creator' | 'brand' | 'all';
  startsAt: string;
  endsAt: string;
  banner: { title: string; body: string; imageUrl?: string | null; ctaLabel?: string | null; ctaLink?: string | null };
  accent: string;
  accentSecondary: string;
  emoji?: string | null;
  offerKey?: string | null;
  priority?: number;
  active?: boolean;
}

@Injectable()
export class FestiveService {
  constructor(private readonly prisma: PrismaService) {}

  toDto(r: FestiveCampaign) {
    return {
      id: r.id,
      key: r.key,
      name: r.name,
      theme: r.theme,
      audience: r.audience,
      startsAt: r.startsAt.toISOString(),
      endsAt: r.endsAt.toISOString(),
      banner: { title: r.bannerTitle, body: r.bannerBody, imageUrl: r.bannerImageUrl, ctaLabel: r.ctaLabel, ctaLink: r.ctaLink },
      accent: r.accent,
      accentSecondary: r.accentSecondary,
      emoji: r.emoji,
      offerKey: r.offerKey,
      priority: r.priority,
      active: r.active,
    };
  }

  async active(user?: AuthUser) {
    const now = new Date();
    const audience = user?.kind === 'brand_member' ? 'brand' : user?.kind === 'creator' ? 'creator' : null;
    const row = await this.prisma.festiveCampaign.findFirst({
      where: { active: true, startsAt: { lte: now }, endsAt: { gt: now }, audience: { in: audience ? ['all', audience] : ['all', 'creator', 'brand'] } },
      orderBy: [{ priority: 'desc' }, { startsAt: 'desc' }],
    });
    if (!row) return { campaign: null };
    const o = row.offerKey ? await this.prisma.offer.findUnique({ where: { key: row.offerKey } }) : null;
    const offer = o && o.active && (!o.endsAt || o.endsAt > now) ? { id: o.id, key: o.key, kind: o.kind, title: o.title, body: o.body, couponCode: o.couponCode, packKey: o.packKey, planKey: o.planKey, endsAt: o.endsAt?.toISOString() ?? null } : null;
    return { campaign: { ...this.toDto(row), offer, endsInSeconds: Math.max(0, Math.floor((row.endsAt.getTime() - now.getTime()) / 1000)) } };
  }

  async list() {
    const rows = await this.prisma.festiveCampaign.findMany({ orderBy: [{ startsAt: 'desc' }] });
    return { data: rows.map((r) => this.toDto(r)) };
  }

  private async data(b: Partial<FestiveInput>, current?: FestiveCampaign) {
    const startsAt = b.startsAt ? new Date(b.startsAt) : current?.startsAt;
    const endsAt = b.endsAt ? new Date(b.endsAt) : current?.endsAt;
    if (!startsAt || !endsAt || endsAt <= startsAt) throw AppError.badRequest('VALIDATION_FAILED', 'endsAt must be after startsAt');
    if (b.offerKey && !(await this.prisma.offer.count({ where: { key: b.offerKey } }))) throw AppError.badRequest('VALIDATION_FAILED', 'Unknown offer');
    return {
      ...(b.key !== undefined ? { key: b.key } : {}),
      ...(b.name !== undefined ? { name: b.name } : {}),
      ...(b.theme !== undefined ? { theme: b.theme } : {}),
      ...(b.audience !== undefined ? { audience: b.audience } : {}),
      startsAt,
      endsAt,
      ...(b.banner
        ? { bannerTitle: b.banner.title, bannerBody: b.banner.body, bannerImageUrl: b.banner.imageUrl ?? null, ctaLabel: b.banner.ctaLabel ?? null, ctaLink: b.banner.ctaLink ?? null }
        : {}),
      ...(b.accent !== undefined ? { accent: b.accent } : {}),
      ...(b.accentSecondary !== undefined ? { accentSecondary: b.accentSecondary } : {}),
      ...(b.emoji !== undefined ? { emoji: b.emoji } : {}),
      ...(b.offerKey !== undefined ? { offerKey: b.offerKey } : {}),
      ...(b.priority !== undefined ? { priority: b.priority } : {}),
      ...(b.active !== undefined ? { active: b.active } : {}),
    };
  }

  async create(b: FestiveInput) {
    if (await this.prisma.festiveCampaign.count({ where: { key: b.key } })) throw AppError.conflict('KEY_TAKEN', 'A campaign with this key exists');
    const d = await this.data(b);
    const row = await this.prisma.festiveCampaign.create({
      data: { ...d, key: b.key, name: b.name, bannerTitle: b.banner.title, bannerBody: b.banner.body, accent: b.accent, accentSecondary: b.accentSecondary },
    });
    return this.toDto(row);
  }

  async update(id: string, b: Partial<FestiveInput>) {
    const cur = await this.prisma.festiveCampaign.findUnique({ where: { id } });
    if (!cur) throw AppError.notFound('Festive campaign');
    const row = await this.prisma.festiveCampaign.update({ where: { id }, data: await this.data(b, cur) });
    return this.toDto(row);
  }

  async remove(id: string) {
    const res = await this.prisma.festiveCampaign.deleteMany({ where: { id } });
    if (!res.count) throw AppError.notFound('Festive campaign');
    return { removed: true };
  }
}
