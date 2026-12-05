import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { StorageService } from '../../infra/cloud/storage/storage.service.js';
import { AppError } from '../../common/errors.js';
import { PdfRendererService } from '../money/documents/pdf-renderer.service.js';
import { PORTFOLIO_SELECT, toPortfolioItem } from '../marketplace/mappers.js';
import { FlairService } from './flair.service.js';
import { ToolSettingsService } from './settings.service.js';

const RATE_MULTIPLIERS: { label: string; factor: number }[] = [
  { label: 'Instagram reel', factor: 1 },
  { label: 'Instagram static post', factor: 0.7 },
  { label: 'Story set (3 frames)', factor: 0.35 },
  { label: 'YouTube integration', factor: 1.6 },
  { label: 'UGC video (no posting)', factor: 0.6 },
];

const compact = (n: number): string => {
  if (n >= 10_000_000) return `${(n / 10_000_000).toFixed(1)}Cr`;
  if (n >= 100_000) return `${(n / 100_000).toFixed(1)}L`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
};
const inr = (paise: number): string => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

@Injectable()
export class MediaKitService {
  private readonly log = new Logger(MediaKitService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly renderer: PdfRendererService,
    private readonly flair: FlairService,
    private readonly settings: ToolSettingsService,
  ) {}

  async data(creatorId: string) {
    const c = await this.prisma.creator.findUnique({
      where: { id: creatorId },
      select: {
        id: true,
        name: true,
        handle: true,
        bio: true,
        avatarUrl: true,
        coverUrl: true,
        categoryKey: true,
        city: true,
        tier: true,
        flags: true,
        trustBand: true,
        followers: true,
        engagementRate: true,
        avgViews: true,
        collabs: true,
        ratePaise: true,
        languages: { select: { language: { select: { label: true } } } },
      },
    });
    if (!c) throw AppError.notFound('Creator');
    const [socials, portfolio, collabs, rating, flair] = await Promise.all([
      this.prisma.socialAccount.findMany({ where: { creatorId, status: { not: 'disconnected' } }, orderBy: { followers: 'desc' }, select: { platform: true, followers: true } }),
      this.prisma.portfolioItem.findMany({ where: { creatorId, hiddenAt: null }, orderBy: [{ views: { sort: 'desc', nulls: 'last' } }, { position: 'asc' }], take: 6, select: PORTFOLIO_SELECT }),
      this.prisma.application.findMany({
        where: { creatorId, status: 'completed', campaign: { deletedAt: null } },
        orderBy: { completedAt: 'desc' },
        take: 8,
        select: { completedAt: true, updatedAt: true, campaign: { select: { title: true, brand: { select: { name: true } } } } },
      }),
      this.prisma.review.aggregate({
        where: { direction: 'brand_to_creator', creatorId, revealedAt: { not: null }, removedAt: null, hiddenAt: null },
        _avg: { overall: true },
        _count: true,
      }),
      this.flair.forCreator(creatorId),
    ]);
    const handle = c.handle.replace(/^@+/, '').toLowerCase();
    const base = Number(c.ratePaise ?? 0n) || Math.max(200000, Math.round(c.followers * 0.4) * 100);
    return {
      creator: {
        name: c.name,
        handle,
        avatarUrl: c.avatarUrl ?? null,
        coverUrl: c.coverUrl ?? null,
        bio: c.bio ?? null,
        category: c.categoryKey,
        city: c.city ?? null,
        tier: c.tier,
        verified: c.flags.includes('verified') || c.trustBand === 'excellent',
      },
      stats: {
        followers: c.followers,
        engagementRate: Number(c.engagementRate.toFixed(2)),
        avgViews: c.avgViews,
        collabs: c.collabs,
        rating: rating._avg.overall != null ? Number(rating._avg.overall.toFixed(1)) : null,
        ratingCount: rating._count,
      },
      audience: {
        platforms: socials.map((s) => ({ platform: s.platform, followers: s.followers ?? 0 })),
        languages: c.languages.map((l) => l.language.label),
      },
      rateCard: RATE_MULTIPLIERS.map((r) => ({ label: r.label, pricePaise: Math.round((base * r.factor) / 10000) * 10000 })),
      portfolio: portfolio.map(toPortfolioItem),
      pastCollabs: collabs.map((a) => ({ campaignTitle: a.campaign.title, brandName: a.campaign.brand.name, completedAt: (a.completedAt ?? a.updatedAt).toISOString() })),
      flair,
      contactUrl: `${this.settings.webBase()}/c/?handle=${encodeURIComponent(handle)}`,
    };
  }

  async get(creatorId: string) {
    const s = await this.settings.get(creatorId);
    const data = await this.data(creatorId);
    let pdfUrl: string | null = null;
    if (s.mediaKitKey) {
      pdfUrl = await this.storage
        .presignGet({ bucket: 'private', key: s.mediaKitKey, ttlSec: 900, downloadName: `${data.creator.handle}-media-kit.pdf` })
        .catch(() => null);
    }
    return { token: s.mediaKitToken, shareUrl: `${this.settings.webBase()}/mk/?t=${s.mediaKitToken}`, pdfUrl, generatedAt: s.mediaKitAt?.toISOString() ?? null, data };
  }

  async regenerate(creatorId: string) {
    const s = await this.settings.get(creatorId);
    const d = await this.data(creatorId);
    const maxF = Math.max(1, ...d.audience.platforms.map((p) => p.followers));
    let pdf: Buffer;
    try {
      pdf = await this.renderer.renderPdf('media-kit', {
        creator: {
          ...d.creator,
          category: cap(d.creator.category),
          tier: cap(d.creator.tier),
          avatarUrl: this.renderer.imageUrl(d.creator.avatarUrl),
          initials: d.creator.name
            .split(/\s+/)
            .map((p) => p[0] ?? '')
            .join('')
            .slice(0, 2)
            .toUpperCase(),
        },
        flair: d.flair,
        flairStreak: d.flair.streak >= 3 ? d.flair.streak : '',
        s: {
          followers: compact(d.stats.followers),
          engagementRate: `${d.stats.engagementRate.toFixed(1)}%`,
          avgViews: compact(d.stats.avgViews),
          collabs: d.stats.collabs,
          rating: d.stats.rating != null ? `${d.stats.rating.toFixed(1)}★` : '',
        },
        platforms: d.audience.platforms.map((p) => ({ platform: cap(p.platform), followers: compact(p.followers), pct: Math.max(4, Math.round((p.followers / maxF) * 100)) })),
        languages: d.audience.languages.join(', '),
        rates: d.rateCard.map((r) => ({ label: r.label, price: inr(r.pricePaise) })),
        portfolio: d.portfolio.map((p) => ({
          title: p.title,
          brandName: p.brandName ?? '',
          coverUrl: this.renderer.imageUrl((p as { coverUrl?: string | null }).coverUrl ?? null),
          views: (p as { views?: number | null }).views ? compact((p as { views: number }).views) : '',
        })),
        collabs: d.pastCollabs.map((c) => ({ ...c, date: new Date(c.completedAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) })),
        contactUrl: d.contactUrl.replace(/^https?:\/\//, ''),
        generatedAt: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      });
    } catch (err) {
      this.log.warn(`media kit render failed: ${(err as Error).message}`);
      throw new AppError('PDF_UNAVAILABLE', 'PDF rendering is unavailable right now. Your web media kit is still live.', 503);
    }
    const key = `documents/media-kits/${creatorId}/${randomUUID()}.pdf`;
    await this.storage.putObject('private', key, pdf, 'application/pdf');
    if (s.mediaKitKey) await this.storage.deleteObject('private', s.mediaKitKey).catch(() => undefined);
    await this.prisma.creatorToolSettings.update({ where: { creatorId }, data: { mediaKitKey: key, mediaKitAt: new Date() } });
    return this.get(creatorId);
  }

  async publicByToken(token: string) {
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) throw AppError.notFound('Media kit');
    const s = await this.prisma.creatorToolSettings.findUnique({ where: { mediaKitToken: token }, select: { creatorId: true } });
    if (!s) throw AppError.notFound('Media kit');
    const visible = await this.prisma.creator.count({ where: { id: s.creatorId, status: 'active', deletedAt: null, terminatedAt: null, NOT: { flags: { hasSome: ['hidden', 'private', 'suspended'] } } } });
    if (!visible) throw AppError.notFound('Media kit');
    return this.data(s.creatorId);
  }
}
