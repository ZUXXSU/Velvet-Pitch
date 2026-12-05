import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AI_BRIEF_PROVIDER, type AiBriefInput, type AiBriefOutput, type AiBriefProvider } from './ai-brief.provider.js';

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AI_BRIEF_PROVIDER) private readonly provider: AiBriefProvider,
  ) {}

  brief(body: AiBriefInput): Promise<AiBriefOutput> {
    return this.provider.generate(body);
  }

  async competitors(user: AuthUser, category?: string) {
    const brandId = user.brandId ?? null;
    const own = brandId ? await this.prisma.brand.findUnique({ where: { id: brandId }, select: { categoryKey: true } }) : null;
    const cat = category ?? own?.categoryKey ?? undefined;
    const since = new Date(Date.now() - 90 * 86_400_000);
    const campaigns = await this.prisma.campaign.findMany({
      where: { isTest: false, publishedAt: { gte: since }, ...(cat ? { criteria: { categoryKey: cat } } : {}), ...(brandId ? { brandId: { not: brandId } } : {}) },
      select: { brandId: true, type: true, budgetPaise: true, slots: true, applicantsCount: true, contentType: true, brand: { select: { name: true } } },
    });
    const byBrand = new Map<string, { name: string; campaigns: number; avgBudgetPaise: number; applicants: number }>();
    for (const c of campaigns) {
      const cur = byBrand.get(c.brandId) ?? { name: c.brand.name, campaigns: 0, avgBudgetPaise: 0, applicants: 0 };
      cur.avgBudgetPaise = Math.round((cur.avgBudgetPaise * cur.campaigns + Number(c.budgetPaise ?? 0)) / (cur.campaigns + 1));
      cur.campaigns++;
      cur.applicants += c.applicantsCount;
      byBrand.set(c.brandId, cur);
    }
    const mix = new Map<string, number>();
    for (const c of campaigns) mix.set(c.contentType, (mix.get(c.contentType) ?? 0) + 1);
    const paid = campaigns.filter((c) => c.type === 'paid');
    return {
      category: cat ?? null,
      windowDays: 90,
      campaigns: campaigns.length,
      medianBudgetPaise: paid.length ? Number([...paid].sort((a, b) => Number(a.budgetPaise ?? 0) - Number(b.budgetPaise ?? 0))[Math.floor(paid.length / 2)]!.budgetPaise ?? 0) : 0,
      avgApplicantsPerCampaign: campaigns.length ? Math.round((campaigns.reduce((a, c) => a + c.applicantsCount, 0) / campaigns.length) * 10) / 10 : 0,
      contentMix: [...mix.entries()].map(([contentType, n]) => ({ contentType, sharePct: Math.round((n / campaigns.length) * 100) })),
      topBrands: [...byBrand.values()].sort((a, b) => b.campaigns - a.campaigns).slice(0, 5),
    };
  }
}
