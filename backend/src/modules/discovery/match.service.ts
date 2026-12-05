import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { requireBrand, requireCreator } from '../marketplace/access.js';
import { PagesService, type FeedItem } from '../marketplace/pages/pages.service.js';
import { VISIBLE_REVIEW, weightedAverage } from '../marketplace/trust/reviews.service.js';
import { scoreMatch, type Match, type MatchCampaign, type MatchCreator } from './match.score.js';

const CAMPAIGN_SELECT = {
  id: true,
  brandId: true,
  criteria: { select: { categoryKey: true, minFollowers: true, minEngagement: true, anyLocation: true } },
  criteriaTiers: { select: { tier: true } },
  criteriaLocations: { select: { cityName: true } },
} as const;

@Injectable()
export class MatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pages: PagesService,
  ) {}

  async creatorProfiles(creatorIds: string[]): Promise<Map<string, MatchCreator>> {
    if (!creatorIds.length) return new Map();
    const [creators, reviews, apps] = await Promise.all([
      this.prisma.creator.findMany({ where: { id: { in: creatorIds } }, select: { id: true, categoryKey: true, city: true, state: true, followers: true, tier: true, engagementRate: true } }),
      this.prisma.review.findMany({ where: { ...VISIBLE_REVIEW, direction: 'brand_to_creator', creatorId: { in: creatorIds } }, select: { creatorId: true, overall: true, weight: true } }),
      this.prisma.application.groupBy({ by: ['creatorId', 'status'], where: { creatorId: { in: creatorIds }, status: { in: ['shortlisted', 'content_submitted', 'live', 'completed'] } }, _count: { _all: true } }),
    ]);
    const out = new Map<string, MatchCreator>();
    for (const c of creators) {
      const rating = weightedAverage(reviews.filter((r) => r.creatorId === c.id));
      const mine = apps.filter((a) => a.creatorId === c.id);
      const completed = mine.filter((a) => a.status === 'completed').reduce((n, a) => n + a._count._all, 0);
      const active = mine.filter((a) => a.status !== 'completed').reduce((n, a) => n + a._count._all, 0);
      out.set(c.id, { categoryKey: c.categoryKey, city: c.city, state: c.state, followers: c.followers, tier: c.tier, engagementRate: c.engagementRate, ratingAverage: rating.average, completed, approved: active });
    }
    return out;
  }

  private async campaignProfiles(ids: string[]): Promise<Map<string, MatchCampaign>> {
    const rows = await this.prisma.campaign.findMany({ where: { id: { in: ids } }, select: CAMPAIGN_SELECT });
    const cityNames = [...new Set(rows.flatMap((r) => r.criteriaLocations.map((l) => l.cityName)))];
    const cities = cityNames.length ? await this.prisma.city.findMany({ where: { name: { in: cityNames } }, select: { name: true, state: true } }) : [];
    const stateOf = new Map(cities.map((c) => [c.name, c.state]));
    return new Map(
      rows.map((r) => [
        r.id,
        {
          categoryKey: r.criteria?.categoryKey ?? null,
          minFollowers: r.criteria?.minFollowers ?? null,
          minEngagement: r.criteria?.minEngagement ?? null,
          anyLocation: r.criteria?.anyLocation ?? false,
          tiers: r.criteriaTiers.map((t) => t.tier),
          cities: r.criteriaLocations.map((l) => l.cityName),
          cityStates: r.criteriaLocations.map((l) => stateOf.get(l.cityName)).filter((s): s is string => Boolean(s)),
        },
      ]),
    );
  }

  async forCampaigns(user: AuthUser, campaignIds: string[]): Promise<{ data: Record<string, Match> }> {
    const creatorId = requireCreator(user);
    const [creators, campaigns] = await Promise.all([this.creatorProfiles([creatorId]), this.campaignProfiles(campaignIds)]);
    const me = creators.get(creatorId);
    if (!me) throw AppError.notFound('Creator');
    const data: Record<string, Match> = {};
    for (const [id, k] of campaigns) data[id] = scoreMatch(me, k);
    return { data };
  }

  async forCampaign(user: AuthUser, campaignId: string): Promise<Match> {
    const res = await this.forCampaigns(user, [campaignId]);
    const m = res.data[campaignId];
    if (!m) throw AppError.notFound('Campaign');
    return m;
  }

  async feed(user: AuthUser, limit: number): Promise<{ data: (FeedItem & { match: Match })[] }> {
    const items = (await this.pages.campaignsWhere(user, {}, { limit: 50 })).data;
    const scores = await this.forCampaigns(user, items.map((i) => i.id));
    const data = items
      .map((i) => ({ ...i, match: scores.data[i.id]! }))
      .filter((i) => i.match)
      .sort((a, b) => b.match.score - a.match.score || a.id.localeCompare(b.id))
      .slice(0, limit);
    return { data };
  }

  async forApplicants(user: AuthUser, campaignId: string): Promise<{ data: Record<string, Match & { creatorId: string }> }> {
    const { brandId } = requireBrand(user);
    const campaign = await this.prisma.campaign.findFirst({ where: { id: campaignId, brandId, deletedAt: null }, select: { id: true } });
    if (!campaign) throw AppError.notFound('Campaign');
    const apps = await this.prisma.application.findMany({ where: { campaignId }, select: { id: true, creatorId: true }, take: 1000 });
    const [creators, campaigns] = await Promise.all([this.creatorProfiles(apps.map((a) => a.creatorId)), this.campaignProfiles([campaignId])]);
    const k = campaigns.get(campaignId)!;
    const data: Record<string, Match & { creatorId: string }> = {};
    for (const a of apps) {
      const c = creators.get(a.creatorId);
      if (c) data[a.id] = { ...scoreMatch(c, k), creatorId: a.creatorId };
    }
    return { data };
  }

  async creatorMatchesCampaign(creatorId: string, campaignId: string): Promise<Match | null> {
    const [creators, campaigns] = await Promise.all([this.creatorProfiles([creatorId]), this.campaignProfiles([campaignId])]);
    const c = creators.get(creatorId);
    const k = campaigns.get(campaignId);
    return c && k ? scoreMatch(c, k) : null;
  }
}
