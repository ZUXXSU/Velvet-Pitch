library;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/models.dart';
import 'repository_providers.dart';
import 'session_controller.dart';

final lookupsProvider = FutureProvider<Lookups>((ref) => ref.watch(lookupsRepositoryProvider).lookups());

final privacyNoticeProvider = FutureProvider<PrivacyNotice>((ref) => ref.watch(privacyRepositoryProvider).notice());

final notificationsProvider = FutureProvider<List<AppNotification>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(notificationsRepositoryProvider).list();
});

final unreadNotificationsProvider = Provider<int>((ref) => ref.watch(notificationsProvider).value?.where((n) => !n.read).length ?? 0);

final campaignFeedProvider = FutureProvider.autoDispose.family<List<Campaign>, CampaignQuery>((ref, q) async {
  ref.watch(currentUserIdProvider);
  return (await ref.watch(campaignsRepositoryProvider).search(q)).data;
});

final campaignProvider = FutureProvider.family<Campaign, String>((ref, id) {
  ref.watch(currentUserIdProvider);
  return ref.watch(campaignsRepositoryProvider).get(id);
});

final creatorApplicationsProvider = FutureProvider<List<Application>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(applicationsRepositoryProvider).list();
});

final creatorApplicationProvider = FutureProvider.family<Application, String>((ref, id) {
  ref.watch(currentUserIdProvider);
  return ref.watch(applicationsRepositoryProvider).get(id);
});

final applicationMetricsProvider = FutureProvider.family<PostMetrics, String>((ref, id) {
  ref.watch(currentUserIdProvider);
  return ref.watch(applicationsRepositoryProvider).metrics(id);
});

final creatorProfileProvider = FutureProvider<CreatorProfile>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(creatorProfileRepositoryProvider).get();
});

final creatorSettingsProvider = FutureProvider<Map<String, dynamic>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(creatorProfileRepositoryProvider).settings();
});

final kycProvider = FutureProvider<KycOverview>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(kycRepositoryProvider).overview();
});

final socialsProvider = FutureProvider<List<SocialAccount>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(socialsRepositoryProvider).list();
});

final portfolioProvider = FutureProvider<List<PortfolioItem>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(portfolioRepositoryProvider).list();
});

final portfolioTemplatesProvider = FutureProvider<List<PortfolioTemplate>>((ref) => ref.watch(portfolioRepositoryProvider).templates());

final creatorDashboardProvider = FutureProvider<CreatorDashboard>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(creatorDashboardRepositoryProvider).dashboard();
});

final payoutsProvider = FutureProvider<Payouts>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(payoutsRepositoryProvider).payouts();
});

final creditsProvider = FutureProvider<Credits>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(creditsRepositoryProvider).credits();
});

final creatorInvoicesProvider = FutureProvider<List<Invoice>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(invoicesRepositoryProvider).list();
});

final hashtagsProvider = FutureProvider<Hashtags>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(hashtagsRepositoryProvider).hashtags();
});

final brandProfileProvider = FutureProvider<BrandProfile>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandSettingsRepositoryProvider).profile();
});

final brandSettingsProvider = FutureProvider<Map<String, dynamic>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandSettingsRepositoryProvider).settings();
});

final brandCampaignsProvider = FutureProvider.family<List<Campaign>, String?>((ref, status) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandCampaignsRepositoryProvider).list(status: status);
});

final brandCampaignProvider = FutureProvider.family<Campaign, String>((ref, id) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandCampaignsRepositoryProvider).get(id);
});

final delegationProvider = FutureProvider.family<DelegationRules, String>((ref, campaignId) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandCampaignsRepositoryProvider).delegation(campaignId);
});

typedef ApplicantsQuery = ({String? campaignId, String? status});

final brandApplicationsProvider = FutureProvider.family<List<Application>, ApplicantsQuery>((ref, q) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandApplicationsRepositoryProvider).list(campaignId: q.campaignId, status: q.status);
});

final brandApplicationProvider = FutureProvider.family<Application, String>((ref, id) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandApplicationsRepositoryProvider).get(id);
});

final brandDashboardProvider = FutureProvider.family<BrandDashboard, String>((ref, range) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandReportsRepositoryProvider).dashboard(range: range);
});

typedef CampaignReportsQuery = ({String range, String? sort, int page, int pageSize});

const allCampaignReportsQuery = (range: 'all', sort: null, page: 1, pageSize: 100);

final campaignReportsProvider = FutureProvider.family<Paged<CampaignReport>, CampaignReportsQuery>((ref, q) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandReportsRepositoryProvider).campaignReports(range: q.range, sort: q.sort, page: q.page, pageSize: q.pageSize);
});

typedef CampaignPostsQuery = ({String campaignId, int page, int pageSize});

final campaignPostsProvider = FutureProvider.family<Paged<TrackedPost>, CampaignPostsQuery>((ref, q) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandCampaignsRepositoryProvider).posts(q.campaignId, page: q.page, pageSize: q.pageSize);
});

final teamProvider = FutureProvider<Team>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(teamRepositoryProvider).team();
});

final billingSummaryProvider = FutureProvider<BillingSummary>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(billingRepositoryProvider).summary();
});

final brandInvoicesProvider = FutureProvider<List<Invoice>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(billingRepositoryProvider).invoices();
});
