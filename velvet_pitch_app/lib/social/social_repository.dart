import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/config/env.dart';
import '../core/models/models.dart';
import '../core/network/api_client.dart';
import '../core/network/api_exception.dart';
import '../core/providers/repository_providers.dart';
import '../core/repositories/mock/mock_db.dart';
import '../core/repositories/mock/mock_pages_repositories.dart';
import '../core/repositories/public_creator_repository.dart';
import 'social_models.dart';

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

abstract interface class SocialRepository {
  Future<CursorList<Post>> feed({String? cursor, int limit = 20});
  Future<CursorList<Post>> posts({String? page, String? creator, String? cursor, int limit = 20});
  Future<Post> post(String id);
  Future<Post> create(PostDraft draft);
  Future<Post> update(String id, {String? text, List<String>? mediaKeys, String? campaignId, bool clearCampaign = false});
  Future<void> delete(String id);
  Future<ReactionResult> react(String id, String type);
  Future<ReactionResult> unreact(String id);
  Future<CursorList<PostComment>> comments(String postId, {String? cursor, int limit = 20});
  Future<CursorList<PostComment>> replies(String commentId, {String? cursor, int limit = 20});
  Future<PostComment> comment(String postId, {required String text, String? parentId, String? asPageId});
  Future<void> deleteComment(String id);
  Future<List<MentionSuggestion>> suggest(String q, {int limit = 6});
  Future<ShareLink> share(String id);
}

class HttpSocialRepository implements SocialRepository {
  HttpSocialRepository(this._api);
  final ApiClient _api;

  CursorList<Post> _posts(dynamic r) => CursorList.fromJson(_o(r), Post.fromJson);
  CursorList<PostComment> _comments(dynamic r) => CursorList.fromJson(_o(r), PostComment.fromJson);

  @override
  Future<CursorList<Post>> feed({String? cursor, int limit = 20}) async =>
      _posts(await _api.get('/posts/feed', query: compact({'cursor': cursor, 'limit': limit})));

  @override
  Future<CursorList<Post>> posts({String? page, String? creator, String? cursor, int limit = 20}) async =>
      _posts(await _api.get('/posts', query: compact({'page': page, 'creator': creator, 'cursor': cursor, 'limit': limit})));

  @override
  Future<Post> post(String id) async => Post.fromJson(_o(await _api.get('/posts/${Uri.encodeComponent(id)}')));

  @override
  Future<Post> create(PostDraft d) async => Post.fromJson(
    _o(
      await _api.post(
        '/posts',
        body: compact({'asPageId': d.asPageId, 'text': d.text, 'mediaKeys': d.mediaKeys.isEmpty ? null : d.mediaKeys, 'campaignId': d.campaignId}),
      ),
    ),
  );

  @override
  Future<Post> update(String id, {String? text, List<String>? mediaKeys, String? campaignId, bool clearCampaign = false}) async =>
      Post.fromJson(
        _o(
          await _api.patch(
            '/posts/${Uri.encodeComponent(id)}',
            body: {
              if (text != null) 'text': text,
              if (mediaKeys != null) 'mediaKeys': mediaKeys,
              if (clearCampaign) 'campaignId': null else if (campaignId != null) 'campaignId': campaignId,
            },
          ),
        ),
      );

  @override
  Future<void> delete(String id) async => _api.delete('/posts/${Uri.encodeComponent(id)}');

  @override
  Future<ReactionResult> react(String id, String type) async =>
      ReactionResult.fromJson(_o(await _api.put('/posts/${Uri.encodeComponent(id)}/reaction', body: {'type': type})));

  @override
  Future<ReactionResult> unreact(String id) async =>
      ReactionResult.fromJson(_o(await _api.delete('/posts/${Uri.encodeComponent(id)}/reaction')));

  @override
  Future<CursorList<PostComment>> comments(String postId, {String? cursor, int limit = 20}) async =>
      _comments(await _api.get('/posts/${Uri.encodeComponent(postId)}/comments', query: compact({'cursor': cursor, 'limit': limit})));

  @override
  Future<CursorList<PostComment>> replies(String commentId, {String? cursor, int limit = 20}) async =>
      _comments(await _api.get('/comments/${Uri.encodeComponent(commentId)}/replies', query: compact({'cursor': cursor, 'limit': limit})));

  @override
  Future<PostComment> comment(String postId, {required String text, String? parentId, String? asPageId}) async => PostComment.fromJson(
    _o(await _api.post('/posts/${Uri.encodeComponent(postId)}/comments', body: compact({'text': text, 'parentId': parentId, 'asPageId': asPageId}))),
  );

  @override
  Future<void> deleteComment(String id) async => _api.delete('/comments/${Uri.encodeComponent(id)}');

  @override
  Future<List<MentionSuggestion>> suggest(String q, {int limit = 6}) async =>
      jList(_o(await _api.get('/mentions/suggest', query: {'q': q, 'limit': limit})), 'data', MentionSuggestion.fromJson);

  @override
  Future<ShareLink> share(String id) async {
    try {
      final link = ShareLink.fromJson(_o(await _api.get('/share/post/${Uri.encodeComponent(id)}')));
      if (link.url.isNotEmpty) return link;
    } on ApiException catch (_) {}
    return ShareLink(url: postShareUrl(id), title: 'Velvet Pitch');
  }
}

String postShareUrl(String id) => '${Env.webBaseUrl}/posts/?id=${Uri.encodeQueryComponent(id)}';

class MockSocialStore {
  MockSocialStore._();
  static final MockSocialStore I = MockSocialStore._();

  final List<Post> posts = [];
  final Map<String, List<PostComment>> comments = {};
  final Map<String, List<PostComment>> replies = {};
  final Map<String, PostAuthor> mediaOwners = {};
  bool _seeded = false;
  int _seq = 100;

  String nextId(String p) => '${p}_${_seq++}';

  Future<void> ready([int ms = 220]) async {
    await MockPagesStore.I.ready(0);
    _seed();
    await MockDb.latency(ms);
  }

  PostAuthor creatorAuthor(CreatorProfile c) => PostAuthor(
    type: 'creator',
    id: c.id,
    key: normalizeHandle(c.handle),
    name: c.name,
    avatarUrl: c.avatarUrl,
    verified: c.trustScore >= 80,
  );

  PostAuthor pageAuthor(BrandPage p) =>
      PostAuthor(type: 'page', id: p.id, key: p.slug, name: p.name, avatarUrl: p.logoUrl, avatarFallback: p.summary.avatarFallback, verified: p.verified);

  bool canEdit(PostAuthor a) {
    if (a.type == 'creator') return a.id == MockDb.I.creatorId;
    final role = MockPagesStore.I.pages[a.id]?.myRole;
    return role == 'owner' || role == 'editor';
  }

  List<Mention> mentionsIn(String text) {
    final out = <Mention>[];
    for (final m in RegExp(r'@([a-z0-9._-]{2,60})', caseSensitive: false).allMatches(text)) {
      final token = m.group(1)!.toLowerCase();
      final c = MockDb.I.creators.values.where((c) => normalizeHandle(c.handle) == token).firstOrNull;
      if (c != null) {
        out.add(Mention(type: 'creator', id: c.id, key: token, name: c.name));
        continue;
      }
      final p = MockPagesStore.I.pages.values.where((p) => p.slug == token).firstOrNull;
      if (p != null) out.add(Mention(type: 'page', id: p.id, key: token, name: p.name));
    }
    return out;
  }

  void _seed() {
    if (_seeded) return;
    _seeded = true;
    final creators = MockDb.I.creators.values.take(4).toList();
    final pages = MockPagesStore.I.pages.values.take(3).toList();
    final camps = MockDb.I.campaigns.values.take(3).toList();
    final now = DateTime.now();
    final texts = [
      'Golden hour shoot wrapped ✨ Loved every frame with this team.',
      'New drop is live! Tell us your favourite shade in the comments 💄',
      'Behind the scenes from last week. Swipe for the bloopers 😂',
      'We are looking for skincare storytellers this month. Apply via the linked campaign!',
      'Three tips for better reels: light, hook, rhythm. Which one do you struggle with?',
      'Thank you for 10k! Celebrating with a giveaway soon 🎉',
    ];
    var i = 0;
    for (final t in texts) {
      final a = i.isEven && creators.isNotEmpty
          ? creatorAuthor(creators[(i ~/ 2) % creators.length])
          : pages.isNotEmpty
          ? pageAuthor(pages[i % pages.length])
          : creatorAuthor(creators.first);
      final mentionText = i == 2 && pages.isNotEmpty ? '$t with @${pages.first.slug}' : (i == 4 && creators.length > 1 ? '$t cc @${normalizeHandle(creators[1].handle)}' : t);
      final c = i == 3 && camps.isNotEmpty ? camps.first : null;
      final id = 'post_${i + 1}';
      posts.add(
        Post(
          id: id,
          author: a,
          text: mentionText,
          media: [for (var k = 0; k < (i % 3); k++) PostMedia(type: 'image', url: c?.coverUrl, key: 'mock/$id/$k.jpg')],
          campaign: c == null ? null : PostCampaign(id: c.id, title: c.title, coverUrl: c.coverUrl),
          mentions: mentionsIn(mentionText),
          counts: PostCounts(reactions: 12 + i * 7, comments: 2, shares: i, byType: {'like': 6 + i, 'heart': 4 + i * 3, 'fire': 2 + i * 3}),
          canEdit: canEdit(a),
          createdAt: now.subtract(Duration(hours: 3 + i * 9)),
        ),
      );
      final first = PostComment(
        id: 'cm_${id}_1',
        postId: id,
        author: creators.isEmpty ? a : creatorAuthor(creators.last),
        text: 'This is stunning! 😍',
        repliesCount: 1,
        canDelete: canEdit(a),
        createdAt: now.subtract(Duration(hours: 2 + i * 9)),
      );
      final reply = PostComment(
        id: 'cm_${id}_2',
        postId: id,
        parentId: first.id,
        author: a,
        text: 'Thank you so much!',
        canDelete: canEdit(a),
        createdAt: now.subtract(Duration(hours: 1 + i * 9)),
      );
      replies[first.id] = [reply];
      comments[id] = [
        first.copyWith(replies: [reply]),
        PostComment(
          id: 'cm_${id}_3',
          postId: id,
          author: pages.isEmpty ? a : pageAuthor(pages.last),
          text: 'Love this energy.',
          canDelete: canEdit(a),
          createdAt: now.subtract(Duration(minutes: 40 + i * 9 * 60)),
        ),
      ];
      i++;
    }
  }
}

CursorList<T> _page<T>(List<T> all, String? cursor, int limit) {
  final start = int.tryParse(cursor ?? '') ?? 0;
  final end = (start + limit).clamp(0, all.length);
  return CursorList(data: all.sublist(start.clamp(0, all.length), end), nextCursor: end < all.length ? '$end' : null, limit: limit);
}

class MockSocialRepository implements SocialRepository {
  final MockSocialStore _s = MockSocialStore.I;

  int _index(String id) {
    final i = _s.posts.indexWhere((p) => p.id == id);
    if (i < 0) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Post not found.');
    return i;
  }

  PostAuthor _actor({String? asPageId}) {
    final page = asPageId == null ? null : MockPagesStore.I.pages[asPageId];
    if (page != null) return _s.pageAuthor(page);
    return _s.creatorAuthor(MockDb.I.me);
  }

  List<PostMedia> _media(List<String> keys) => [
    for (final k in keys) PostMedia(type: RegExp(r'\.(mp4|mov)$', caseSensitive: false).hasMatch(k) ? 'video' : 'image', key: k),
  ];

  @override
  Future<CursorList<Post>> feed({String? cursor, int limit = 20}) async {
    await _s.ready();
    return _page(_s.posts, cursor, limit);
  }

  @override
  Future<CursorList<Post>> posts({String? page, String? creator, String? cursor, int limit = 20}) async {
    await _s.ready();
    final list = _s.posts
        .where((p) => page != null ? p.author.type == 'page' && p.author.key == page : p.author.type == 'creator' && p.author.key == normalizeHandle(creator ?? ''))
        .toList();
    return _page(list, cursor, limit);
  }

  @override
  Future<Post> post(String id) async {
    await _s.ready();
    return _s.posts[_index(id)];
  }

  @override
  Future<Post> create(PostDraft d) async {
    await _s.ready(300);
    if (d.text.trim().isEmpty && d.mediaKeys.isEmpty) throw const ApiException(status: 422, code: 'VALIDATION', message: 'Add text or media.');
    final camp = d.campaignId == null ? null : MockDb.I.campaigns[d.campaignId];
    final a = _actor(asPageId: d.asPageId);
    final p = Post(
      id: _s.nextId('post'),
      author: a,
      text: d.text,
      media: _media(d.mediaKeys),
      campaign: camp == null ? null : PostCampaign(id: camp.id, title: camp.title, coverUrl: camp.coverUrl),
      mentions: _s.mentionsIn(d.text),
      canEdit: true,
      createdAt: DateTime.now(),
    );
    _s.posts.insert(0, p);
    _s.comments[p.id] = [];
    return p;
  }

  @override
  Future<Post> update(String id, {String? text, List<String>? mediaKeys, String? campaignId, bool clearCampaign = false}) async {
    await _s.ready(250);
    final i = _index(id);
    final camp = campaignId == null ? null : MockDb.I.campaigns[campaignId];
    final next = _s.posts[i].copyWith(
      text: text,
      media: mediaKeys == null ? null : _media(mediaKeys),
      campaign: camp == null ? null : PostCampaign(id: camp.id, title: camp.title, coverUrl: camp.coverUrl),
      clearCampaign: clearCampaign,
      editedAt: DateTime.now(),
    );
    _s.posts[i] = next;
    return next;
  }

  @override
  Future<void> delete(String id) async {
    await _s.ready(200);
    _s.posts.removeAt(_index(id));
  }

  ReactionResult _setReaction(String id, String? type) {
    final i = _index(id);
    final p = _s.posts[i];
    final by = Map<String, int>.from(p.counts.byType);
    var total = p.counts.reactions;
    if (p.viewerReaction != null) {
      by[p.viewerReaction!] = ((by[p.viewerReaction!] ?? 1) - 1).clamp(0, 1 << 30);
      total--;
    }
    if (type != null) {
      by[type] = (by[type] ?? 0) + 1;
      total++;
    }
    final counts = p.counts.copyWith(reactions: total.clamp(0, 1 << 30), byType: by);
    _s.posts[i] = p.copyWith(counts: counts, viewerReaction: type, clearReaction: type == null);
    return ReactionResult(reaction: type, counts: counts);
  }

  @override
  Future<ReactionResult> react(String id, String type) async {
    await _s.ready(120);
    return _setReaction(id, type);
  }

  @override
  Future<ReactionResult> unreact(String id) async {
    await _s.ready(120);
    return _setReaction(id, null);
  }

  @override
  Future<CursorList<PostComment>> comments(String postId, {String? cursor, int limit = 20}) async {
    await _s.ready();
    final list = [
      for (final c in _s.comments[postId] ?? const <PostComment>[])
        c.copyWith(replies: (_s.replies[c.id] ?? const <PostComment>[]).take(3).toList(), repliesCount: (_s.replies[c.id] ?? const []).length),
    ];
    return _page(list, cursor, limit);
  }

  @override
  Future<CursorList<PostComment>> replies(String commentId, {String? cursor, int limit = 20}) async {
    await _s.ready();
    return _page(_s.replies[commentId] ?? const <PostComment>[], cursor, limit);
  }

  @override
  Future<PostComment> comment(String postId, {required String text, String? parentId, String? asPageId}) async {
    await _s.ready(200);
    final i = _index(postId);
    final c = PostComment(
      id: _s.nextId('cm'),
      postId: postId,
      parentId: parentId,
      author: _actor(asPageId: asPageId),
      text: text,
      mentions: _s.mentionsIn(text),
      canDelete: true,
      createdAt: DateTime.now(),
    );
    if (parentId == null) {
      (_s.comments[postId] ??= []).add(c);
    } else {
      (_s.replies[parentId] ??= []).add(c);
    }
    _s.posts[i] = _s.posts[i].copyWith(counts: _s.posts[i].counts.copyWith(comments: _s.posts[i].counts.comments + 1));
    return c;
  }

  @override
  Future<void> deleteComment(String id) async {
    await _s.ready(150);
    for (final l in _s.comments.values) {
      l.removeWhere((c) => c.id == id);
    }
    for (final l in _s.replies.values) {
      l.removeWhere((c) => c.id == id);
    }
  }

  @override
  Future<List<MentionSuggestion>> suggest(String q, {int limit = 6}) async {
    await _s.ready(120);
    final t = q.toLowerCase();
    return [
      for (final c in MockDb.I.creators.values)
        if (normalizeHandle(c.handle).startsWith(t) || c.name.toLowerCase().startsWith(t))
          MentionSuggestion(type: 'creator', id: c.id, key: normalizeHandle(c.handle), name: c.name, avatarUrl: c.avatarUrl, verified: c.trustScore >= 80),
      for (final p in MockPagesStore.I.pages.values)
        if (p.slug.startsWith(t) || p.name.toLowerCase().startsWith(t))
          MentionSuggestion(type: 'page', id: p.id, key: p.slug, name: p.name, avatarUrl: p.logoUrl, verified: p.verified),
    ].take(limit).toList();
  }

  @override
  Future<ShareLink> share(String id) async {
    await _s.ready(80);
    final i = _index(id);
    _s.posts[i] = _s.posts[i].copyWith(counts: _s.posts[i].counts.copyWith(shares: _s.posts[i].counts.shares + 1));
    return ShareLink(url: postShareUrl(id), title: 'Post by ${_s.posts[i].author.name}');
  }
}

final socialRepositoryProvider = Provider<SocialRepository>(
  (ref) => ref.watch(useMockProvider) ? MockSocialRepository() : HttpSocialRepository(ref.watch(apiClientProvider)),
);
