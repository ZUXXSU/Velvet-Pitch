import '../network/api_client.dart';

typedef GJson = Map<String, dynamic>;

GJson _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<GJson> _l(dynamic v) => v is List ? v.map(_o).toList() : const [];
int _i(dynamic v) => v is num ? v.toInt() : int.tryParse('${v ?? ''}') ?? 0;
double _d(dynamic v) => v is num ? v.toDouble() : double.tryParse('${v ?? ''}') ?? 0;
String? _s(dynamic v) => v == null ? null : '$v';
DateTime? _t(dynamic v) => v == null ? null : DateTime.tryParse('$v');

const pushCategories = ['applications', 'messages', 'social', 'matches', 'money', 'marketing'];

class QuietHours {
  final bool enabled;
  final String start;
  final String end;
  final String timezone;
  const QuietHours({this.enabled = false, this.start = '22:00', this.end = '08:00', this.timezone = 'Asia/Kolkata'});
  factory QuietHours.fromJson(GJson j) => QuietHours(
    enabled: j['enabled'] == true,
    start: _s(j['start']) ?? '22:00',
    end: _s(j['end']) ?? '08:00',
    timezone: _s(j['timezone']) ?? 'Asia/Kolkata',
  );
  GJson toJson() => {'enabled': enabled, 'start': start, 'end': end, 'timezone': timezone};
  QuietHours copyWith({bool? enabled, String? start, String? end}) =>
      QuietHours(enabled: enabled ?? this.enabled, start: start ?? this.start, end: end ?? this.end, timezone: timezone);
}

class PushPreferences {
  final bool enabled;
  final Map<String, bool> categories;
  final QuietHours quietHours;
  const PushPreferences({this.enabled = true, this.categories = const {}, this.quietHours = const QuietHours()});
  factory PushPreferences.fromJson(GJson j) {
    final c = _o(j['categories']);
    return PushPreferences(
      enabled: j['enabled'] != false,
      categories: {for (final k in pushCategories) k: c[k] != false},
      quietHours: QuietHours.fromJson(_o(j['quietHours'])),
    );
  }
  bool on(String c) => categories[c] ?? true;
  PushPreferences copyWith({bool? enabled, Map<String, bool>? categories, QuietHours? quietHours}) => PushPreferences(
    enabled: enabled ?? this.enabled,
    categories: categories ?? this.categories,
    quietHours: quietHours ?? this.quietHours,
  );
  GJson toJson() => {'enabled': enabled, 'categories': categories, 'quietHours': quietHours.toJson()};
}

class PushDevice {
  final String id;
  final String provider;
  final String platform;
  final String label;
  final DateTime? lastSeenAt;
  const PushDevice({required this.id, required this.provider, required this.platform, required this.label, this.lastSeenAt});
  factory PushDevice.fromJson(GJson j) => PushDevice(
    id: '${j['id']}',
    provider: _s(j['provider']) ?? 'log',
    platform: _s(j['platform']) ?? 'web',
    label: _s(j['label']) ?? '${j['platform']}',
    lastSeenAt: _t(j['lastSeenAt']),
  );
}

class SponsoredCampaign {
  final String boostId;
  final String label;
  final String id;
  final String title;
  final String? coverUrl;
  final String? category;
  final String brandName;
  final String? brandLogoUrl;
  const SponsoredCampaign({
    required this.boostId,
    required this.label,
    required this.id,
    required this.title,
    this.coverUrl,
    this.category,
    required this.brandName,
    this.brandLogoUrl,
  });
  factory SponsoredCampaign.fromJson(GJson j) {
    final c = _o(j['campaign']);
    final b = _o(c['brand']);
    return SponsoredCampaign(
      boostId: '${j['boostId']}',
      label: _s(j['label']) ?? 'Sponsored',
      id: '${c['id']}',
      title: _s(c['title']) ?? '',
      coverUrl: _s(c['coverUrl']),
      category: _s(c['category']),
      brandName: _s(b['name']) ?? '',
      brandLogoUrl: _s(b['logoUrl']),
    );
  }
}

class SponsoredPage {
  final String boostId;
  final String label;
  final String id;
  final String slug;
  final String name;
  final String? logoUrl;
  final String? category;
  const SponsoredPage({required this.boostId, required this.label, required this.id, required this.slug, required this.name, this.logoUrl, this.category});
  factory SponsoredPage.fromJson(GJson j) {
    final p = _o(j['page']);
    return SponsoredPage(
      boostId: '${j['boostId']}',
      label: _s(j['label']) ?? 'Sponsored',
      id: '${p['id']}',
      slug: _s(p['slug']) ?? '',
      name: _s(p['name']) ?? '',
      logoUrl: _s(p['logoUrl']),
      category: _s(p['category']),
    );
  }
}

class SponsoredSearch {
  final List<SponsoredCampaign> campaigns;
  final List<SponsoredPage> pages;
  const SponsoredSearch({this.campaigns = const [], this.pages = const []});
  bool get isEmpty => campaigns.isEmpty && pages.isEmpty;
  factory SponsoredSearch.fromJson(GJson j) => SponsoredSearch(
    campaigns: _l(j['campaigns']).map(SponsoredCampaign.fromJson).toList(),
    pages: _l(j['pages']).map(SponsoredPage.fromJson).toList(),
  );
}

class SponsoredBoostRow {
  final String id;
  final String kind;
  final String targetName;
  final String status;
  final int impressions;
  final int clicks;
  final int conversions;
  final double ctr;
  final int gemsSpent;
  const SponsoredBoostRow({
    required this.id,
    required this.kind,
    required this.targetName,
    required this.status,
    required this.impressions,
    required this.clicks,
    required this.conversions,
    required this.ctr,
    required this.gemsSpent,
  });
  factory SponsoredBoostRow.fromJson(GJson j) => SponsoredBoostRow(
    id: '${j['id']}',
    kind: _s(j['kind']) ?? '',
    targetName: _s(j['targetName']) ?? '',
    status: _s(j['status']) ?? '',
    impressions: _i(j['impressions']),
    clicks: _i(j['clicks']),
    conversions: _i(j['conversions']),
    ctr: _d(j['ctr']),
    gemsSpent: _i(j['gemsSpent']),
  );
}

class SponsoredResults {
  final int impressions;
  final int clicks;
  final int conversions;
  final double ctr;
  final double cvr;
  final int gemsSpent;
  final List<({String placement, int impressions, int clicks})> byPlacement;
  final List<SponsoredBoostRow> boosts;
  final List<({String date, int impressions, int clicks})> daily;
  const SponsoredResults({
    this.impressions = 0,
    this.clicks = 0,
    this.conversions = 0,
    this.ctr = 0,
    this.cvr = 0,
    this.gemsSpent = 0,
    this.byPlacement = const [],
    this.boosts = const [],
    this.daily = const [],
  });
  factory SponsoredResults.fromJson(GJson j) {
    final t = _o(j['totals']);
    return SponsoredResults(
      impressions: _i(t['impressions']),
      clicks: _i(t['clicks']),
      conversions: _i(t['conversions']),
      ctr: _d(t['ctr']),
      cvr: _d(t['cvr']),
      gemsSpent: _i(t['gemsSpent']),
      byPlacement: _l(j['byPlacement']).map((p) => (placement: '${p['placement']}', impressions: _i(p['impressions']), clicks: _i(p['clicks']))).toList(),
      boosts: _l(j['boosts']).map(SponsoredBoostRow.fromJson).toList(),
      daily: _l(j['daily']).map((d) => (date: '${d['date']}', impressions: _i(d['impressions']), clicks: _i(d['clicks']))).toList(),
    );
  }
}

class FestiveCampaign {
  final String id;
  final String key;
  final String name;
  final String theme;
  final String title;
  final String body;
  final String? imageUrl;
  final String? ctaLabel;
  final String? ctaLink;
  final String accent;
  final String accentSecondary;
  final String? emoji;
  final String? offerTitle;
  final String? offerCoupon;
  final int endsInSeconds;
  const FestiveCampaign({
    required this.id,
    required this.key,
    required this.name,
    required this.theme,
    required this.title,
    required this.body,
    this.imageUrl,
    this.ctaLabel,
    this.ctaLink,
    required this.accent,
    required this.accentSecondary,
    this.emoji,
    this.offerTitle,
    this.offerCoupon,
    this.endsInSeconds = 0,
  });
  factory FestiveCampaign.fromJson(GJson j) {
    final b = _o(j['banner']);
    final o = j['offer'] is Map ? _o(j['offer']) : null;
    return FestiveCampaign(
      id: '${j['id']}',
      key: _s(j['key']) ?? '${j['id']}',
      name: _s(j['name']) ?? '',
      theme: _s(j['theme']) ?? 'custom',
      title: _s(b['title']) ?? '',
      body: _s(b['body']) ?? '',
      imageUrl: _s(b['imageUrl']),
      ctaLabel: _s(b['ctaLabel']),
      ctaLink: _s(b['ctaLink']),
      accent: _s(j['accent']) ?? '#E85D9A',
      accentSecondary: _s(j['accentSecondary']) ?? '#F7B267',
      emoji: _s(j['emoji']),
      offerTitle: o == null ? null : _s(o['title']),
      offerCoupon: o == null ? null : _s(o['couponCode']),
      endsInSeconds: _i(j['endsInSeconds']),
    );
  }
}

class ReferralEntry {
  final int rank;
  final String userId;
  final String name;
  final String? avatarUrl;
  final String kind;
  final int referrals;
  final int prizeGems;
  const ReferralEntry({required this.rank, required this.userId, required this.name, this.avatarUrl, required this.kind, required this.referrals, required this.prizeGems});
  factory ReferralEntry.fromJson(GJson j) {
    final u = _o(j['user']);
    return ReferralEntry(
      rank: _i(j['rank']),
      userId: '${u['id']}',
      name: _s(u['name']) ?? 'Member',
      avatarUrl: _s(u['avatarUrl']),
      kind: _s(u['kind']) ?? 'creator',
      referrals: _i(j['referrals']),
      prizeGems: _i(j['prizeGems']),
    );
  }
}

class ReferralLeaderboard {
  final String month;
  final DateTime? endsAt;
  final bool awarded;
  final List<({int rank, int gems})> prizes;
  final List<ReferralEntry> entries;
  final int? myRank;
  final int? myReferrals;
  const ReferralLeaderboard({required this.month, this.endsAt, this.awarded = false, this.prizes = const [], this.entries = const [], this.myRank, this.myReferrals});
  factory ReferralLeaderboard.fromJson(GJson j) {
    final me = j['me'] is Map ? _o(j['me']) : null;
    return ReferralLeaderboard(
      month: _s(j['month']) ?? '',
      endsAt: _t(j['endsAt']),
      awarded: j['awarded'] == true,
      prizes: _l(j['prizes']).map((p) => (rank: _i(p['rank']), gems: _i(p['gems']))).toList(),
      entries: _l(j['entries']).map(ReferralEntry.fromJson).toList(),
      myRank: me == null || me['rank'] == null ? null : _i(me['rank']),
      myReferrals: me == null ? null : _i(me['referrals']),
    );
  }
}

abstract interface class GrowthPushRepository {
  Future<void> registerDevice({required String provider, required String platform, required String token, String? appVersion, String? locale});
  Future<List<PushDevice>> devices();
  Future<void> removeDevice(String id);
  Future<PushPreferences> preferences();
  Future<PushPreferences> savePreferences(PushPreferences p);
  Future<List<({String provider, String status})>> testPush();
  Future<SponsoredSearch> sponsoredSearch({String? q, String? category, int limit = 2});
  Future<void> sponsoredEvent(String boostId, {String type = 'click', String placement = 'search'});
  Future<SponsoredResults> sponsoredResults(String range);
  Future<FestiveCampaign?> festiveActive();
  Future<ReferralLeaderboard> referralLeaderboard({String? month});
}

class HttpGrowthPushRepository implements GrowthPushRepository {
  HttpGrowthPushRepository(this._api);
  final ApiClient _api;

  @override
  Future<void> registerDevice({required String provider, required String platform, required String token, String? appVersion, String? locale}) =>
      _api.post('/push/devices', body: {'provider': provider, 'platform': platform, 'token': token, 'appVersion': ?appVersion, 'locale': ?locale});

  @override
  Future<List<PushDevice>> devices() async => _l(_o(await _api.get('/push/devices'))['data']).map(PushDevice.fromJson).toList();

  @override
  Future<void> removeDevice(String id) => _api.delete('/push/devices/${Uri.encodeComponent(id)}');

  @override
  Future<PushPreferences> preferences() async => PushPreferences.fromJson(_o(await _api.get('/push/preferences')));

  @override
  Future<PushPreferences> savePreferences(PushPreferences p) async => PushPreferences.fromJson(_o(await _api.put('/push/preferences', body: p.toJson())));

  @override
  Future<List<({String provider, String status})>> testPush() async =>
      _l(_o(await _api.post('/push/test'))['deliveries']).map((d) => (provider: '${d['provider']}', status: '${d['status']}')).toList();

  @override
  Future<SponsoredSearch> sponsoredSearch({String? q, String? category, int limit = 2}) async => SponsoredSearch.fromJson(
    _o(await _api.get('/sponsored/search', query: {if (q != null && q.isNotEmpty) 'q': q, 'category': ?category, 'limit': limit})),
  );

  @override
  Future<void> sponsoredEvent(String boostId, {String type = 'click', String placement = 'search'}) =>
      _api.post('/sponsored/${Uri.encodeComponent(boostId)}/events', body: {'type': type, 'placement': placement});

  @override
  Future<SponsoredResults> sponsoredResults(String range) async => SponsoredResults.fromJson(_o(await _api.get('/sponsored/results', query: {'range': range})));

  @override
  Future<FestiveCampaign?> festiveActive() async {
    final c = _o(await _api.get('/festive/active'))['campaign'];
    return c is Map ? FestiveCampaign.fromJson(_o(c)) : null;
  }

  @override
  Future<ReferralLeaderboard> referralLeaderboard({String? month}) async =>
      ReferralLeaderboard.fromJson(_o(await _api.get('/referrals/leaderboard', query: {'month': ?month})));
}

class MockGrowthPushRepository implements GrowthPushRepository {
  static PushPreferences _prefs = PushPreferences(categories: {for (final c in pushCategories) c: true});
  static final List<PushDevice> _devices = [PushDevice(id: 'dev-1', provider: 'log', platform: 'ios', label: 'iPhone · iOS', lastSeenAt: DateTime.now())];

  @override
  Future<void> registerDevice({required String provider, required String platform, required String token, String? appVersion, String? locale}) async {}

  @override
  Future<List<PushDevice>> devices() async => List.of(_devices);

  @override
  Future<void> removeDevice(String id) async => _devices.removeWhere((d) => d.id == id);

  @override
  Future<PushPreferences> preferences() async => _prefs;

  @override
  Future<PushPreferences> savePreferences(PushPreferences p) async => _prefs = p;

  @override
  Future<List<({String provider, String status})>> testPush() async => _devices.map((d) => (provider: d.provider, status: 'logged')).toList();

  @override
  Future<SponsoredSearch> sponsoredSearch({String? q, String? category, int limit = 2}) async => const SponsoredSearch(
    campaigns: [
      SponsoredCampaign(boostId: 'b-1', label: 'Sponsored', id: 'c-1', title: 'Diwali glow edit', category: 'beauty', brandName: 'Lumière'),
    ],
  );

  @override
  Future<void> sponsoredEvent(String boostId, {String type = 'click', String placement = 'search'}) async {}

  @override
  Future<SponsoredResults> sponsoredResults(String range) async => SponsoredResults(
    impressions: 12840,
    clicks: 612,
    conversions: 74,
    ctr: 4.77,
    cvr: 12.09,
    gemsSpent: 1400,
    byPlacement: const [(placement: 'feed', impressions: 9800, clicks: 470), (placement: 'search', impressions: 3040, clicks: 142)],
    boosts: const [
      SponsoredBoostRow(id: 'b-1', kind: 'campaign_boost', targetName: 'Diwali glow edit', status: 'active', impressions: 12840, clicks: 612, conversions: 74, ctr: 4.77, gemsSpent: 1400),
    ],
    daily: [for (var i = 0; i < 7; i++) (date: DateTime.now().subtract(Duration(days: 6 - i)).toIso8601String().substring(0, 10), impressions: 1400 + i * 120, clicks: 60 + i * 9)],
  );

  @override
  Future<FestiveCampaign?> festiveActive() async => const FestiveCampaign(
    id: 'f-1',
    key: 'diwali-2026',
    name: 'Diwali',
    theme: 'diwali',
    title: 'Festival of lights sale',
    body: 'Extra 25% gems on every pack this week.',
    ctaLabel: 'Shop gems',
    ctaLink: '/gems',
    accent: '#F59E0B',
    accentSecondary: '#E11D74',
    emoji: '🪔',
    endsInSeconds: 3 * 86400,
  );

  @override
  Future<ReferralLeaderboard> referralLeaderboard({String? month}) async => ReferralLeaderboard(
    month: month ?? DateTime.now().toIso8601String().substring(0, 7),
    prizes: const [(rank: 1, gems: 1000), (rank: 2, gems: 500), (rank: 3, gems: 250)],
    entries: const [
      ReferralEntry(rank: 1, userId: 'u1', name: 'Aanya K', kind: 'creator', referrals: 14, prizeGems: 1000),
      ReferralEntry(rank: 2, userId: 'u2', name: 'Rohan M', kind: 'creator', referrals: 9, prizeGems: 500),
      ReferralEntry(rank: 3, userId: 'u3', name: 'Glow Co', kind: 'brand', referrals: 6, prizeGems: 250),
    ],
    myRank: 12,
    myReferrals: 2,
  );
}
