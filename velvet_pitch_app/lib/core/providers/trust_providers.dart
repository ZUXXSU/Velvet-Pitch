library;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/models.dart';
import 'feed_providers.dart';
import 'repository_providers.dart';
import 'session_controller.dart';

Duration? _noRetry(int count, Object error) => null;

final branchesProvider = FutureProvider.autoDispose.family<List<PageSummary>, String>(retry: _noRetry, (ref, slug) async {
  return (await ref.watch(trustRepositoryProvider).branches(slug)).data;
});

class BranchCampaignsController extends CursorFeedController {
  BranchCampaignsController(this.slug);
  final String slug;

  @override
  Future<CursorList<FeedItem>> fetch(String? cursor) => ref.read(trustRepositoryProvider).branchCampaigns(slug, cursor: cursor);
}

final branchCampaignsProvider = NotifierProvider.autoDispose.family<BranchCampaignsController, FeedState, String>(
  BranchCampaignsController.new,
);

final pageReviewsProvider = FutureProvider.autoDispose.family<List<Review>, String>(retry: _noRetry, (ref, slug) async {
  ref.watch(currentUserIdProvider);
  return (await ref.watch(trustRepositoryProvider).pageReviews(slug)).data;
});

final creatorReviewsProvider = FutureProvider.autoDispose.family<List<Review>, String>(retry: _noRetry, (ref, id) async {
  ref.watch(currentUserIdProvider);
  return (await ref.watch(trustRepositoryProvider).creatorReviews(id)).data;
});

typedef ReviewKey = ({String applicationId, String side});

final reviewStateProvider = FutureProvider.autoDispose.family<ReviewState, ReviewKey>(retry: _noRetry, (ref, k) {
  ref.watch(currentUserIdProvider);
  return ref.watch(trustRepositoryProvider).reviewState(k.applicationId, side: k.side);
});

final enforcementProvider = FutureProvider<List<EnforcementAction>>(retry: _noRetry, (ref) async {
  final s = ref.watch(sessionProvider);
  if (!s.isSignedIn) return const [];
  return ref.watch(trustRepositoryProvider).myEnforcement();
});

final accountRestrictionProvider = Provider<EnforcementAction?>((ref) {
  final list = ref.watch(enforcementProvider).value ?? const <EnforcementAction>[];
  for (final e in list) {
    if (e.isActive) return e;
  }
  return null;
});

final isAccountLimitedProvider = Provider<bool>((ref) => ref.watch(accountRestrictionProvider)?.restrictsAccount ?? false);

final verificationProvider = FutureProvider.autoDispose.family<VerificationProgress, String>(retry: _noRetry, (ref, side) {
  ref.watch(currentUserIdProvider);
  return ref.watch(trustRepositoryProvider).verification(side: side);
});

final branchRequestsProvider = FutureProvider.autoDispose<List<BranchRequest>>(retry: _noRetry, (ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(trustRepositoryProvider).branchRequests();
});
