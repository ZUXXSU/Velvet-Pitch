class AppImages {
  AppImages._();

  static const String _base = 'assets/images';

  static const String logoMark = '$_base/brand/logo_mark.png';
  static const String logoWordmark = '$_base/brand/logo_wordmark.png';
  static const String logoMarkDark = '$_base/brand/logo_mark_dark.png';
  static const String logoWordmarkLight = '$_base/brand/logo_wordmark_light.png';
  static const String splashBg = '$_base/brand/splash_bg.png';
  static const String splashBgDark = '$_base/brand/splash_bg_dark.png';
  static const String ogImage = '$_base/brand/og_image.png';

  static const String onboardCreator1 = '$_base/onboarding/creator_1.png';
  static const String onboardCreator2 = '$_base/onboarding/creator_2.png';
  static const String onboardCreator3 = '$_base/onboarding/creator_3.png';
  static const String onboardBrand1 = '$_base/onboarding/brand_1.png';
  static const String onboardBrand2 = '$_base/onboarding/brand_2.png';
  static const String onboardBrand3 = '$_base/onboarding/brand_3.png';
  static const String roleCreator = '$_base/onboarding/role_creator.png';
  static const String roleBrand = '$_base/onboarding/role_brand.png';

  static const String authCreatorHero = '$_base/auth/creator_hero.png';
  static const String authBrandHero = '$_base/auth/brand_hero.png';
  static const String webAuthPanel = '$_base/auth/web_auth_panel.png';
  static const String webAuthPanelDark = '$_base/auth/web_auth_panel_dark.png';
  static const String adminLoginBg = '$_base/auth/admin_login_bg.png';
  static const String adminLoginBgDark = '$_base/auth/admin_login_bg_dark.png';

  static const String webLandingHero = '$_base/marketing/landing_hero.png';
  static const String webLandingHeroDark = '$_base/marketing/landing_hero_dark.png';

  static const String emptyCampaigns = '$_base/empty/empty_campaigns.png';
  static const String emptyApplications = '$_base/empty/empty_applications.png';
  static const String emptyApplicants = '$_base/empty/empty_applicants.png';
  static const String emptyNotifications = '$_base/empty/empty_notifications.png';
  static const String emptyPayouts = '$_base/empty/empty_payouts.png';
  static const String emptyInvoices = '$_base/empty/empty_invoices.png';
  static const String emptyPortfolio = '$_base/empty/empty_portfolio.png';
  static const String emptySearch = '$_base/empty/empty_search.png';
  static const String errorGeneric = '$_base/empty/error_generic.png';
  static const String offline = '$_base/empty/offline.png';

  static const String kycShield = '$_base/illustrations/kyc_shield.png';
  static const String payoutSuccess = '$_base/illustrations/payout_success.png';
  static const String applySuccess = '$_base/illustrations/apply_success.png';
  static const String creditsCoins = '$_base/illustrations/credits_coins.png';
  static const String socialConnect = '$_base/illustrations/social_connect.png';
  static const String hashtagIntel = '$_base/illustrations/hashtag_intel.png';

  static const String avatarCreatorDefault = '$_base/defaults/avatar_creator.png';
  static const String avatarBrandDefault = '$_base/defaults/logo_brand.png';
  static const String brandDefaultAny = '$_base/defaults/brands/brand_default.png';
  static const Map<String, String> brandDefaults = {
    'automotive': '$_base/defaults/brands/brand_automotive.png',
    'beauty': '$_base/defaults/brands/brand_beauty.png',
    'education': '$_base/defaults/brands/brand_education.png',
    'fashion': '$_base/defaults/brands/brand_fashion.png',
    'finance': '$_base/defaults/brands/brand_finance.png',
    'fitness': '$_base/defaults/brands/brand_fitness.png',
    'food': '$_base/defaults/brands/brand_food.png',
    'gaming': '$_base/defaults/brands/brand_gaming.png',
    'lifestyle': '$_base/defaults/brands/brand_lifestyle.png',
    'parenting': '$_base/defaults/brands/brand_parenting.png',
    'tech': '$_base/defaults/brands/brand_tech.png',
    'travel': '$_base/defaults/brands/brand_travel.png',
  };
  static String brandDefault(String? category) => brandDefaults[(category ?? '').trim().toLowerCase()] ?? brandDefaultAny;

  static const String coverCreatorDefault = '$_base/defaults/cover_creator.png';

  static const String coverCategoryFashion = '$_base/covers/fashion.png';
  static const String coverCategoryBeauty = '$_base/covers/beauty.png';
  static const String coverCategoryTech = '$_base/covers/tech.png';
  static const String coverCategoryFood = '$_base/covers/food.png';
  static const String coverCategoryFitness = '$_base/covers/fitness.png';
  static const String coverCategoryTravel = '$_base/covers/travel.png';
  static const String coverCategoryGaming = '$_base/covers/gaming.png';
  static const String coverCategoryFinance = '$_base/covers/finance.png';
  static const String coverCategoryParenting = '$_base/covers/parenting.png';
  static const String coverCategoryAutomotive = '$_base/covers/automotive.png';
  static const String coverCategoryLifestyle = '$_base/covers/lifestyle.png';
  static const String coverCategoryEducation = '$_base/covers/education.png';

  static const String posterLandingHowItWorks = '$_base/marketing/poster_how_it_works.png';
  static const String posterCreatorIntro = '$_base/onboarding/poster_creator_intro.png';
  static const String posterBrandIntro = '$_base/onboarding/poster_brand_intro.png';

  static const String templateMinimal = '$_base/templates/minimal.png';
  static const String templateBold = '$_base/templates/bold.png';
  static const String templateEditorial = '$_base/templates/editorial.png';
  static const String templateGrid = '$_base/templates/grid.png';
  static const String templateSplit = '$_base/templates/split.png';

  static const Map<String, String> _covers = {
    'fashion': coverCategoryFashion,
    'beauty': coverCategoryBeauty,
    'tech': coverCategoryTech,
    'food': coverCategoryFood,
    'fitness': coverCategoryFitness,
    'travel': coverCategoryTravel,
    'gaming': coverCategoryGaming,
    'finance': coverCategoryFinance,
    'parenting': coverCategoryParenting,
    'automotive': coverCategoryAutomotive,
    'lifestyle': coverCategoryLifestyle,
    'education': coverCategoryEducation,
  };

  static const Map<String, String> _templates = {
    'minimal': templateMinimal,
    'bold': templateBold,
    'editorial': templateEditorial,
    'grid': templateGrid,
    'split': templateSplit,
  };

  static const Map<String, String> _empty = {
    'campaigns': emptyCampaigns,
    'applications': emptyApplications,
    'applicants': emptyApplicants,
    'notifications': emptyNotifications,
    'payouts': emptyPayouts,
    'invoices': emptyInvoices,
    'portfolio': emptyPortfolio,
    'search': emptySearch,
    'error': errorGeneric,
    'errorGeneric': errorGeneric,
    'offline': offline,
  };

  static String coverCategory(String? category) => _covers[(category ?? '').trim().toLowerCase()] ?? coverCategoryLifestyle;

  static String template(String? name) => _templates[(name ?? '').trim().toLowerCase()] ?? templateMinimal;

  static String empty(String? key) {
    final k = (key ?? '').trim();
    if (k.isEmpty) return errorGeneric;
    final stripped = k.startsWith('empty') && k.length > 5 ? k.substring(5, 6).toLowerCase() + k.substring(6) : k;
    return _empty[k] ?? _empty[stripped] ?? _empty[k.toLowerCase()] ?? errorGeneric;
  }

  static String themed(String light, {required bool dark}) {
    if (!dark) return light;
    switch (light) {
      case logoMark:
        return logoMarkDark;
      case logoWordmark:
        return logoWordmarkLight;
      case splashBg:
        return splashBgDark;
      case webAuthPanel:
        return webAuthPanelDark;
      case adminLoginBg:
        return adminLoginBgDark;
      case webLandingHero:
        return webLandingHeroDark;
      default:
        return light;
    }
  }

  static const List<String> all = [
    logoMark,
    logoWordmark,
    logoMarkDark,
    logoWordmarkLight,
    splashBg,
    splashBgDark,
    ogImage,
    onboardCreator1,
    onboardCreator2,
    onboardCreator3,
    onboardBrand1,
    onboardBrand2,
    onboardBrand3,
    roleCreator,
    roleBrand,
    authCreatorHero,
    authBrandHero,
    webAuthPanel,
    webAuthPanelDark,
    adminLoginBg,
    adminLoginBgDark,
    webLandingHero,
    webLandingHeroDark,
    emptyCampaigns,
    emptyApplications,
    emptyApplicants,
    emptyNotifications,
    emptyPayouts,
    emptyInvoices,
    emptyPortfolio,
    emptySearch,
    errorGeneric,
    offline,
    kycShield,
    payoutSuccess,
    applySuccess,
    creditsCoins,
    socialConnect,
    hashtagIntel,
    avatarCreatorDefault,
    avatarBrandDefault,
    coverCreatorDefault,
    coverCategoryFashion,
    coverCategoryBeauty,
    coverCategoryTech,
    coverCategoryFood,
    coverCategoryFitness,
    coverCategoryTravel,
    coverCategoryGaming,
    coverCategoryFinance,
    coverCategoryParenting,
    coverCategoryAutomotive,
    coverCategoryLifestyle,
    coverCategoryEducation,
    templateMinimal,
    templateBold,
    templateEditorial,
    templateGrid,
    templateSplit,
  ];
}
