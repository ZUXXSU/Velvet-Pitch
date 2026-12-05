export const images = {
  logoMark: '/images/brand/logo_mark.png',
  logoWordmark: '/images/brand/logo_wordmark.png',
  logoMarkDark: '/images/brand/logo_mark_dark.png',
  logoWordmarkLight: '/images/brand/logo_wordmark_light.png',
  splashBg: '/images/brand/splash_bg.png',
  splashBgDark: '/images/brand/splash_bg_dark.png',
  ogImage: '/images/brand/og_image.png',
  onboardCreator1: '/images/onboarding/creator_1.png',
  onboardCreator2: '/images/onboarding/creator_2.png',
  onboardCreator3: '/images/onboarding/creator_3.png',
  onboardBrand1: '/images/onboarding/brand_1.png',
  onboardBrand2: '/images/onboarding/brand_2.png',
  onboardBrand3: '/images/onboarding/brand_3.png',
  roleCreator: '/images/onboarding/role_creator.png',
  roleBrand: '/images/onboarding/role_brand.png',
  authCreatorHero: '/images/auth/creator_hero.png',
  authBrandHero: '/images/auth/brand_hero.png',
  webAuthPanel: '/images/auth/web_auth_panel.png',
  webAuthPanelDark: '/images/auth/web_auth_panel_dark.png',
  adminLoginBg: '/images/auth/admin_login_bg.png',
  adminLoginBgDark: '/images/auth/admin_login_bg_dark.png',
  webLandingHero: '/images/marketing/landing_hero.png',
  webLandingHeroDark: '/images/marketing/landing_hero_dark.png',
  emptyCampaigns: '/images/empty/empty_campaigns.png',
  emptyApplications: '/images/empty/empty_applications.png',
  emptyApplicants: '/images/empty/empty_applicants.png',
  emptyNotifications: '/images/empty/empty_notifications.png',
  emptyPayouts: '/images/empty/empty_payouts.png',
  emptyInvoices: '/images/empty/empty_invoices.png',
  emptyPortfolio: '/images/empty/empty_portfolio.png',
  emptySearch: '/images/empty/empty_search.png',
  errorGeneric: '/images/empty/error_generic.png',
  offline: '/images/empty/offline.png',
  kycShield: '/images/illustrations/kyc_shield.png',
  payoutSuccess: '/images/illustrations/payout_success.png',
  applySuccess: '/images/illustrations/apply_success.png',
  creditsCoins: '/images/illustrations/credits_coins.png',
  socialConnect: '/images/illustrations/social_connect.png',
  hashtagIntel: '/images/illustrations/hashtag_intel.png',
  avatarCreatorDefault: '/images/defaults/avatar_creator.png',
  avatarBrandDefault: '/images/defaults/logo_brand.png',
  coverCreatorDefault: '/images/defaults/cover_creator.png',
  coverCategoryFashion: '/images/covers/fashion.png',
  coverCategoryBeauty: '/images/covers/beauty.png',
  coverCategoryTech: '/images/covers/tech.png',
  coverCategoryFood: '/images/covers/food.png',
  coverCategoryFitness: '/images/covers/fitness.png',
  coverCategoryTravel: '/images/covers/travel.png',
  coverCategoryGaming: '/images/covers/gaming.png',
  coverCategoryFinance: '/images/covers/finance.png',
  coverCategoryParenting: '/images/covers/parenting.png',
  coverCategoryAutomotive: '/images/covers/automotive.png',
  coverCategoryLifestyle: '/images/covers/lifestyle.png',
  coverCategoryEducation: '/images/covers/education.png',
  posterLandingHowItWorks: '/images/marketing/poster_how_it_works.png',
  posterCreatorIntro: '/images/onboarding/poster_creator_intro.png',
  posterBrandIntro: '/images/onboarding/poster_brand_intro.png',
  templateMinimal: '/images/templates/minimal.png',
  templateBold: '/images/templates/bold.png',
  templateEditorial: '/images/templates/editorial.png',
  templateGrid: '/images/templates/grid.png',
  templateSplit: '/images/templates/split.png',
} as const;

export type ImageId = keyof typeof images;

export const imageCategories = [
  'fashion', 'beauty', 'tech', 'food', 'fitness', 'travel',
  'gaming', 'finance', 'parenting', 'automotive', 'lifestyle', 'education',
] as const;
export type ImageCategory = (typeof imageCategories)[number];

export const imageTemplates = ['minimal', 'bold', 'editorial', 'grid', 'split'] as const;
export type ImageTemplate = (typeof imageTemplates)[number];

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function coverCategory(c?: string | null): string {
  const k = (c ?? '').trim().toLowerCase();
  return (imageCategories as readonly string[]).includes(k)
    ? images[`coverCategory${cap(k)}` as ImageId]
    : images.coverCategoryLifestyle;
}

export function template(name?: string | null): string {
  const k = (name ?? '').trim().toLowerCase();
  return (imageTemplates as readonly string[]).includes(k)
    ? images[`template${cap(k)}` as ImageId]
    : images.templateMinimal;
}

const emptyMap: Record<string, string> = {
  campaigns: images.emptyCampaigns,
  applications: images.emptyApplications,
  applicants: images.emptyApplicants,
  notifications: images.emptyNotifications,
  payouts: images.emptyPayouts,
  invoices: images.emptyInvoices,
  portfolio: images.emptyPortfolio,
  search: images.emptySearch,
  error: images.errorGeneric,
  errorgeneric: images.errorGeneric,
  offline: images.offline,
};

export function empty(key?: string | null): string {
  const k = (key ?? '').trim().toLowerCase().replace(/^empty(?=.)/, '');
  return emptyMap[k] ?? images.errorGeneric;
}

const darkMap: Partial<Record<ImageId, ImageId>> = {
  logoMark: 'logoMarkDark',
  logoWordmark: 'logoWordmarkLight',
  splashBg: 'splashBgDark',
  webAuthPanel: 'webAuthPanelDark',
  adminLoginBg: 'adminLoginBgDark',
  webLandingHero: 'webLandingHeroDark',
};

export function themedImage(id: ImageId, dark: boolean): string {
  const d = dark ? darkMap[id] : undefined;
  return images[d ?? id];
}

export const allImages: readonly string[] = Object.values(images);
