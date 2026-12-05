library;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/env.dart';
import '../network/api_client.dart';
import '../repositories/http_repositories.dart';
import '../repositories/mock/mock_pages_repositories.dart';
import '../repositories/mock/mock_repositories.dart';
import '../repositories/mock/mock_store_repository.dart';
import '../repositories/mock/mock_trust_repository.dart';
import '../repositories/repositories.dart';
import '../storage/token_store.dart';
import 'session_controller.dart';

final useMockProvider = Provider<bool>((ref) => Env.useMock);

final tokenStoreProvider = Provider<TokenStore>((ref) => TokenStore());

final apiClientProvider = Provider<ApiClient>(
  (ref) => ApiClient(tokens: ref.watch(tokenStoreProvider), onSessionExpired: () => ref.read(sessionProvider.notifier).expired()),
);

Provider<T> _repo<T>(T Function(ApiClient api) http, T Function(Ref ref) mock) =>
    Provider<T>((ref) => ref.watch(useMockProvider) ? mock(ref) : http(ref.watch(apiClientProvider)));

final authRepositoryProvider = _repo<AuthRepository>(HttpAuthRepository.new, (_) => MockAuthRepository());
final meRepositoryProvider = _repo<MeRepository>(HttpMeRepository.new, (ref) => MockMeRepository(ref.watch(tokenStoreProvider)));
final privacyRepositoryProvider = _repo<PrivacyRepository>(HttpPrivacyRepository.new, (_) => MockPrivacyRepository());
final lookupsRepositoryProvider = _repo<LookupsRepository>(HttpLookupsRepository.new, (_) => MockLookupsRepository());
final notificationsRepositoryProvider = _repo<NotificationsRepository>(
  HttpNotificationsRepository.new,
  (ref) => MockNotificationsRepository(ref.watch(tokenStoreProvider)),
);
final uploadsRepositoryProvider = _repo<UploadsRepository>(HttpUploadsRepository.new, (_) => MockUploadsRepository());
final jobsRepositoryProvider = _repo<JobsRepository>(HttpJobsRepository.new, (_) => MockJobsRepository());

final campaignsRepositoryProvider = _repo<CampaignsRepository>(HttpCampaignsRepository.new, (_) => MockCampaignsRepository());
final applicationsRepositoryProvider = _repo<ApplicationsRepository>(HttpApplicationsRepository.new, (_) => MockApplicationsRepository());
final creatorProfileRepositoryProvider = _repo<CreatorProfileRepository>(
  HttpCreatorProfileRepository.new,
  (_) => MockCreatorProfileRepository(),
);
final kycRepositoryProvider = _repo<KycRepository>(HttpKycRepository.new, (_) => MockKycRepository());
final socialsRepositoryProvider = _repo<SocialsRepository>(HttpSocialsRepository.new, (_) => MockSocialsRepository());
final portfolioRepositoryProvider = _repo<PortfolioRepository>(HttpPortfolioRepository.new, (_) => MockPortfolioRepository());
final creatorDashboardRepositoryProvider = _repo<CreatorDashboardRepository>(
  HttpCreatorDashboardRepository.new,
  (_) => MockCreatorDashboardRepository(),
);
final payoutsRepositoryProvider = _repo<PayoutsRepository>(HttpPayoutsRepository.new, (_) => MockPayoutsRepository());
final creditsRepositoryProvider = _repo<CreditsRepository>(HttpCreditsRepository.new, (_) => MockCreditsRepository());
final invoicesRepositoryProvider = _repo<InvoicesRepository>(HttpInvoicesRepository.new, (_) => MockInvoicesRepository());
final hashtagsRepositoryProvider = _repo<HashtagsRepository>(HttpHashtagsRepository.new, (_) => MockHashtagsRepository());
final rateCardRepositoryProvider = _repo<RateCardRepository>(HttpRateCardRepository.new, (_) => MockRateCardRepository());

final brandCampaignsRepositoryProvider = _repo<BrandCampaignsRepository>(
  HttpBrandCampaignsRepository.new,
  (_) => MockBrandCampaignsRepository(),
);
final brandApplicationsRepositoryProvider = _repo<BrandApplicationsRepository>(
  HttpBrandApplicationsRepository.new,
  (_) => MockBrandApplicationsRepository(),
);
final brandReportsRepositoryProvider = _repo<BrandReportsRepository>(HttpBrandReportsRepository.new, (_) => MockBrandReportsRepository());
final teamRepositoryProvider = _repo<TeamRepository>(HttpTeamRepository.new, (_) => MockTeamRepository());
final billingRepositoryProvider = _repo<BillingRepository>(HttpBillingRepository.new, (_) => MockBillingRepository());
final brandSettingsRepositoryProvider = _repo<BrandSettingsRepository>(
  HttpBrandSettingsRepository.new,
  (_) => MockBrandSettingsRepository(),
);

final sessionRepositoryProvider = _repo<SessionRepository>(
  HttpSessionRepository.new,
  (ref) => MockSessionRepository(ref.watch(tokenStoreProvider)),
);
final feedRepositoryProvider = _repo<FeedRepository>(HttpFeedRepository.new, (_) => MockFeedRepository());
final pagesRepositoryProvider = _repo<PagesRepository>(HttpPagesRepository.new, (_) => MockPagesRepository());
final brandPagesRepositoryProvider = _repo<BrandPagesRepository>(HttpBrandPagesRepository.new, (_) => MockBrandPagesRepository());
final trustRepositoryProvider = _repo<TrustRepository>(HttpTrustRepository.new, (_) => MockTrustRepository());
final storeRepositoryProvider = _repo<StoreRepository>(
  HttpStoreRepository.new,
  (ref) => MockStoreRepository(ref.watch(tokenStoreProvider)),
);
