import type { Application } from '@velvet/api-client';

export interface CreatorReach {
  totalViews: number;
  totalReach: number;
  totalEngagements: number;
  avgEngagementRate: number;
  perCampaign: { name: string; views: number; engagement: number }[];
}

export function aggregateReach(apps: Application[]): CreatorReach {
  const withMetrics = apps.filter((a) => a.metrics);
  let views = 0;
  let reach = 0;
  let engagements = 0;
  let rate = 0;
  const perCampaign = withMetrics.map((a) => {
    const m = a.metrics!;
    views += m.views;
    reach += m.reach ?? m.views;
    engagements += m.likes + m.comments + (m.shares ?? 0) + (m.saves ?? 0);
    rate += m.engagementRate;
    return { name: a.campaign.title.length > 18 ? `${a.campaign.title.slice(0, 17)}…` : a.campaign.title, views: m.views, engagement: Number(m.engagementRate.toFixed(2)) };
  });
  return {
    totalViews: views,
    totalReach: reach,
    totalEngagements: engagements,
    avgEngagementRate: withMetrics.length ? rate / withMetrics.length : 0,
    perCampaign,
  };
}

export function monthLabel(month: string): string {
  const d = new Date(`${month.slice(0, 7)}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? month : d.toLocaleDateString('en-IN', { month: 'short' });
}
