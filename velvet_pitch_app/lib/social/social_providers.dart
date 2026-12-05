import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/models/models.dart';
import '../core/providers/session_controller.dart';
import 'social_models.dart';
import 'social_repository.dart';

class PostsState {
  final List<Post> items;
  final String? cursor;
  final bool loading;
  final bool loadingMore;
  final bool done;
  final Object? error;
  const PostsState({this.items = const [], this.cursor, this.loading = true, this.loadingMore = false, this.done = false, this.error});
}

class PostsController extends Notifier<PostsState> {
  PostsController(this.source);
  final String source;
  int _gen = 0;

  Future<CursorList<Post>> _fetch(String? cursor) {
    final repo = ref.read(socialRepositoryProvider);
    if (source == 'feed') return repo.feed(cursor: cursor);
    final i = source.indexOf(':');
    final kind = source.substring(0, i);
    final key = source.substring(i + 1);
    return kind == 'page' ? repo.posts(page: key, cursor: cursor) : repo.posts(creator: key, cursor: cursor);
  }

  @override
  PostsState build() {
    ref.watch(currentUserIdProvider);
    Future.microtask(refresh);
    return const PostsState();
  }

  Future<void> refresh() async {
    final gen = ++_gen;
    try {
      final page = await _fetch(null);
      if (gen != _gen || !ref.mounted) return;
      state = PostsState(items: page.data, cursor: page.nextCursor, loading: false, done: !page.hasMore);
    } catch (e) {
      if (gen != _gen || !ref.mounted) return;
      state = PostsState(items: state.items, cursor: state.cursor, loading: false, done: state.done, error: e);
    }
  }

  Future<void> loadMore() async {
    if (state.loading || state.loadingMore || state.done || state.cursor == null) return;
    final gen = _gen;
    state = PostsState(items: state.items, cursor: state.cursor, loading: false, loadingMore: true);
    try {
      final page = await _fetch(state.cursor);
      if (gen != _gen || !ref.mounted) return;
      state = PostsState(items: [...state.items, ...page.data], cursor: page.nextCursor, loading: false, done: !page.hasMore);
    } catch (e) {
      if (gen != _gen || !ref.mounted) return;
      state = PostsState(items: state.items, cursor: state.cursor, loading: false, error: e);
    }
  }

  void prepend(Post p) => state = PostsState(items: [p, ...state.items], cursor: state.cursor, loading: false, done: state.done);
}

final postsProvider = NotifierProvider.autoDispose.family<PostsController, PostsState, String>(PostsController.new);

class PostOverrides extends Notifier<Map<String, Post?>> {
  @override
  Map<String, Post?> build() => const {};

  void put(Post p) => state = {...state, p.id: p};
  void remove(String id) => state = {...state, id: null};
}

final postOverridesProvider = NotifierProvider<PostOverrides, Map<String, Post?>>(PostOverrides.new);

final postProvider = FutureProvider.autoDispose.family<Post, String>((ref, id) {
  ref.watch(currentUserIdProvider);
  return ref.watch(socialRepositoryProvider).post(id);
});

List<MembershipPage> postablePages(AppSession? s) => [
  for (final p in s?.activeBrand?.pages ?? const <MembershipPage>[])
    if (p.role == 'owner' || p.role == 'editor') p,
];
