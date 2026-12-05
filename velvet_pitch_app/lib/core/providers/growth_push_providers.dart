import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../repositories/growth_push_repository.dart';
import 'repository_providers.dart';
import 'session_controller.dart';

final growthPushRepositoryProvider = Provider<GrowthPushRepository>(
  (ref) => ref.watch(useMockProvider) ? MockGrowthPushRepository() : HttpGrowthPushRepository(ref.watch(apiClientProvider)),
);

final pushPreferencesProvider = FutureProvider.autoDispose<PushPreferences>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(growthPushRepositoryProvider).preferences();
});

final pushDevicesProvider = FutureProvider.autoDispose<List<PushDevice>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(growthPushRepositoryProvider).devices();
});

final sponsoredSearchProvider = FutureProvider.autoDispose.family<SponsoredSearch, String>((ref, q) async {
  try {
    return await ref.watch(growthPushRepositoryProvider).sponsoredSearch(q: q);
  } catch (_) {
    return const SponsoredSearch();
  }
});

final sponsoredResultsProvider = FutureProvider.autoDispose.family<SponsoredResults, String>(
  (ref, range) => ref.watch(growthPushRepositoryProvider).sponsoredResults(range),
);

final festiveActiveProvider = FutureProvider<FestiveCampaign?>((ref) async {
  ref.watch(currentUserIdProvider);
  try {
    return await ref.watch(growthPushRepositoryProvider).festiveActive();
  } catch (_) {
    return null;
  }
});

final referralLeaderboardProvider = FutureProvider.autoDispose.family<ReferralLeaderboard, String?>(
  (ref, month) => ref.watch(growthPushRepositoryProvider).referralLeaderboard(month: month),
);
