import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/models/json.dart';
import '../core/models/pages.dart';
import '../core/network/api_client.dart';
import '../core/providers/repository_providers.dart';
import '../core/providers/session_controller.dart';

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
String _h(String h) => Uri.encodeComponent(h.trim().replaceFirst(RegExp(r'^@'), '').toLowerCase());

class NetworkActor {
  final String kind;
  final String id;
  final String? handle;
  final String? slug;
  final String name;
  final String? avatarUrl;
  final bool verified;
  final String category;
  final String? city;
  final int rank;
  final int newFollowers;
  final int followers;
  const NetworkActor({
    required this.kind,
    required this.id,
    this.handle,
    this.slug,
    required this.name,
    this.avatarUrl,
    this.verified = false,
    this.category = '',
    this.city,
    this.rank = 0,
    this.newFollowers = 0,
    this.followers = 0,
  });
  bool get isPage => kind == 'page';
  factory NetworkActor.fromJson(Json j) => NetworkActor(
    kind: jStr(j, 'kind', 'creator'),
    id: jStr(j, 'id'),
    handle: jStrN(j, 'handle'),
    slug: jStrN(j, 'slug'),
    name: jStr(j, 'name'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    verified: jBool(j, 'verified'),
    category: jStr(j, 'category'),
    city: jStrN(j, 'city'),
    rank: jInt(j, 'rank'),
    newFollowers: jInt(j, 'newFollowers'),
    followers: jInt(j, 'followers', jInt(j, 'followersCount')),
  );
}

class CreatorNetwork {
  final int followersCount;
  final int followingCount;
  final bool following;
  final bool isSelf;
  final bool canFollow;
  const CreatorNetwork({this.followersCount = 0, this.followingCount = 0, this.following = false, this.isSelf = false, this.canFollow = false});
  factory CreatorNetwork.fromJson(Json j) => CreatorNetwork(
    followersCount: jInt(j, 'followersCount'),
    followingCount: jInt(j, 'followingCount'),
    following: jBool(j, 'following'),
    isSelf: jBool(j, 'isSelf'),
    canFollow: jBool(j, 'canFollow'),
  );
  CreatorNetwork copyWith({bool? following, int? followersCount}) => CreatorNetwork(
    followersCount: followersCount ?? this.followersCount,
    followingCount: followingCount,
    following: following ?? this.following,
    isSelf: isSelf,
    canFollow: canFollow,
  );
}

class StoryLink {
  final String type;
  final String id;
  final String label;
  final String? slug;
  const StoryLink({required this.type, required this.id, required this.label, this.slug});
  factory StoryLink.fromJson(Json j) => StoryLink(type: jStr(j, 'type'), id: jStr(j, 'id'), label: jStr(j, 'label'), slug: jStrN(j, 'slug'));
}

class Story {
  final String id;
  final NetworkActor author;
  final String mediaUrl;
  final bool isVideo;
  final int durationMs;
  final String? caption;
  final StoryLink? link;
  final DateTime? createdAt;
  final bool seen;
  final int? viewsCount;
  const Story({
    required this.id,
    required this.author,
    required this.mediaUrl,
    this.isVideo = false,
    this.durationMs = 5000,
    this.caption,
    this.link,
    this.createdAt,
    this.seen = false,
    this.viewsCount,
  });
  factory Story.fromJson(Json j) {
    final link = jObj(j, 'link');
    return Story(
      id: jStr(j, 'id'),
      author: NetworkActor.fromJson(jObj(j, 'author') ?? const {}),
      mediaUrl: jStr(j, 'mediaUrl'),
      isVideo: jStr(j, 'mediaType') == 'video',
      durationMs: jInt(j, 'durationMs', 5000),
      caption: jStrN(j, 'caption'),
      link: link == null ? null : StoryLink.fromJson(link),
      createdAt: jDate(j, 'createdAt'),
      seen: jBool(j, 'seen'),
      viewsCount: j['viewsCount'] == null ? null : jInt(j, 'viewsCount'),
    );
  }
  Story markSeen() => Story(
    id: id,
    author: author,
    mediaUrl: mediaUrl,
    isVideo: isVideo,
    durationMs: durationMs,
    caption: caption,
    link: link,
    createdAt: createdAt,
    seen: true,
    viewsCount: viewsCount,
  );
}

class StoryRing {
  final NetworkActor author;
  final List<Story> stories;
  const StoryRing({required this.author, required this.stories});
  bool get hasUnseen => stories.any((s) => !s.seen);
  factory StoryRing.fromJson(Json j) =>
      StoryRing(author: NetworkActor.fromJson(jObj(j, 'author') ?? const {}), stories: jList(j, 'stories', Story.fromJson));
}

class Highlight {
  final String id;
  final String title;
  final String? coverUrl;
  final List<Story> stories;
  const Highlight({required this.id, required this.title, this.coverUrl, this.stories = const []});
  factory Highlight.fromJson(Json j) =>
      Highlight(id: jStr(j, 'id'), title: jStr(j, 'title'), coverUrl: jStrN(j, 'coverUrl'), stories: jList(j, 'stories', Story.fromJson));
}

class TrendingHashtag {
  final String tag;
  final int posts;
  const TrendingHashtag({required this.tag, this.posts = 0});
}

class Trending {
  final List<NetworkActor> creators;
  final List<NetworkActor> brands;
  final List<TrendingHashtag> hashtags;
  const Trending({this.creators = const [], this.brands = const [], this.hashtags = const []});
  bool get isEmpty => creators.isEmpty && brands.isEmpty && hashtags.isEmpty;
  factory Trending.fromJson(Json j) => Trending(
    creators: jList(j, 'creators', NetworkActor.fromJson),
    brands: jList(j, 'brands', NetworkActor.fromJson),
    hashtags: jList(j, 'hashtags', (h) => TrendingHashtag(tag: jStr(h, 'tag'), posts: jInt(h, 'posts'))),
  );
}

class CityCount {
  final String city;
  final int creators;
  const CityCount(this.city, this.creators);
}

abstract interface class NetworkRepository {
  Future<CreatorNetwork> summary(String handle);
  Future<CreatorNetwork> follow(String handle, bool follow);
  Future<CursorList<NetworkActor>> list(String handle, String which, {String? cursor});
  Future<List<NetworkActor>> similarCreators(String handle);
  Future<List<NetworkActor>> similarPages(String slug);
  Future<List<NetworkActor>> suggestions();
  Future<List<StoryRing>> strip();
  Future<List<Story>> byAuthor(String kind, String key);
  Future<List<Story>> mine({String? pageId});
  Future<Story> create({required String mediaKey, required bool isVideo, String? caption, String? pageId, StoryLink? link});
  Future<List<StoryLink>> searchLinks(String q);
  Future<void> remove(String id);
  Future<void> view(String id);
  Future<(int, List<NetworkActor>)> viewers(String id);
  Future<List<Highlight>> highlights(String kind, String key);
  Future<void> createHighlight(String title, List<String> storyIds, {String? pageId});
  Future<void> deleteHighlight(String id);
  Future<Trending> trending({int limit = 10});
  Future<List<CityCount>> cities();
  Future<List<NetworkActor>> city(String city);
}

class HttpNetworkRepository implements NetworkRepository {
  final ApiClient _api;
  HttpNetworkRepository(this._api);

  List<T> _data<T>(dynamic r, T Function(Json) f) => jList(_o(r), 'data', f);

  @override
  Future<CreatorNetwork> summary(String handle) async => CreatorNetwork.fromJson(_o(await _api.get('/creators/public/${_h(handle)}/network')));

  @override
  Future<CreatorNetwork> follow(String handle, bool follow) async {
    final r = _o(follow ? await _api.post('/creators/${_h(handle)}/follow') : await _api.delete('/creators/${_h(handle)}/follow'));
    return CreatorNetwork(followersCount: jInt(r, 'followersCount'), following: jBool(r, 'following'), canFollow: true);
  }

  @override
  Future<CursorList<NetworkActor>> list(String handle, String which, {String? cursor}) async => CursorList.fromJson(
    _o(await _api.get('/creators/public/${_h(handle)}/$which', query: {'cursor': ?cursor, 'limit': 30})),
    NetworkActor.fromJson,
  );

  @override
  Future<List<NetworkActor>> similarCreators(String handle) async => _data(await _api.get('/creators/public/${_h(handle)}/similar'), NetworkActor.fromJson);

  @override
  Future<List<NetworkActor>> similarPages(String slug) async => _data(await _api.get('/pages/${Uri.encodeComponent(slug)}/similar'), NetworkActor.fromJson);

  @override
  Future<List<NetworkActor>> suggestions() async {
    final r = _o(await _api.get('/network/suggestions'));
    return [...jList(r, 'creators', NetworkActor.fromJson).take(6), ...jList(r, 'pages', NetworkActor.fromJson).take(4)];
  }

  @override
  Future<List<StoryRing>> strip() async => _data(await _api.get('/stories/strip'), StoryRing.fromJson);

  @override
  Future<List<Story>> byAuthor(String kind, String key) async => _data(await _api.get('/stories/author/$kind/${Uri.encodeComponent(key)}'), Story.fromJson);

  @override
  Future<List<Story>> mine({String? pageId}) async => _data(await _api.get('/stories/mine', query: {'pageId': ?pageId}), Story.fromJson);

  @override
  Future<List<StoryLink>> searchLinks(String q) async {
    final r = _o(await _api.get('/search', query: {'q': q, 'type': 'all', 'limit': 5}));
    return [
      ...jList(r, 'campaigns', (j) => StoryLink(type: 'campaign', id: jStr(j, 'id'), label: jStr(j, 'title'))),
      ...jList(r, 'pages', (j) => StoryLink(type: 'page', id: jStr(j, 'id'), label: jStr(j, 'name'), slug: jStrN(j, 'slug'))),
    ];
  }

  @override
  Future<Story> create({required String mediaKey, required bool isVideo, String? caption, String? pageId, StoryLink? link}) async => Story.fromJson(
    _o(
      await _api.post(
        '/stories',
        body: {'mediaKey': mediaKey, 'mediaType': isVideo ? 'video' : 'image', if (caption != null && caption.isNotEmpty) 'caption': caption, 'pageId': ?pageId, if (link != null) 'link': {'type': link.type, 'id': link.id}},
      ),
    ),
  );

  @override
  Future<void> remove(String id) async => _api.delete('/stories/$id');

  @override
  Future<void> view(String id) async => _api.post('/stories/$id/view');

  @override
  Future<(int, List<NetworkActor>)> viewers(String id) async {
    final r = _o(await _api.get('/stories/$id/viewers', query: {'limit': 50}));
    return (jInt(r, 'count'), jList(r, 'data', NetworkActor.fromJson));
  }

  @override
  Future<List<Highlight>> highlights(String kind, String key) async => _data(await _api.get('/highlights/$kind/${Uri.encodeComponent(key)}'), Highlight.fromJson);

  @override
  Future<void> createHighlight(String title, List<String> storyIds, {String? pageId}) async =>
      _api.post('/highlights', body: {'title': title, 'storyIds': storyIds, 'pageId': ?pageId});

  @override
  Future<void> deleteHighlight(String id) async => _api.delete('/highlights/$id');

  @override
  Future<Trending> trending({int limit = 10}) async => Trending.fromJson(_o(await _api.get('/trending', query: {'limit': limit})));

  @override
  Future<List<CityCount>> cities() async => _data(await _api.get('/trending/cities'), (j) => CityCount(jStr(j, 'city'), jInt(j, 'creators')));

  @override
  Future<List<NetworkActor>> city(String city) async => _data(await _api.get('/trending/city/${Uri.encodeComponent(city)}', query: {'limit': 20}), NetworkActor.fromJson);
}

class MockNetworkRepository implements NetworkRepository {
  static final Map<String, bool> _follows = {};
  static final Set<String> _seen = {};

  static const _people = [
    NetworkActor(kind: 'creator', id: 'm-c1', handle: 'aisha.styles', name: 'Aisha Kapoor', category: 'fashion', city: 'Mumbai', verified: true, followers: 182000, rank: 1, newFollowers: 42),
    NetworkActor(kind: 'creator', id: 'm-c2', handle: 'rohan.eats', name: 'Rohan Mehta', category: 'food', city: 'Delhi', followers: 96000, rank: 2, newFollowers: 31),
    NetworkActor(kind: 'creator', id: 'm-c3', handle: 'meera.glow', name: 'Meera Iyer', category: 'beauty', city: 'Bengaluru', followers: 71000, rank: 3, newFollowers: 18),
    NetworkActor(kind: 'creator', id: 'm-c4', handle: 'kabir.fit', name: 'Kabir Singh', category: 'fitness', city: 'Mumbai', followers: 54000, rank: 4, newFollowers: 9),
  ];
  static const _brands = [
    NetworkActor(kind: 'page', id: 'm-p1', slug: 'glow-co', name: 'Glow Co', category: 'beauty', verified: true, followers: 12400, rank: 1, newFollowers: 120),
    NetworkActor(kind: 'page', id: 'm-p2', slug: 'urban-threads', name: 'Urban Threads', category: 'fashion', followers: 8800, rank: 2, newFollowers: 64),
  ];

  List<Story> _storiesFor(NetworkActor a, int n) => [
    for (var i = 0; i < n; i++)
      Story(
        id: '${a.id}-s$i',
        author: a,
        mediaUrl: 'assets/images/defaults/cover_creator.png',
        caption: i == 0 ? 'Behind the scenes today' : null,
        createdAt: DateTime.now().subtract(Duration(hours: i + 1)),
        seen: _seen.contains('${a.id}-s$i'),
        link: a.isPage && i == 0 ? const StoryLink(type: 'page', id: 'm-p1', label: 'Glow Co', slug: 'glow-co') : null,
      ),
  ];

  @override
  Future<CreatorNetwork> summary(String handle) async =>
      CreatorNetwork(followersCount: 128 + ((_follows[handle] ?? false) ? 1 : 0), followingCount: 64, following: _follows[handle] ?? false, canFollow: true);

  @override
  Future<CreatorNetwork> follow(String handle, bool follow) async {
    _follows[handle] = follow;
    return summary(handle);
  }

  @override
  Future<CursorList<NetworkActor>> list(String handle, String which, {String? cursor}) async =>
      CursorList(data: which == 'followers' ? _people : [..._people.take(2), ..._brands]);

  @override
  Future<List<NetworkActor>> similarCreators(String handle) async => _people.where((p) => p.handle != handle).toList();

  @override
  Future<List<NetworkActor>> similarPages(String slug) async => _brands.where((p) => p.slug != slug).toList();

  @override
  Future<List<NetworkActor>> suggestions() async => [..._people, ..._brands];

  @override
  Future<List<StoryRing>> strip() async => [
    for (final a in [..._brands.take(1), ..._people]) StoryRing(author: a, stories: _storiesFor(a, a.isPage ? 2 : 1)),
  ];

  @override
  Future<List<Story>> byAuthor(String kind, String key) async {
    final a = [..._people, ..._brands].where((x) => x.handle == key || x.slug == key).firstOrNull;
    return a == null ? const [] : _storiesFor(a, 2);
  }

  @override
  Future<List<Story>> mine({String? pageId}) async => _storiesFor(_people.first, 3);

  @override
  Future<List<StoryLink>> searchLinks(String q) async => const [
    StoryLink(type: 'page', id: 'm-p1', label: 'Glow Co', slug: 'glow-co'),
    StoryLink(type: 'campaign', id: 'm-camp1', label: 'Summer glow reels'),
  ];

  @override
  Future<Story> create({required String mediaKey, required bool isVideo, String? caption, String? pageId, StoryLink? link}) async =>
      Story(id: 'new', author: _people.first, mediaUrl: 'assets/images/defaults/cover_creator.png', caption: caption, viewsCount: 0);

  @override
  Future<void> remove(String id) async {}

  @override
  Future<void> view(String id) async => _seen.add(id);

  @override
  Future<(int, List<NetworkActor>)> viewers(String id) async => (_people.length, _people);

  @override
  Future<List<Highlight>> highlights(String kind, String key) async {
    final a = kind == 'page' ? _brands.first : _people.first;
    return [Highlight(id: 'h1', title: kind == 'page' ? 'Launches' : 'Collabs', stories: _storiesFor(a, 2))];
  }

  @override
  Future<void> createHighlight(String title, List<String> storyIds, {String? pageId}) async {}

  @override
  Future<void> deleteHighlight(String id) async {}

  @override
  Future<Trending> trending({int limit = 10}) async => const Trending(
    creators: _people,
    brands: _brands,
    hashtags: [TrendingHashtag(tag: 'ootd', posts: 320), TrendingHashtag(tag: 'skincare', posts: 210), TrendingHashtag(tag: 'foodie', posts: 180)],
  );

  @override
  Future<List<CityCount>> cities() async => const [CityCount('Mumbai', 2), CityCount('Delhi', 1), CityCount('Bengaluru', 1)];

  @override
  Future<List<NetworkActor>> city(String city) async => _people.where((p) => p.city == city).toList();
}

final networkRepositoryProvider = Provider<NetworkRepository>(
  (ref) => ref.watch(useMockProvider) ? MockNetworkRepository() : HttpNetworkRepository(ref.watch(apiClientProvider)),
);

final creatorNetworkProvider = FutureProvider.autoDispose.family<CreatorNetwork, String>((ref, handle) {
  ref.watch(currentUserIdProvider);
  return ref.watch(networkRepositoryProvider).summary(handle);
});

final networkListProvider = FutureProvider.autoDispose.family<List<NetworkActor>, (String, String)>(
  (ref, a) async => (await ref.watch(networkRepositoryProvider).list(a.$1, a.$2)).data,
);

final similarCreatorsProvider = FutureProvider.autoDispose.family<List<NetworkActor>, String>((ref, h) {
  ref.watch(currentUserIdProvider);
  return ref.watch(networkRepositoryProvider).similarCreators(h);
});

final similarPagesProvider = FutureProvider.autoDispose.family<List<NetworkActor>, String>((ref, s) {
  ref.watch(currentUserIdProvider);
  return ref.watch(networkRepositoryProvider).similarPages(s);
});

final suggestionsProvider = FutureProvider.autoDispose<List<NetworkActor>>((ref) {
  final uid = ref.watch(currentUserIdProvider);
  if (uid == null) return Future.value(const []);
  return ref.watch(networkRepositoryProvider).suggestions();
});

final storiesStripProvider = FutureProvider.autoDispose<List<StoryRing>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(networkRepositoryProvider).strip();
});

final authorStoriesProvider = FutureProvider.autoDispose.family<List<Story>, (String, String)>((ref, a) {
  ref.watch(currentUserIdProvider);
  return ref.watch(networkRepositoryProvider).byAuthor(a.$1, a.$2);
});

final highlightsProvider = FutureProvider.autoDispose.family<List<Highlight>, (String, String)>(
  (ref, a) => ref.watch(networkRepositoryProvider).highlights(a.$1, a.$2),
);

final myStoriesProvider = FutureProvider.autoDispose.family<List<Story>, String?>((ref, pageId) => ref.watch(networkRepositoryProvider).mine(pageId: pageId));

final trendingProvider = FutureProvider.autoDispose<Trending>((ref) => ref.watch(networkRepositoryProvider).trending());

final trendingCitiesProvider = FutureProvider.autoDispose<List<CityCount>>((ref) => ref.watch(networkRepositoryProvider).cities());

final cityLeaderboardProvider = FutureProvider.autoDispose.family<List<NetworkActor>, String>((ref, c) => ref.watch(networkRepositoryProvider).city(c));
