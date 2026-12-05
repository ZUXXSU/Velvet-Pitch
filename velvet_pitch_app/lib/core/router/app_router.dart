import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../discovery/discovery_screens.dart';
import '../../trustsafety/escrow_screens.dart';
import '../../trustsafety/trust_verify_screen.dart';
import '../../brand/brand_shell.dart';
import '../../brand/screens/applicant_detail.dart';
import '../../brand/screens/billing_screen.dart';
import '../../brand/screens/brand_auth.dart';
import '../../brand/screens/brand_invite.dart';
import '../../brand/screens/my_pages.dart';
import '../../brand/screens/brand_settings.dart';
import '../../brand/screens/campaign_detail_brand.dart';
import '../../brand/screens/create_campaign.dart';
import '../../brand/screens/team_invite.dart';
import '../../brand/screens/team_screen.dart';
import '../../creator/creator_shell.dart';
import '../../creator/screens/application_detail.dart';
import '../../creator/screens/brand_page_screen.dart';
import '../../creator/screens/auth.dart';
import '../../creator/screens/campaign_detail.dart';
import '../../creator/screens/content_submit.dart';
import '../../creator/screens/credits.dart';
import '../../creator/screens/edit_profile.dart';
import '../../creator/screens/hashtag_intel.dart';
import '../../creator/screens/invoice_gen.dart';
import '../../creator/screens/kyc_status.dart';
import '../../creator/screens/notifications_screen.dart';
import '../../creator/screens/payouts.dart';
import '../../creator/screens/portfolio_builder.dart';
import '../../creator/screens/portfolio_item_detail.dart';
import '../../creator/screens/post_tracking.dart';
import '../../creator/screens/rate_card.dart';
import '../../creator/screens/search_screen.dart';
import '../../creator/screens/settings.dart';
import '../../creator/screens/social_accounts.dart';
import '../../creator/screens/media_kit.dart';
import '../../creator/screens/content_calendar.dart';
import '../../creator/screens/earnings.dart';
import '../../creator/screens/link_in_bio.dart';
import '../../shared/auth/otp_args.dart';
import '../../shared/account_status_screen.dart';
import '../../shared/auth/sign_in_screen.dart';
import '../../shared/store/boost_screens.dart';
import '../../shared/growth/growth_push_screens.dart';
import '../../shared/store/growth_screens.dart';
import '../../shared/store/shop_screens.dart';
import '../../shared/store/credit_store.dart';
import '../../shared/store/store_hub.dart';
import '../../shared/store/subscription_screens.dart';
import '../../shared/settings/settings_hub_screen.dart';
import '../../shared/insights/insights_screens.dart';
import '../../shared/creator_public/public_creator_screen.dart';
import '../../shared/legal/legal_screens.dart';
import '../../brand/screens/page_analytics.dart';
import '../../shared/theme/velvet_glass.dart';
import '../../shared/widgets/root_picker.dart';
import '../../shared/widgets/velvet/glass/motion.dart';
import '../../shared/widgets/splash.dart';
import '../../social/post_detail_screen.dart';
import '../../workflow/board_screen.dart';
import '../../brandtools/brandtools_screens.dart';
import '../../workflow/drafts_screen.dart';
import '../../workflow/messages_screens.dart';
import '../config/env.dart';
import '../models/models.dart';
import '../providers/session_controller.dart';
import 'routes.dart';
import 'splash_gate.dart';
import 'web_links.dart';
import '../../network/trending_screen.dart';

final rootNavigatorKey = GlobalKey<NavigatorState>();

class _SessionListenable extends ChangeNotifier {
  void ping() => notifyListeners();
}

String? resolveRedirect(SessionState s, String path, {bool splashDone = true}) {
  if (s.status == SessionStatus.unknown) return path == Routes.splash ? null : Routes.splash;
  if (path == Routes.splash && !splashDone) return null;

  final deep = RegExp(r'^/(campaigns|applications)/([^/]+)$').firstMatch(path);

  if (Routes.isOpen(path)) return null;

  if (!s.isSignedIn) {
    if (Routes.public.contains(path)) return path == Routes.splash ? Routes.welcome : null;
    return Routes.welcome;
  }

  if (s.needsRoleChoice) return path == Routes.choose || path == Routes.appearance ? null : Routes.choose;
  if (path == Routes.choose) return s.canSwitchRole ? null : s.home;
  if (Routes.legacy.contains(path)) return s.home;

  if (deep != null) {
    final id = deep.group(2)!;
    final isCampaign = deep.group(1) == 'campaigns';
    if (s.isBrand) return isCampaign ? Routes.brandCampaign(id) : Routes.brandApplication(id);
    return isCampaign ? Routes.creatorCampaign(id) : Routes.creatorApplication(id);
  }

  if (Routes.public.contains(path) && path != Routes.appearance) return s.home;
  if (s.isBrand && (path.startsWith('/creator') || path == Routes.search || path.startsWith('/pages/'))) return Routes.brand;
  if (s.isCreator && path.startsWith('/brand')) return Routes.creator;
  return null;
}

int _tab(GoRouterState s) => int.tryParse(s.uri.queryParameters['tab'] ?? '') ?? 0;

Page<void> _fade(GoRouterState state, Widget child) => CustomTransitionPage<void>(
  key: state.pageKey,
  child: child,
  transitionDuration: VelvetMotion.page,
  transitionsBuilder: velvetPageTransition,
);

final routerProvider = Provider<GoRouter>((ref) {
  final listenable = _SessionListenable();
  ref.listen<SessionState>(sessionProvider, (_, __) => listenable.ping());
  splashGate.reset();
  splashGate.addListener(listenable.ping);
  ref.onDispose(() {
    splashGate.removeListener(listenable.ping);
    listenable.dispose();
  });

  return GoRouter(
    navigatorKey: rootNavigatorKey,
    initialLocation: Routes.splash,
    refreshListenable: listenable,
    debugLogDiagnostics: !Env.isProd,
    redirect: (context, state) => webLinkToAppPath(state.uri) ?? resolveRedirect(ref.read(sessionProvider), state.uri.path, splashDone: splashGate.done),
    errorBuilder: (context, state) => const SignInScreen(),
    routes: [
      GoRoute(path: Routes.splash, pageBuilder: (c, s) => _fade(s, const SplashScreen())),
      GoRoute(path: Routes.welcome, pageBuilder: (c, s) => _fade(s, const SignInScreen())),
      GoRoute(path: Routes.signup, builder: (c, s) => const RootPicker()),
      GoRoute(path: Routes.choose, pageBuilder: (c, s) => _fade(s, const RoleChooserScreen())),
      GoRoute(
        path: Routes.search,
        builder: (c, s) => SearchScreen(initialQuery: s.uri.queryParameters['q']),
      ),
      GoRoute(
        path: '/pages/:slug',
        builder: (c, s) => BrandPageScreen(slug: s.pathParameters['slug']!),
      ),
      GoRoute(path: Routes.appearance, builder: (c, s) => const SettingsHubScreen()),
      GoRoute(path: Routes.notifications, builder: (c, s) => const NotificationsScreen()),
      GoRoute(path: Routes.notificationSettings, builder: (c, s) => const NotificationPreferencesScreen()),
      GoRoute(path: Routes.sponsored, builder: (c, s) => const SponsoredResultsScreen()),
      GoRoute(path: Routes.referralLeaderboard, builder: (c, s) => const ReferralLeaderboardScreen()),
      GoRoute(path: Routes.saved, builder: (c, s) => const SavedOpportunitiesScreen()),
      GoRoute(path: Routes.following, builder: (c, s) => const FollowingScreen()),
      GoRoute(path: Routes.trending, builder: (c, s) => TrendingScreen(city: s.uri.queryParameters['city'])),
      GoRoute(path: Routes.myReports, builder: (c, s) => const MyReportsScreen()),
      GoRoute(path: Routes.messages, builder: (c, s) => const InboxScreen()),
      GoRoute(path: '/messages/:id', builder: (c, s) => ThreadScreen(id: s.pathParameters['id']!)),
      GoRoute(path: '/applications/:id/drafts', builder: (c, s) => DraftsScreen(applicationId: s.pathParameters['id']!)),
      GoRoute(path: '/brand/campaigns/:id/board', builder: (c, s) => ShortlistBoardScreen(campaignId: s.pathParameters['id']!)),
      GoRoute(path: Routes.brandTemplates, builder: (c, s) => const TemplatesScreen()),
      GoRoute(path: Routes.brandRoi, builder: (c, s) => const RoiScreen()),
      GoRoute(path: Routes.agencyBrands, builder: (c, s) => const AgencyBrandsScreen()),
      GoRoute(path: Routes.agencyAccess, builder: (c, s) => const AgencyAccessScreen()),
      GoRoute(path: '/brand/roi/:id', builder: (c, s) => RoiScreen(campaignId: s.pathParameters['id']!)),
      GoRoute(path: Routes.trustVerify, builder: (c, s) => const TrustVerifyScreen()),
      GoRoute(path: Routes.escrows, builder: (c, s) => const EscrowListScreen()),
      GoRoute(path: '/escrow/:id', builder: (c, s) => EscrowDetailScreen(id: s.pathParameters['id']!)),
      GoRoute(path: Routes.savedSearches, builder: (c, s) => const SavedSearchesScreen()),
      GoRoute(path: '/saved-searches/:id', builder: (c, s) => SavedSearchResultsScreen(id: s.pathParameters['id']!)),
      GoRoute(path: Routes.showcase, builder: (c, s) => ShowcaseManageScreen(creator: !ref.read(sessionProvider).isBrand)),
      GoRoute(path: Routes.findCreators, builder: (c, s) => const CreatorSearchScreen()),
      GoRoute(path: Routes.accountStatus, builder: (c, s) => const AccountStatusScreen()),
      GoRoute(path: Routes.plans, builder: (c, s) => const PlansScreen()),
      GoRoute(path: Routes.gems, builder: (c, s) => const GemShopScreen()),
      GoRoute(path: Routes.wallet, builder: (c, s) => const WalletScreen()),
      GoRoute(path: Routes.store, builder: (c, s) => const StoreHubScreen()),
      GoRoute(path: Routes.buyCredits, builder: (c, s) => const BuyCreditsScreen()),
      GoRoute(path: Routes.manageSubscription, builder: (c, s) => const ManageSubscriptionScreen()),
      GoRoute(path: Routes.orders, builder: (c, s) => const OrderHistoryScreen()),
      GoRoute(path: Routes.rewards, builder: (c, s) => const RewardsScreen()),
      GoRoute(path: Routes.referrals, builder: (c, s) => const ReferralScreen()),
      GoRoute(path: Routes.leaderboard, builder: (c, s) => const RewardsScreen(initialTab: RewardsTab.leaderboard)),
      GoRoute(path: Routes.pricing, builder: (c, s) => const PricingScreen()),
      GoRoute(path: Routes.terms, builder: (c, s) => const LegalScreen(privacy: false)),
      GoRoute(path: Routes.privacy, builder: (c, s) => const LegalScreen(privacy: true)),
      GoRoute(
        path: '/c',
        redirect: (c, s) {
          final h = s.uri.queryParameters['handle'];
          return h == null || h.isEmpty ? Routes.welcome : Routes.creatorPublic(h);
        },
      ),
      GoRoute(path: '/c/:handle', builder: (c, s) => PublicCreatorScreen(handle: s.pathParameters['handle']!)),
      GoRoute(
        path: '/posts',
        redirect: (c, s) {
          final id = s.uri.queryParameters['id'];
          return id == null || id.isEmpty ? Routes.welcome : Routes.post(id);
        },
      ),
      GoRoute(path: '/posts/:id', builder: (c, s) => PostDetailScreen(id: s.pathParameters['id']!)),
      GoRoute(
        path: Routes.boosts,
        builder: (c, s) => const BoostsScreen(),
        routes: [
          GoRoute(
            path: 'new',
            builder: (c, s) => BoostBuilderScreen(
              kind: s.uri.queryParameters['kind'] ?? 'campaign_boost',
              targetId: s.uri.queryParameters['targetId'] ?? '',
              targetName: s.uri.queryParameters['name'],
            ),
          ),
          GoRoute(
            path: ':id',
            builder: (c, s) => BoostAnalyticsScreen(boostId: s.pathParameters['id']!),
          ),
        ],
      ),
      GoRoute(path: '/campaigns/:id', builder: (c, s) => const SplashScreen()),
      GoRoute(path: '/applications/:id', builder: (c, s) => const SplashScreen()),

      GoRoute(path: Routes.creatorSignup, builder: (c, s) => const CreatorSignupScreen()),
      GoRoute(
        path: Routes.otp,
        redirect: (c, s) => s.extra is OtpArgs ? null : Routes.welcome,
        builder: (c, s) => OtpScreen(args: s.extra! as OtpArgs),
      ),
      GoRoute(
        path: Routes.creator,
        pageBuilder: (c, s) => _fade(s, CreatorShell(initialIndex: _tab(s))),
        routes: [
          GoRoute(
            path: 'campaigns/:id',
            builder: (c, s) => CampaignDetailScreen(campaignId: s.pathParameters['id']!),
          ),
          GoRoute(
            path: 'applications/:id',
            builder: (c, s) => ApplicationDetailScreen(applicationId: s.pathParameters['id']!),
            routes: [
              GoRoute(
                path: 'submit',
                builder: (c, s) => ContentSubmitScreen(applicationId: s.pathParameters['id']!),
              ),
              GoRoute(
                path: 'tracking',
                builder: (c, s) => PostTrackingScreen(applicationId: s.pathParameters['id']!),
              ),
            ],
          ),
          GoRoute(path: 'credits', builder: (c, s) => const CreditsScreen()),
          GoRoute(path: 'payouts', builder: (c, s) => const PayoutsScreen()),
          GoRoute(path: 'kyc', builder: (c, s) => const KycStatusScreen()),
          GoRoute(path: 'hashtags', builder: (c, s) => const HashtagIntelScreen()),
          GoRoute(path: 'profile/edit', builder: (c, s) => const EditProfileScreen()),
          GoRoute(path: 'socials', builder: (c, s) => const SocialAccountsScreen()),
          GoRoute(path: 'invoices', builder: (c, s) => const InvoiceGenScreen()),
          GoRoute(path: 'rate-card', builder: (c, s) => const RateCardScreen()),
          GoRoute(
            path: 'portfolio',
            builder: (c, s) => const PortfolioBuilderScreen(),
            routes: [
              GoRoute(
                path: 'item',
                redirect: (c, s) => s.extra is PortfolioItem ? null : Routes.portfolio,
                builder: (c, s) => PortfolioItemDetailScreen(item: s.extra! as PortfolioItem),
              ),
            ],
          ),
          GoRoute(path: 'settings', builder: (c, s) => const SettingsScreen()),
          GoRoute(path: 'analytics', builder: (c, s) => const CreatorAnalyticsScreen()),
          GoRoute(path: 'media-kit', builder: (c, s) => const MediaKitScreen()),
          GoRoute(path: 'calendar', builder: (c, s) => const ContentCalendarScreen()),
          GoRoute(path: 'earnings', builder: (c, s) => const EarningsScreen()),
          GoRoute(path: 'link-in-bio', builder: (c, s) => const LinkInBioScreen()),
        ],
      ),

      GoRoute(path: Routes.brandSignup, builder: (c, s) => const BrandSignupScreen()),
      GoRoute(
        path: Routes.brandInvite,
        builder: (c, s) => BrandInviteAcceptScreen(token: s.uri.queryParameters['token']),
      ),
      GoRoute(
        path: Routes.brand,
        pageBuilder: (c, s) => _fade(s, BrandShell(initialIndex: _tab(s))),
        routes: [
          GoRoute(
            path: 'campaigns/new',
            builder: (c, s) => CreateCampaignScreen(campaignType: s.uri.queryParameters['type']),
          ),
          GoRoute(
            path: 'campaigns/:id',
            builder: (c, s) => CampaignDetailBrandScreen(campaignId: s.pathParameters['id']!),
          ),
          GoRoute(
            path: 'applications/:id',
            builder: (c, s) => ApplicantDetailScreen(applicationId: s.pathParameters['id']!),
          ),
          GoRoute(
            path: 'team',
            builder: (c, s) => const TeamScreen(),
            routes: [GoRoute(path: 'invite', builder: (c, s) => const TeamInviteScreen())],
          ),
          GoRoute(path: 'billing', builder: (c, s) => const BillingScreen()),
          GoRoute(path: 'settings', builder: (c, s) => const BrandSettingsScreen()),
          GoRoute(path: 'pages', builder: (c, s) => const MyPagesScreen()),
          GoRoute(path: 'pages/new', builder: (c, s) => const EditBrandPageScreen()),
          GoRoute(path: 'pages/requests', builder: (c, s) => const BranchRequestsScreen()),
          GoRoute(
            path: 'pages/:id',
            builder: (c, s) => EditBrandPageScreen(pageId: s.pathParameters['id']),
            routes: [GoRoute(path: 'analytics', builder: (c, s) => PageAnalyticsScreen(pageId: s.pathParameters['id']!))],
          ),
        ],
      ),
    ],
  );
});
