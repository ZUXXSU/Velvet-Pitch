import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/env.dart';
import '../models/models.dart';
import '../network/api_client.dart';
import '../network/api_exception.dart';
import '../providers/repository_providers.dart';
import '../providers/session_controller.dart';
import 'mock/mock_db.dart';
import 'mock/mock_trust_repository.dart';

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

String normalizeHandle(String h) => h.trim().replaceFirst(RegExp(r'^@'), '').toLowerCase();

class PublicSocial {
  final String platform;
  final String handle;
  final String url;
  final int followers;
  const PublicSocial({required this.platform, required this.handle, this.url = '', this.followers = 0});
  factory PublicSocial.fromJson(Json j) =>
      PublicSocial(platform: jStr(j, 'platform'), handle: jStr(j, 'handle'), url: jStr(j, 'url'), followers: jInt(j, 'followers'));
}

class RecentCollab {
  final String campaignTitle;
  final String brandName;
  final String? brandPageSlug;
  final DateTime? completedAt;
  const RecentCollab({required this.campaignTitle, required this.brandName, this.brandPageSlug, this.completedAt});
  factory RecentCollab.fromJson(Json j) => RecentCollab(
    campaignTitle: jStr(j, 'campaignTitle'),
    brandName: jStr(j, 'brandName'),
    brandPageSlug: jStrN(j, 'brandPageSlug'),
    completedAt: jDate(j, 'completedAt'),
  );
}

class PublicCreatorProfile {
  final String id;
  final String handle;
  final String name;
  final String? avatarUrl;
  final String? coverUrl;
  final String bio;
  final String category;
  final String city;
  final String tier;
  final bool verified;
  final List<String> badges;
  final int followers;
  final double engagementRate;
  final int avgViews;
  final List<PublicSocial> socials;
  final double? ratingAvg;
  final int ratingCount;
  final List<PortfolioItem> portfolio;
  final List<RecentCollab> recentCollabs;
  final bool isSelf;

  const PublicCreatorProfile({
    required this.id,
    required this.handle,
    required this.name,
    this.avatarUrl,
    this.coverUrl,
    this.bio = '',
    this.category = '',
    this.city = '',
    this.tier = 'nano',
    this.verified = false,
    this.badges = const [],
    this.followers = 0,
    this.engagementRate = 0,
    this.avgViews = 0,
    this.socials = const [],
    this.ratingAvg,
    this.ratingCount = 0,
    this.portfolio = const [],
    this.recentCollabs = const [],
    this.isSelf = false,
  });

  factory PublicCreatorProfile.fromJson(Json j) {
    final stats = jObj(j, 'stats') ?? const {};
    final rating = jObj(j, 'rating') ?? const {};
    final viewer = jObj(j, 'viewer') ?? const {};
    return PublicCreatorProfile(
      id: jStr(j, 'id'),
      handle: normalizeHandle(jStr(j, 'handle')),
      name: jStr(j, 'name', 'Creator'),
      avatarUrl: jStrN(j, 'avatarUrl'),
      coverUrl: jStrN(j, 'coverUrl'),
      bio: jStr(j, 'bio'),
      category: jStr(j, 'category'),
      city: jStr(j, 'city'),
      tier: jStr(j, 'tier', 'nano'),
      verified: jBool(j, 'verified'),
      badges: jStrList(j, 'badges'),
      followers: jInt(stats, 'followers'),
      engagementRate: jDouble(stats, 'engagementRate'),
      avgViews: jInt(stats, 'avgViews'),
      socials: jList(j, 'socials', PublicSocial.fromJson),
      ratingAvg: jDoubleN(rating, 'avg'),
      ratingCount: jInt(rating, 'count'),
      portfolio: jList(j, 'portfolio', PortfolioItem.fromJson),
      recentCollabs: jList(j, 'recentCollabs', RecentCollab.fromJson),
      isSelf: jBool(viewer, 'isSelf'),
    );
  }
}

class ShareLink {
  final String url;
  final String title;
  final String? image;
  const ShareLink({required this.url, required this.title, this.image});
  factory ShareLink.fromJson(Json j) => ShareLink(url: jStr(j, 'url'), title: jStr(j, 'title'), image: jStrN(j, 'image'));
}

String fallbackShareUrl(String kind, String id) => switch (kind) {
  'creator' => '${Env.webBaseUrl}/c/?handle=${Uri.encodeQueryComponent(normalizeHandle(id))}',
  'campaign' => '${Env.webBaseUrl}/campaigns/?id=${Uri.encodeQueryComponent(id)}',
  _ => '${Env.webBaseUrl}/p/?slug=${Uri.encodeQueryComponent(id)}',
};

abstract interface class PublicCreatorRepository {
  Future<PublicCreatorProfile> profile(String handle);
  Future<CursorList<Review>> reviews(String handle, {String? cursor, int limit = 20});
  Future<ShareLink> share(String kind, String id);
  Future<void> blockCreator(String creatorId, {String? reason});
}

class HttpPublicCreatorRepository implements PublicCreatorRepository {
  HttpPublicCreatorRepository(this._api);
  final ApiClient _api;

  @override
  Future<PublicCreatorProfile> profile(String handle) async =>
      PublicCreatorProfile.fromJson(_o(await _api.get('/creators/public/${Uri.encodeComponent(normalizeHandle(handle))}')));

  @override
  Future<CursorList<Review>> reviews(String handle, {String? cursor, int limit = 20}) async => CursorList.fromJson(
    _o(
      await _api.get(
        '/creators/public/${Uri.encodeComponent(normalizeHandle(handle))}/reviews',
        query: compact({'cursor': cursor, 'limit': limit}),
      ),
    ),
    Review.fromJson,
  );

  @override
  Future<ShareLink> share(String kind, String id) async {
    try {
      final link = ShareLink.fromJson(_o(await _api.get('/share/$kind/${Uri.encodeComponent(id)}')));
      if (link.url.isNotEmpty) return link;
    } on ApiException catch (_) {}
    return ShareLink(url: fallbackShareUrl(kind, id), title: 'Velvet Pitch');
  }

  @override
  Future<void> blockCreator(String creatorId, {String? reason}) async =>
      _api.post('/brand/blocked-creators', body: compact({'creatorId': creatorId, 'reason': reason}));
}

class MockPublicCreatorRepository implements PublicCreatorRepository {
  final Set<String> blocked = {};

  CreatorProfile? _find(String handle) {
    final h = normalizeHandle(handle);
    for (final c in MockDb.I.creators.values) {
      if (normalizeHandle(c.handle) == h || c.id == handle) return c;
    }
    return null;
  }

  @override
  Future<PublicCreatorProfile> profile(String handle) async {
    await MockDb.I.ready;
    await MockDb.latency();
    final c = _find(handle);
    if (c == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Creator not found.');
    final reviews = (await MockTrustRepository().creatorReviews(c.id)).data;
    final items = [...(MockDb.I.portfolio[c.id] ?? c.portfolio ?? const <PortfolioItem>[])]..sort((a, b) => a.position.compareTo(b.position));
    final done = MockDb.I.applications.values.where((a) => a.creator?.id == c.id && a.status == 'completed').take(5);
    return PublicCreatorProfile(
      id: c.id,
      handle: normalizeHandle(c.handle),
      name: c.name,
      avatarUrl: c.avatarUrl,
      coverUrl: c.coverUrl,
      bio: c.bio ?? '',
      category: c.category,
      city: c.city,
      tier: c.tier,
      verified: c.trustScore >= 80,
      badges: [if (c.premium) 'premium', if (c.trustScore >= 90) 'trusted'],
      followers: c.followers,
      engagementRate: c.engagementRate,
      avgViews: c.avgViews,
      socials: [
        for (final s in c.socials.where((s) => s.connected))
          PublicSocial(
            platform: s.platform,
            handle: s.username,
            url: 'https://${s.platform}.com/${s.username.replaceFirst('@', '')}',
            followers: s.followers ?? 0,
          ),
      ],
      ratingAvg: reviews.isEmpty ? null : reviews.map((r) => r.overall).reduce((a, b) => a + b) / reviews.length,
      ratingCount: reviews.length,
      portfolio: items,
      recentCollabs: [
        for (final a in done)
          RecentCollab(campaignTitle: a.campaign.title, brandName: a.campaign.brand.name, completedAt: a.appliedAt),
        if (done.isEmpty)
          for (final p in items.take(3)) RecentCollab(campaignTitle: p.title, brandName: p.brandName),
      ],
      isSelf: c.id == MockDb.I.creatorId,
    );
  }

  @override
  Future<CursorList<Review>> reviews(String handle, {String? cursor, int limit = 20}) async {
    await MockDb.I.ready;
    final c = _find(handle);
    if (c == null) return const CursorList(data: []);
    return MockTrustRepository().creatorReviews(c.id);
  }

  @override
  Future<ShareLink> share(String kind, String id) async {
    await MockDb.latency(80);
    return ShareLink(url: fallbackShareUrl(kind, id), title: 'Velvet Pitch');
  }

  @override
  Future<void> blockCreator(String creatorId, {String? reason}) async {
    await MockDb.latency(150);
    blocked.add(creatorId);
  }
}

final publicCreatorRepositoryProvider = Provider<PublicCreatorRepository>(
  (ref) => ref.watch(useMockProvider) ? MockPublicCreatorRepository() : HttpPublicCreatorRepository(ref.watch(apiClientProvider)),
);

final publicCreatorProvider = FutureProvider.autoDispose.family<PublicCreatorProfile, String>((ref, handle) {
  ref.watch(currentUserIdProvider);
  return ref.watch(publicCreatorRepositoryProvider).profile(handle);
});

final publicCreatorReviewsProvider = FutureProvider.autoDispose.family<List<Review>, String>((ref, handle) async {
  ref.watch(currentUserIdProvider);
  return (await ref.watch(publicCreatorRepositoryProvider).reviews(handle)).data;
});
