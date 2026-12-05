import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/providers/session_controller.dart';
import 'workflow_models.dart';
import 'workflow_repository.dart';

final workflowSideProvider = Provider<String>((ref) => ref.watch(sessionProvider.select((s) => s.isBrand)) ? 'brand' : 'creator');

final inboxProvider = FutureProvider.autoDispose<List<ConversationSummary>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(workflowRepositoryProvider).inbox(ref.watch(workflowSideProvider));
});

final unreadMessagesProvider = StreamProvider<int>((ref) async* {
  final signedIn = ref.watch(sessionProvider.select((s) => s.isSignedIn));
  if (!signedIn) {
    yield 0;
    return;
  }
  final repo = ref.watch(workflowRepositoryProvider);
  final side = ref.watch(workflowSideProvider);
  while (true) {
    try {
      yield await repo.unread(side);
    } catch (_) {}
    await Future<void>.delayed(const Duration(seconds: 30));
  }
});

final draftsProvider = FutureProvider.autoDispose.family<DraftsBundle, String>((ref, applicationId) {
  return ref.watch(workflowRepositoryProvider).drafts(ref.watch(workflowSideProvider), applicationId);
});

typedef BoardQuery = ({String campaignId, String q, String tier, String city});

final boardProvider = FutureProvider.autoDispose.family<BoardData, BoardQuery>((ref, q) {
  return ref.watch(workflowRepositoryProvider).board(
    q.campaignId,
    q: q.q.isEmpty ? null : q.q,
    tier: q.tier.isEmpty ? null : q.tier,
    city: q.city.isEmpty ? null : q.city,
  );
});
