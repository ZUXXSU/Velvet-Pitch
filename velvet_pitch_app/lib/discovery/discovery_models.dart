typedef DJson = Map<String, dynamic>;

DJson _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<dynamic> _l(dynamic v) => v is List ? v : const [];
int _i(dynamic v) => v is num ? v.toInt() : int.tryParse('$v') ?? 0;
int? _ni(dynamic v) => v == null ? null : _i(v);
double _d(dynamic v) => v is num ? v.toDouble() : double.tryParse('$v') ?? 0;
double? _nd(dynamic v) => v == null ? null : _d(v);

class MatchReason {
  final String key;
  final String label;
  final int points;
  final int max;
  final bool ok;
  const MatchReason({required this.key, required this.label, required this.points, required this.max, required this.ok});
  factory MatchReason.fromJson(DJson j) => MatchReason(key: '${j['key']}', label: '${j['label'] ?? ''}', points: _i(j['points']), max: _i(j['max']) == 0 ? 1 : _i(j['max']), ok: j['ok'] == true);
}

class MatchScore {
  final int score;
  final String label;
  final List<MatchReason> reasons;
  const MatchScore({required this.score, required this.label, required this.reasons});
  factory MatchScore.fromJson(DJson j) => MatchScore(
    score: _i(j['score']),
    label: '${j['label'] ?? 'fair'}',
    reasons: [for (final r in _l(j['reasons'])) MatchReason.fromJson(_o(r))],
  );
}

class CreatorHit {
  final String id;
  final String handle;
  final String name;
  final String? avatarUrl;
  final String category;
  final String tier;
  final String? city;
  final int followers;
  final double engagementRate;
  final bool verified;
  final int? priceFromPaise;
  final int? trustScore;
  const CreatorHit({
    required this.id,
    required this.handle,
    required this.name,
    this.avatarUrl,
    required this.category,
    required this.tier,
    this.city,
    required this.followers,
    required this.engagementRate,
    required this.verified,
    this.priceFromPaise,
    this.trustScore,
  });
  factory CreatorHit.fromJson(DJson j) => CreatorHit(
    id: '${j['id']}',
    handle: '${j['handle'] ?? ''}',
    name: '${j['name'] ?? ''}',
    avatarUrl: j['avatarUrl'] as String?,
    category: '${j['category'] ?? ''}',
    tier: '${j['tier'] ?? ''}',
    city: j['city'] as String?,
    followers: _i(j['followers']),
    engagementRate: _d(j['engagementRate']),
    verified: j['verified'] == true,
    priceFromPaise: _ni(j['priceFromPaise']),
    trustScore: _ni(j['trustScore']),
  );
}

class SavedSearch {
  final String id;
  final String kind;
  final String name;
  final DJson filters;
  final bool alerts;
  final int newCount;
  final DateTime? lastNotifiedAt;
  const SavedSearch({required this.id, required this.kind, required this.name, required this.filters, required this.alerts, required this.newCount, this.lastNotifiedAt});
  factory SavedSearch.fromJson(DJson j) => SavedSearch(
    id: '${j['id']}',
    kind: '${j['kind']}',
    name: '${j['name'] ?? ''}',
    filters: _o(j['filters']),
    alerts: j['alerts'] == true,
    newCount: _i(j['newCount']),
    lastNotifiedAt: DateTime.tryParse('${j['lastNotifiedAt'] ?? ''}'),
  );
  SavedSearch copyWith({bool? alerts}) => SavedSearch(id: id, kind: kind, name: name, filters: filters, alerts: alerts ?? this.alerts, newCount: newCount, lastNotifiedAt: lastNotifiedAt);
}

class RateSuggestion {
  final String deliverable;
  final int lowPaise;
  final int midPaise;
  final int highPaise;
  const RateSuggestion({required this.deliverable, required this.lowPaise, required this.midPaise, required this.highPaise});
  factory RateSuggestion.fromJson(DJson j) => RateSuggestion(deliverable: '${j['deliverable']}', lowPaise: _i(j['lowPaise']), midPaise: _i(j['midPaise']), highPaise: _i(j['highPaise']));
}

class RateSuggestions {
  final String band;
  final double engagementRate;
  final String category;
  final int sample;
  final List<RateSuggestion> items;
  const RateSuggestions({required this.band, required this.engagementRate, required this.category, required this.sample, required this.items});
  factory RateSuggestions.fromJson(DJson j) => RateSuggestions(
    band: '${j['band'] ?? ''}',
    engagementRate: _d(j['engagementRate']),
    category: '${j['category'] ?? ''}',
    sample: _i(j['sample']),
    items: [for (final r in _l(j['items'])) RateSuggestion.fromJson(_o(r))],
  );
}

class CreatorRateItem {
  final String deliverable;
  final int minPaise;
  final int? maxPaise;
  const CreatorRateItem({required this.deliverable, required this.minPaise, this.maxPaise});
  factory CreatorRateItem.fromJson(DJson j) => CreatorRateItem(deliverable: '${j['deliverable']}', minPaise: _i(j['minPaise']), maxPaise: _ni(j['maxPaise']));
  DJson toJson() => {'deliverable': deliverable, 'minPaise': minPaise, 'maxPaise': maxPaise};
}

class TrustBreakdownItem {
  final String key;
  final String label;
  final double? value;
  final String unit;
  const TrustBreakdownItem({required this.key, required this.label, this.value, required this.unit});
  factory TrustBreakdownItem.fromJson(DJson j) => TrustBreakdownItem(key: '${j['key']}', label: '${j['label'] ?? ''}', value: _nd(j['value']), unit: '${j['unit'] ?? 'pct'}');
  double get fraction {
    final v = value;
    if (v == null) return 0;
    return switch (unit) { 'stars' => v / 5, 'pct' => v / 100, _ => v > 0 ? 1 : 0 }.clamp(0, 1).toDouble();
  }

  String get display {
    final v = value;
    if (v == null) return '—';
    return switch (unit) { 'stars' => '${v.toStringAsFixed(1)}/5', 'pct' => '${v.round()}%', _ => v > 0 ? 'Yes' : 'No' };
  }
}

class TrustSummary {
  final int? score;
  final String band;
  final double? ratingAverage;
  final int ratingCount;
  final List<TrustBreakdownItem> breakdown;
  final int completedCollabs;
  const TrustSummary({this.score, required this.band, this.ratingAverage, required this.ratingCount, required this.breakdown, required this.completedCollabs});
  factory TrustSummary.fromJson(DJson j) {
    final r = _o(j['rating']);
    return TrustSummary(
      score: _ni(j['score']),
      band: '${j['band'] ?? 'new'}',
      ratingAverage: _nd(r['average']),
      ratingCount: _i(r['count']),
      breakdown: [for (final b in _l(j['breakdown'])) TrustBreakdownItem.fromJson(_o(b))],
      completedCollabs: _i(j['completedCollabs']),
    );
  }
}

class ShowcaseEntry {
  final String applicationId;
  final String campaignTitle;
  final String? coverUrl;
  final String brandName;
  final String? pageSlug;
  final String creatorName;
  final String creatorHandle;
  final DateTime? completedAt;
  final int reach;
  final int engagement;
  final bool hidden;
  final bool hiddenByOther;
  const ShowcaseEntry({
    required this.applicationId,
    required this.campaignTitle,
    this.coverUrl,
    required this.brandName,
    this.pageSlug,
    required this.creatorName,
    required this.creatorHandle,
    this.completedAt,
    required this.reach,
    required this.engagement,
    this.hidden = false,
    this.hiddenByOther = false,
  });
  factory ShowcaseEntry.fromJson(DJson j) => ShowcaseEntry(
    applicationId: '${j['applicationId']}',
    campaignTitle: '${j['campaignTitle'] ?? ''}',
    coverUrl: j['coverUrl'] as String?,
    brandName: '${j['brandName'] ?? ''}',
    pageSlug: j['pageSlug'] as String?,
    creatorName: '${j['creatorName'] ?? ''}',
    creatorHandle: '${j['creatorHandle'] ?? ''}',
    completedAt: DateTime.tryParse('${j['completedAt'] ?? ''}'),
    reach: _i(j['reach']),
    engagement: _i(j['engagement']),
    hidden: j['hidden'] == true,
    hiddenByOther: j['hiddenByOther'] == true,
  );
}
