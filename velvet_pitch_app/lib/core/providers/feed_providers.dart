library;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/models.dart';
import 'repository_providers.dart';
import 'session_controller.dart';

class FeedState {
  final List<FeedItem> items;
  final String? cursor;
  final bool loading;
  final bool loadingMore;
  final bool done;
  final Object? error;

  const FeedState({this.items = const [], this.cursor, this.loading = true, this.loadingMore = false, this.done = false, this.error});

  bool get isEmpty => !loading && error == null && items.isEmpty;

  FeedState copyWith({
    List<FeedItem>? items,
    String? cursor,
    bool? loading,
    bool? loadingMore,
    bool? done,
    Object? error,
    bool clearError = false,
  }) => FeedState(
    items: items ?? this.items,
    cursor: cursor ?? this.cursor,
    loading: loading ?? this.loading,
    loadingMore: loadingMore ?? this.loadingMore,
    done: done ?? this.done,
    error: clearError ? null : (error ?? this.error),
  );
}

abstract class CursorFeedController extends Notifier<FeedState> {
  int _gen = 0;

  Future<CursorList<FeedItem>> fetch(String? cursor);

  @override
  FeedState build() {
    ref.watch(currentUserIdProvider);
    Future.microtask(refresh);
    return const FeedState();
  }

  Future<void> refresh() async {
    final gen = ++_gen;
    if (state.items.isEmpty) state = state.copyWith(loading: true, clearError: true);
    try {
      final page = await fetch(null);
      if (gen != _gen || !ref.mounted) return;
      state = FeedState(items: page.data, cursor: page.nextCursor, loading: false, done: !page.hasMore);
    } catch (e) {
      if (gen != _gen || !ref.mounted) return;
      state = state.copyWith(loading: false, error: e);
    }
  }

  Future<void> loadMore() async {
    if (state.loading || state.loadingMore || state.done || state.cursor == null) return;
    final gen = _gen;
    state = state.copyWith(loadingMore: true);
    try {
      final page = await fetch(state.cursor);
      if (gen != _gen || !ref.mounted) return;
      state = FeedState(items: [...state.items, ...page.data], cursor: page.nextCursor, loading: false, done: !page.hasMore);
    } catch (e) {
      if (gen != _gen || !ref.mounted) return;
      state = state.copyWith(loadingMore: false, error: e);
    }
  }
}

class FeedController extends CursorFeedController {
  FeedController(this.query);
  final FeedQuery query;

  @override
  Future<CursorList<FeedItem>> fetch(String? cursor) => ref.read(feedRepositoryProvider).feed(query, cursor: cursor);
}

class PageCampaignsController extends CursorFeedController {
  PageCampaignsController(this.slug);
  final String slug;

  @override
  Future<CursorList<FeedItem>> fetch(String? cursor) => ref.read(pagesRepositoryProvider).campaigns(slug, cursor: cursor);
}

class SavedFeedController extends CursorFeedController {
  @override
  Future<CursorList<FeedItem>> fetch(String? cursor) => ref.read(feedRepositoryProvider).saved(cursor: cursor);
}

final feedProvider = NotifierProvider.autoDispose.family<FeedController, FeedState, FeedQuery>(FeedController.new);

final pageCampaignsProvider = NotifierProvider.autoDispose.family<PageCampaignsController, FeedState, String>(PageCampaignsController.new);

final savedFeedProvider = NotifierProvider.autoDispose<SavedFeedController, FeedState>(SavedFeedController.new);

class SavedController extends Notifier<Map<String, bool>> {
  @override
  Map<String, bool> build() {
    ref.watch(currentUserIdProvider);
    return const {};
  }

  bool isSaved(FeedItem item) => state[item.id] ?? item.saved;

  Future<bool> toggle(FeedItem item) async {
    final next = !isSaved(item);
    state = {...state, item.id: next};
    try {
      final repo = ref.read(feedRepositoryProvider);
      final res = next ? await repo.save(item.id) : await repo.unsave(item.id);
      if (ref.mounted) state = {...state, item.id: res};
      return res;
    } catch (e) {
      if (ref.mounted) state = {...state, item.id: !next};
      rethrow;
    }
  }
}

final savedProvider = NotifierProvider<SavedController, Map<String, bool>>(SavedController.new);

class FollowController extends Notifier<Map<String, FollowResult>> {
  @override
  Map<String, FollowResult> build() {
    ref.watch(currentUserIdProvider);
    return const {};
  }

  FollowResult of(BrandPage page) => state[page.slug] ?? FollowResult(following: page.following, followersCount: page.followersCount);

  Future<void> toggle(BrandPage page) async {
    final cur = of(page);
    final next = !cur.following;
    state = {...state, page.slug: FollowResult(following: next, followersCount: cur.followersCount + (next ? 1 : -1))};
    try {
      final repo = ref.read(pagesRepositoryProvider);
      final res = next ? await repo.follow(page.slug) : await repo.unfollow(page.slug);
      if (ref.mounted) state = {...state, page.slug: res};
    } catch (e) {
      if (ref.mounted) state = {...state, page.slug: cur};
      rethrow;
    }
  }
}

final followProvider = NotifierProvider<FollowController, Map<String, FollowResult>>(FollowController.new);

Duration? _noRetry(int count, Object error) => null;

final brandPageBySlugProvider = FutureProvider.autoDispose.family<BrandPage, String>(retry: _noRetry, (ref, slug) {
  ref.watch(currentUserIdProvider);
  return ref.watch(pagesRepositoryProvider).page(slug);
});

final searchProvider = FutureProvider.autoDispose.family<SearchResults, String>(retry: _noRetry, (ref, q) async {
  if (q.trim().isEmpty) return const SearchResults();
  return ref.watch(feedRepositoryProvider).search(q.trim());
});

final myPagesProvider = FutureProvider<List<BrandPage>>((ref) {
  ref.watch(currentUserIdProvider);
  ref.watch(sessionProvider.select((s) => s.session?.activeBrand?.brandId));
  return ref.watch(brandPagesRepositoryProvider).list();
});

final managedPageProvider = FutureProvider.autoDispose.family<BrandPage, String>(retry: _noRetry, (ref, id) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandPagesRepositoryProvider).get(id);
});

class ActivePageController extends Notifier<String?> {
  @override
  String? build() {
    ref.watch(currentUserIdProvider);
    return null;
  }

  void select(String? id) => state = id;
}

final activePageIdProvider = NotifierProvider<ActivePageController, String?>(ActivePageController.new);

final activePageProvider = Provider<BrandPage?>((ref) {
  final pages = ref.watch(myPagesProvider).value ?? const <BrandPage>[];
  if (pages.isEmpty) return null;
  final id = ref.watch(activePageIdProvider);
  return pages.firstWhere((p) => p.id == id, orElse: () => pages.first);
});
