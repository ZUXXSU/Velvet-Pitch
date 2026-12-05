import type { CreatorTier } from '@velvet/shared';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { CampaignRow } from '../mappers.js';

export interface CreatorEligibilityContext {
  id: string;
  tier: CreatorTier;
  categoryKey: string;
  city: string | null;
  followers: number;
  engagementRate: number;
  trustScore: number | null;
  languages: string[];
}

export interface EligibilityFailure {
  rule: 'category' | 'tier' | 'language' | 'location' | 'min_followers' | 'min_engagement';
  message: string;
}

export function eligibilityWhere(c: CreatorEligibilityContext): Prisma.CampaignWhereInput[] {
  const locationOr: Prisma.CampaignWhereInput[] = [
    { criteriaLocations: { none: {} } },
    { criteria: { is: { anyLocation: true } } },
  ];
  if (c.city) locationOr.push({ criteriaLocations: { some: { cityName: { equals: c.city, mode: 'insensitive' } } } });
  return [
    {
      OR: [
        { criteria: { is: null } },
        {
          criteria: {
            is: {
              AND: [
                { OR: [{ categoryKey: null }, { categoryKey: c.categoryKey }] },
                { OR: [{ minFollowers: null }, { minFollowers: { lte: c.followers } }] },
                { OR: [{ minEngagement: null }, { minEngagement: { lte: c.engagementRate } }] },
              ],
            },
          },
        },
      ],
    },
    { OR: [{ criteriaTiers: { none: {} } }, { criteriaTiers: { some: { tier: c.tier } } }] },
    {
      OR: [
        { criteriaLanguages: { none: {} } },
        ...(c.languages.length ? [{ criteriaLanguages: { some: { languageCode: { in: c.languages } } } }] : []),
      ],
    },
    { OR: locationOr },
  ];
}

export function checkEligibility(campaign: CampaignRow, c: CreatorEligibilityContext): EligibilityFailure[] {
  const failures: EligibilityFailure[] = [];
  const criteria = campaign.criteria;
  if (criteria?.categoryKey && criteria.categoryKey !== c.categoryKey) {
    failures.push({ rule: 'category', message: `This campaign is for ${criteria.categoryKey} creators` });
  }
  const tiers = campaign.criteriaTiers.map((t) => t.tier as CreatorTier);
  if (tiers.length && !tiers.includes(c.tier)) {
    failures.push({ rule: 'tier', message: `This campaign is open to ${tiers.join(', ')} creators` });
  }
  const languages = campaign.criteriaLanguages.map((l) => l.languageCode);
  if (languages.length && !languages.some((l) => c.languages.includes(l))) {
    failures.push({ rule: 'language', message: 'You do not create content in the required languages' });
  }
  const locations = campaign.criteriaLocations.map((l) => l.cityName.toLowerCase());
  if (!criteria?.anyLocation && locations.length && !(c.city && locations.includes(c.city.toLowerCase()))) {
    failures.push({ rule: 'location', message: 'This campaign is limited to other cities' });
  }
  if (criteria?.minFollowers !== null && criteria?.minFollowers !== undefined && c.followers < criteria.minFollowers) {
    failures.push({ rule: 'min_followers', message: `Requires at least ${criteria.minFollowers} followers` });
  }
  if (criteria?.minEngagement !== null && criteria?.minEngagement !== undefined && c.engagementRate < criteria.minEngagement) {
    failures.push({ rule: 'min_engagement', message: `Requires an engagement rate of at least ${criteria.minEngagement}%` });
  }
  return failures;
}
