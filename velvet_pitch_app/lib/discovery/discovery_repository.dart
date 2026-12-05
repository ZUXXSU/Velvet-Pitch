import '../core/models/models.dart';
import '../core/network/api_client.dart';
import 'discovery_models.dart';

DJson _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<dynamic> _l(dynamic v) => v is List ? v : const [];

abstract interface class DiscoveryRepository {
  Future<Map<String, MatchScore>> campaignMatches(List<String> ids);
  Future<MatchScore> campaignMatch(String id);
  Future<Map<String, MatchScore>> applicantMatches(String campaignId);
  Future<List<CreatorHit>> searchCreators(Map<String, dynamic> filters);
  Future<List<SavedSearch>> savedSearches();
  Future<SavedSearch> createSavedSearch(String kind, String name, Map<String, dynamic> filters);
  Future<SavedSearch> updateSavedSearch(String id, {String? name, bool? alerts});
  Future<void> deleteSavedSearch(String id);
  Future<(String, List<FeedItem>, List<CreatorHit>)> savedSearchResults(String id);
  Future<RateSuggestions> rateSuggestions();
  Future<List<CreatorRateItem>> rates();
  Future<List<CreatorRateItem>> saveRates(List<CreatorRateItem> items);
  Future<TrustSummary> trust(String kind, String key);
  Future<List<ShowcaseEntry>> showcase(String kind, String key);
  Future<List<ShowcaseEntry>> myShowcase();
  Future<void> toggleShowcase(String applicationId, bool hidden);
}

class HttpDiscoveryRepository implements DiscoveryRepository {
  HttpDiscoveryRepository(this._api);
  final ApiClient _api;

  Map<String, MatchScore> _map(dynamic v) => {for (final e in _o(_o(v)['data']).entries) e.key: MatchScore.fromJson(_o(e.value))};

  @override
  Future<Map<String, MatchScore>> campaignMatches(List<String> ids) async =>
      ids.isEmpty ? {} : _map(await _api.post('/match/campaigns', body: {'campaignIds': ids.take(50).toList()}));

  @override
  Future<MatchScore> campaignMatch(String id) async => MatchScore.fromJson(_o(await _api.get('/match/campaigns/$id')));

  @override
  Future<Map<String, MatchScore>> applicantMatches(String campaignId) async => _map(await _api.get('/brand/campaigns/$campaignId/matches'));

  @override
  Future<List<CreatorHit>> searchCreators(Map<String, dynamic> filters) async {
    final q = <String, dynamic>{'type': 'creators', 'limit': 40, 'q': '', ...filters}..removeWhere((_, v) => v == null || v == '');
    q['q'] ??= '';
    final v = _o(await _api.get('/search', query: q));
    return [for (final c in _l(v['creators'])) CreatorHit.fromJson(_o(c))];
  }

  @override
  Future<List<SavedSearch>> savedSearches() async => [for (final s in _l(_o(await _api.get('/saved-searches'))['data'])) SavedSearch.fromJson(_o(s))];

  @override
  Future<SavedSearch> createSavedSearch(String kind, String name, Map<String, dynamic> filters) async =>
      SavedSearch.fromJson(_o(await _api.post('/saved-searches', body: {'kind': kind, 'name': name, 'filters': filters, 'alerts': true})));

  @override
  Future<SavedSearch> updateSavedSearch(String id, {String? name, bool? alerts}) async =>
      SavedSearch.fromJson(_o(await _api.patch('/saved-searches/$id', body: {if (name != null) 'name': name, if (alerts != null) 'alerts': alerts})));

  @override
  Future<void> deleteSavedSearch(String id) async => _api.delete('/saved-searches/$id');

  @override
  Future<(String, List<FeedItem>, List<CreatorHit>)> savedSearchResults(String id) async {
    final v = _o(await _api.get('/saved-searches/$id/results'));
    final kind = '${v['kind']}';
    final data = _l(v['data']);
    if (kind == 'campaigns') return (kind, [for (final d in data) FeedItem.fromJson(_o(d))], const <CreatorHit>[]);
    return (kind, const <FeedItem>[], [for (final d in data) CreatorHit.fromJson(_o(d))]);
  }

  @override
  Future<RateSuggestions> rateSuggestions() async => RateSuggestions.fromJson(_o(await _api.get('/creator/rate-card/suggestions')));

  @override
  Future<List<CreatorRateItem>> rates() async => [for (final r in _l(_o(await _api.get('/creator/rate-card'))['data'])) CreatorRateItem.fromJson(_o(r))];

  @override
  Future<List<CreatorRateItem>> saveRates(List<CreatorRateItem> items) async =>
      [for (final r in _l(_o(await _api.put('/creator/rate-card', body: {'items': [for (final i in items) i.toJson()]}))['data'])) CreatorRateItem.fromJson(_o(r))];

  @override
  Future<TrustSummary> trust(String kind, String key) async => TrustSummary.fromJson(_o(await _api.get('/trust/$kind/${Uri.encodeComponent(key)}', auth: false)));

  @override
  Future<List<ShowcaseEntry>> showcase(String kind, String key) async =>
      [for (final s in _l(_o(await _api.get('/showcase/$kind/${Uri.encodeComponent(key)}', auth: false))['data'])) ShowcaseEntry.fromJson(_o(s))];

  @override
  Future<List<ShowcaseEntry>> myShowcase() async => [for (final s in _l(_o(await _api.get('/showcase/mine'))['data'])) ShowcaseEntry.fromJson(_o(s))];

  @override
  Future<void> toggleShowcase(String applicationId, bool hidden) async => _api.put('/showcase/$applicationId', body: {'hidden': hidden});
}

class MockDiscoveryRepository implements DiscoveryRepository {
  final List<SavedSearch> _saved = [
    const SavedSearch(id: 's1', kind: 'campaigns', name: 'Beauty paid collabs', filters: {'category': 'beauty', 'type': 'paid'}, alerts: true, newCount: 2),
  ];
  final Map<String, bool> _hidden = {};
  List<CreatorRateItem> _rates = const [CreatorRateItem(deliverable: 'reel', minPaise: 800000)];

  MatchScore _m(String id) {
    final s = 55 + id.hashCode.abs() % 45;
    return MatchScore(score: s, label: s >= 85 ? 'great' : s >= 70 ? 'good' : 'fair', reasons: [
      const MatchReason(key: 'category', label: 'Your niche is exactly what they want', points: 30, max: 30, ok: true),
      const MatchReason(key: 'city', label: 'Open to every city', points: 15, max: 15, ok: true),
      MatchReason(key: 'followers', label: 'Follower range fits', points: s >= 75 ? 20 : 10, max: 20, ok: s >= 75),
      const MatchReason(key: 'engagement', label: 'Strong engagement', points: 12, max: 15, ok: true),
      const MatchReason(key: 'rating', label: 'Rated 4.6/5 by brands', points: 9, max: 10, ok: true),
      const MatchReason(key: 'completion', label: '100% of collabs completed', points: 10, max: 10, ok: true),
    ]);
  }

  @override
  Future<Map<String, MatchScore>> campaignMatches(List<String> ids) async => {for (final i in ids) i: _m(i)};
  @override
  Future<MatchScore> campaignMatch(String id) async => _m(id);
  @override
  Future<Map<String, MatchScore>> applicantMatches(String campaignId) async => {};
  @override
  Future<List<CreatorHit>> searchCreators(Map<String, dynamic> filters) async => const [
    CreatorHit(id: 'c1', handle: 'aanya.glow', name: 'Aanya Kapoor', category: 'beauty', tier: 'micro', city: 'Mumbai', followers: 42000, engagementRate: 5.4, verified: true, priceFromPaise: 600000, trustScore: 88),
  ];
  @override
  Future<List<SavedSearch>> savedSearches() async => List.of(_saved);
  @override
  Future<SavedSearch> createSavedSearch(String kind, String name, Map<String, dynamic> filters) async {
    final s = SavedSearch(id: 's${_saved.length + 1}', kind: kind, name: name, filters: filters, alerts: true, newCount: 0);
    _saved.insert(0, s);
    return s;
  }

  @override
  Future<SavedSearch> updateSavedSearch(String id, {String? name, bool? alerts}) async {
    final i = _saved.indexWhere((s) => s.id == id);
    _saved[i] = _saved[i].copyWith(alerts: alerts);
    return _saved[i];
  }

  @override
  Future<void> deleteSavedSearch(String id) async => _saved.removeWhere((s) => s.id == id);
  @override
  Future<(String, List<FeedItem>, List<CreatorHit>)> savedSearchResults(String id) async => ('creators', const <FeedItem>[], await searchCreators(const {}));
  @override
  Future<RateSuggestions> rateSuggestions() async => const RateSuggestions(band: '10K–50K', engagementRate: 4.2, category: 'beauty', sample: 6, items: [
    RateSuggestion(deliverable: 'reel', lowPaise: 600000, midPaise: 800000, highPaise: 1050000),
    RateSuggestion(deliverable: 'post', lowPaise: 350000, midPaise: 500000, highPaise: 650000),
    RateSuggestion(deliverable: 'story', lowPaise: 200000, midPaise: 300000, highPaise: 350000),
  ]);
  @override
  Future<List<CreatorRateItem>> rates() async => _rates;
  @override
  Future<List<CreatorRateItem>> saveRates(List<CreatorRateItem> items) async => _rates = items;
  @override
  Future<TrustSummary> trust(String kind, String key) async => const TrustSummary(score: 86, band: 'excellent', ratingAverage: 4.6, ratingCount: 12, completedCollabs: 9, breakdown: [
    TrustBreakdownItem(key: 'quality', label: 'Content quality', value: 4.7, unit: 'stars'),
    TrustBreakdownItem(key: 'timeliness', label: 'On-time delivery', value: 4.4, unit: 'stars'),
    TrustBreakdownItem(key: 'completionRate', label: 'Completion rate', value: 92, unit: 'pct'),
    TrustBreakdownItem(key: 'verified', label: 'Verified', value: 1, unit: 'bool'),
  ]);
  @override
  Future<List<ShowcaseEntry>> showcase(String kind, String key) async => [
    ShowcaseEntry(applicationId: 'a1', campaignTitle: 'Monsoon glow launch', brandName: 'Kaya Cosmetics', creatorName: 'Aanya Kapoor', creatorHandle: 'aanya.glow', completedAt: DateTime(2026, 10, 2), reach: 84000, engagement: 6100),
  ];
  @override
  Future<List<ShowcaseEntry>> myShowcase() async => [
    for (final e in await showcase('mine', ''))
      ShowcaseEntry(applicationId: e.applicationId, campaignTitle: e.campaignTitle, brandName: e.brandName, creatorName: e.creatorName, creatorHandle: e.creatorHandle, reach: e.reach, engagement: e.engagement, hidden: _hidden[e.applicationId] ?? false),
  ];
  @override
  Future<void> toggleShowcase(String applicationId, bool hidden) async => _hidden[applicationId] = hidden;
}
