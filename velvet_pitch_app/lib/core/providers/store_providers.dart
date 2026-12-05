library;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/models.dart';
import '../purchases/purchase_service.dart';
import 'repository_providers.dart';
import 'session_controller.dart';

Duration? _noRetry(int count, Object error) => null;

final catalogProvider = FutureProvider<StoreCatalog>(retry: _noRetry, (ref) {
  ref.watch(currentUserIdProvider);
  ref.watch(sessionProvider.select((s) => s.role));
  return ref.watch(storeRepositoryProvider).catalog(channel: ref.watch(purchaseServiceProvider).channel);
});

final walletProvider = FutureProvider<Wallet>(retry: _noRetry, (ref) {
  ref.watch(currentUserIdProvider);
  ref.watch(sessionProvider.select((s) => s.role));
  return ref.watch(storeRepositoryProvider).wallet();
});

final ledgerProvider = FutureProvider.autoDispose<List<LedgerLine>>(retry: _noRetry, (ref) async {
  ref.watch(walletProvider);
  return (await ref.watch(storeRepositoryProvider).ledger()).data;
});

final ordersProvider = FutureProvider.autoDispose<List<StoreOrder>>(retry: _noRetry, (ref) async {
  ref.watch(walletProvider);
  return (await ref.watch(storeRepositoryProvider).orders()).data;
});

final entitlementsProvider = FutureProvider<Entitlements>(retry: _noRetry, (ref) {
  ref.watch(currentUserIdProvider);
  ref.watch(sessionProvider.select((s) => s.role));
  return ref.watch(storeRepositoryProvider).entitlements();
});

final paywallProvider = FutureProvider.autoDispose.family<Paywall, String>(retry: _noRetry, (ref, feature) {
  ref.watch(entitlementsProvider);
  return ref.watch(storeRepositoryProvider).paywall(feature);
});

final boostProductsProvider = FutureProvider.autoDispose<List<BoostProduct>>(
  retry: _noRetry,
  (ref) => ref.watch(storeRepositoryProvider).boostProducts(),
);

final myBoostsProvider = FutureProvider.autoDispose<List<Boost>>(retry: _noRetry, (ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(storeRepositoryProvider).boosts();
});

final boostAnalyticsProvider = FutureProvider.autoDispose.family<BoostAnalytics, String>(
  retry: _noRetry,
  (ref, id) => ref.watch(storeRepositoryProvider).boostAnalytics(id),
);

final referralProvider = FutureProvider.autoDispose<ReferralInfo>(retry: _noRetry, (ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(storeRepositoryProvider).referral();
});

final achievementsProvider = FutureProvider.autoDispose<List<Achievement>>(retry: _noRetry, (ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(storeRepositoryProvider).achievements();
});

final leaderboardProvider = FutureProvider.autoDispose.family<List<LeaderboardEntry>, String>(
  retry: _noRetry,
  (ref, period) => ref.watch(storeRepositoryProvider).leaderboard(period: period),
);

final offersProvider = FutureProvider.autoDispose<List<Offer>>(retry: _noRetry, (ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(storeRepositoryProvider).offers();
});
