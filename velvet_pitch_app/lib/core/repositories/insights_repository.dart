import 'dart:math';

import '../models/models.dart';
import '../network/api_client.dart';

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

List<T> _l<T>(dynamic v, T Function(Json) f) => v is List ? v.whereType<Map>().map((e) => f(Map<String, dynamic>.from(e))).toList() : <T>[];

class CreatorAnalyticsPoint {
  final DateTime? date;
  final int views;
  final int reach;
  final int engagement;
  final int earningsPaise;
  const CreatorAnalyticsPoint({this.date, this.views = 0, this.reach = 0, this.engagement = 0, this.earningsPaise = 0});
  factory CreatorAnalyticsPoint.fromJson(Json j) => CreatorAnalyticsPoint(
    date: jDate(j, 'date'),
    views: jInt(j, 'views'),
    reach: jInt(j, 'reach'),
    engagement: jInt(j, 'engagement'),
    earningsPaise: jInt(j, 'earningsPaise'),
  );
}

class CreatorAnalytics {
  final String range;
  final int views;
  final int reach;
  final int engagement;
  final double engagementRate;
  final int earningsPaise;
  final List<CreatorAnalyticsPoint> series;
  const CreatorAnalytics({
    this.range = '30d',
    this.views = 0,
    this.reach = 0,
    this.engagement = 0,
    this.engagementRate = 0,
    this.earningsPaise = 0,
    this.series = const [],
  });
  factory CreatorAnalytics.fromJson(Json j) {
    final t = _o(j['totals']);
    return CreatorAnalytics(
      range: jStr(j, 'range', '30d'),
      views: jInt(t, 'views'),
      reach: jInt(t, 'reach'),
      engagement: jInt(t, 'engagement'),
      engagementRate: jDouble(t, 'engagementRate'),
      earningsPaise: jInt(t, 'earningsPaise'),
      series: _l(j['series'], CreatorAnalyticsPoint.fromJson),
    );
  }
}

class PageCampaignStat {
  final String id;
  final String title;
  final String status;
  final DateTime? publishedAt;
  final int applicantsCount;
  final int slots;
  final int slotsFilled;
  final int posts;
  final int views;
  final int reach;
  final int engagement;
  final double engagementRate;
  const PageCampaignStat({
    required this.id,
    required this.title,
    this.status = '',
    this.publishedAt,
    this.applicantsCount = 0,
    this.slots = 0,
    this.slotsFilled = 0,
    this.posts = 0,
    this.views = 0,
    this.reach = 0,
    this.engagement = 0,
    this.engagementRate = 0,
  });
  factory PageCampaignStat.fromJson(Json j) => PageCampaignStat(
    id: jStr(j, 'id'),
    title: jStr(j, 'title'),
    status: jStr(j, 'status'),
    publishedAt: jDate(j, 'publishedAt'),
    applicantsCount: jInt(j, 'applicantsCount'),
    slots: jInt(j, 'slots'),
    slotsFilled: jInt(j, 'slotsFilled'),
    posts: jInt(j, 'posts'),
    views: jInt(j, 'views'),
    reach: jInt(j, 'reach'),
    engagement: jInt(j, 'engagement'),
    engagementRate: jDouble(j, 'engagementRate'),
  );
}

class PageAnalytics {
  final String range;
  final int followersTotal;
  final List<(DateTime?, int, int)> followers;
  final int viewsTotal;
  final List<(DateTime?, int)> views;
  final List<PageCampaignStat> campaigns;
  const PageAnalytics({
    this.range = '30d',
    this.followersTotal = 0,
    this.followers = const [],
    this.viewsTotal = 0,
    this.views = const [],
    this.campaigns = const [],
  });
  factory PageAnalytics.fromJson(Json j) {
    final f = _o(j['followers']);
    final v = _o(j['views']);
    return PageAnalytics(
      range: jStr(j, 'range', '30d'),
      followersTotal: jInt(f, 'total'),
      followers: _l(f['series'], (e) => (jDate(e, 'date'), jInt(e, 'followers'), jInt(e, 'gained'))),
      viewsTotal: jInt(v, 'total'),
      views: _l(v['series'], (e) => (jDate(e, 'date'), jInt(e, 'views'))),
      campaigns: _l(j['campaigns'], PageCampaignStat.fromJson),
    );
  }
}

class MyReport {
  final String id;
  final String targetType;
  final String targetId;
  final String reason;
  final String status;
  final String? outcome;
  final DateTime? createdAt;
  final DateTime? resolvedAt;
  const MyReport({
    required this.id,
    required this.targetType,
    required this.targetId,
    required this.reason,
    required this.status,
    this.outcome,
    this.createdAt,
    this.resolvedAt,
  });
  factory MyReport.fromJson(Json j) => MyReport(
    id: jStr(j, 'id'),
    targetType: jStr(j, 'targetType'),
    targetId: jStr(j, 'targetId'),
    reason: jStr(j, 'reason'),
    status: jStr(j, 'status'),
    outcome: jStrN(j, 'outcome'),
    createdAt: jDate(j, 'createdAt'),
    resolvedAt: jDate(j, 'resolvedAt'),
  );
}

class CompetitorBrand {
  final String name;
  final int campaigns;
  final int avgBudgetPaise;
  final int applicants;
  const CompetitorBrand({required this.name, this.campaigns = 0, this.avgBudgetPaise = 0, this.applicants = 0});
  factory CompetitorBrand.fromJson(Json j) => CompetitorBrand(
    name: jStr(j, 'name'),
    campaigns: jInt(j, 'campaigns'),
    avgBudgetPaise: jInt(j, 'avgBudgetPaise'),
    applicants: jInt(j, 'applicants'),
  );
}

class CompetitorInsights {
  final String? category;
  final int windowDays;
  final int campaigns;
  final int medianBudgetPaise;
  final double avgApplicantsPerCampaign;
  final List<(String, double)> contentMix;
  final List<CompetitorBrand> topBrands;
  const CompetitorInsights({
    this.category,
    this.windowDays = 90,
    this.campaigns = 0,
    this.medianBudgetPaise = 0,
    this.avgApplicantsPerCampaign = 0,
    this.contentMix = const [],
    this.topBrands = const [],
  });
  factory CompetitorInsights.fromJson(Json j) => CompetitorInsights(
    category: jStrN(j, 'category'),
    windowDays: jInt(j, 'windowDays', 90),
    campaigns: jInt(j, 'campaigns'),
    medianBudgetPaise: jInt(j, 'medianBudgetPaise'),
    avgApplicantsPerCampaign: jDouble(j, 'avgApplicantsPerCampaign'),
    contentMix: _l(j['contentMix'], (e) => (jStr(e, 'contentType'), jDouble(e, 'sharePct'))),
    topBrands: _l(j['topBrands'], CompetitorBrand.fromJson),
  );
}

List<String> _strs(dynamic v) => v is List ? v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList() : const [];

class AiBrief {
  final String title;
  final String brief;
  final List<String> deliverables;
  final List<String> hashtags;
  final List<String> dos;
  final List<String> donts;
  const AiBrief({
    required this.title,
    required this.brief,
    this.deliverables = const [],
    this.hashtags = const [],
    this.dos = const [],
    this.donts = const [],
  });
  factory AiBrief.fromJson(Json j) {
    final d = _o(j['doAndDont']);
    return AiBrief(
      title: jStr(j, 'title'),
      brief: jStr(j, 'brief'),
      deliverables: _strs(j['deliverables']),
      hashtags: _strs(j['hashtags']),
      dos: _strs(d['do']),
      donts: _strs(d['dont']),
    );
  }

  String get guidelines => [
    brief,
    if (dos.isNotEmpty) 'Do:\n${dos.map((e) => '• $e').join('\n')}',
    if (donts.isNotEmpty) "Don't:\n${donts.map((e) => '• $e').join('\n')}",
    if (hashtags.isNotEmpty) 'Hashtags: ${hashtags.map((e) => e.startsWith('#') ? e : '#$e').join(' ')}',
  ].where((e) => e.isNotEmpty).join('\n\n');
}

abstract interface class InsightsRepository {
  Future<CreatorAnalytics> creatorAnalytics({String range = '30d'});
  Future<PageAnalytics> pageAnalytics(String pageId, {String range = '30d'});
  Future<List<MyReport>> myReports();
  Future<CompetitorInsights> competitors({String? category});
  Future<AiBrief> brief({
    required String goal,
    required String product,
    required String audience,
    required String tone,
    List<String>? deliverables,
    int? budgetPaise,
  });
}

class HttpInsightsRepository implements InsightsRepository {
  HttpInsightsRepository(this._api);
  final ApiClient _api;

  @override
  Future<CreatorAnalytics> creatorAnalytics({String range = '30d'}) async =>
      CreatorAnalytics.fromJson(_o(await _api.get('/creator/analytics', query: {'range': range})));

  @override
  Future<PageAnalytics> pageAnalytics(String pageId, {String range = '30d'}) async =>
      PageAnalytics.fromJson(_o(await _api.get('/brand/pages/$pageId/analytics', query: {'range': range})));

  @override
  Future<List<MyReport>> myReports() async {
    final v = await _api.get('/reports/mine');
    return v is List ? _l(v, MyReport.fromJson) : _l(_o(v)['data'], MyReport.fromJson);
  }

  @override
  Future<CompetitorInsights> competitors({String? category}) async =>
      CompetitorInsights.fromJson(_o(await _api.get('/insights/competitors', query: {'category': ?category})));

  @override
  Future<AiBrief> brief({
    required String goal,
    required String product,
    required String audience,
    required String tone,
    List<String>? deliverables,
    int? budgetPaise,
  }) async => AiBrief.fromJson(
    _o(
      await _api.post(
        '/ai/brief',
        body: {'goal': goal, 'product': product, 'audience': audience, 'tone': tone, 'deliverables': ?deliverables, 'budgetPaise': ?budgetPaise},
      ),
    ),
  );
}

class MockInsightsRepository implements InsightsRepository {
  int _days(String range) => switch (range) {
    '7d' => 7,
    '90d' => 90,
    'all' => 365,
    _ => 30,
  };

  @override
  Future<CreatorAnalytics> creatorAnalytics({String range = '30d'}) async {
    final n = _days(range);
    final r = Random(n);
    final now = DateTime.now();
    final series = [
      for (var i = n - 1; i >= 0; i--)
        CreatorAnalyticsPoint(
          date: now.subtract(Duration(days: i)),
          views: 2000 + r.nextInt(6000),
          reach: 1500 + r.nextInt(4000),
          engagement: 100 + r.nextInt(600),
          earningsPaise: r.nextInt(4) == 0 ? 150000 + r.nextInt(300000) : 0,
        ),
    ];
    final views = series.fold(0, (a, p) => a + p.views);
    final eng = series.fold(0, (a, p) => a + p.engagement);
    return CreatorAnalytics(
      range: range,
      views: views,
      reach: series.fold(0, (a, p) => a + p.reach),
      engagement: eng,
      engagementRate: views == 0 ? 0 : eng * 100 / views,
      earningsPaise: series.fold(0, (a, p) => a + p.earningsPaise),
      series: series,
    );
  }

  @override
  Future<PageAnalytics> pageAnalytics(String pageId, {String range = '30d'}) async {
    final n = _days(range);
    final r = Random(n + pageId.length);
    final now = DateTime.now();
    var total = 800;
    final followers = <(DateTime?, int, int)>[];
    for (var i = n - 1; i >= 0; i--) {
      final g = r.nextInt(25);
      total += g;
      followers.add((now.subtract(Duration(days: i)), total, g));
    }
    final views = [for (var i = n - 1; i >= 0; i--) (now.subtract(Duration(days: i)), 300 + r.nextInt(1200))];
    return PageAnalytics(
      range: range,
      followersTotal: total,
      followers: followers,
      viewsTotal: views.fold(0, (a, e) => a + e.$2),
      views: views,
      campaigns: const [
        PageCampaignStat(
          id: 'c1',
          title: 'Summer Glow Reels',
          status: 'live',
          applicantsCount: 42,
          slots: 6,
          slotsFilled: 4,
          posts: 3,
          views: 58000,
          reach: 41000,
          engagement: 3900,
          engagementRate: 6.7,
        ),
        PageCampaignStat(
          id: 'c2',
          title: 'Festive Lookbook',
          status: 'completed',
          applicantsCount: 77,
          slots: 10,
          slotsFilled: 10,
          posts: 10,
          views: 182000,
          reach: 120000,
          engagement: 9100,
          engagementRate: 5.0,
        ),
      ],
    );
  }

  @override
  Future<List<MyReport>> myReports() async => [
    MyReport(
      id: 'r1',
      targetType: 'page',
      targetId: 'p1',
      reason: 'spam',
      status: 'open',
      createdAt: DateTime.now().subtract(const Duration(days: 1)),
    ),
    MyReport(
      id: 'r2',
      targetType: 'campaign',
      targetId: 'c9',
      reason: 'misleading',
      status: 'resolved',
      outcome: 'Content removed',
      createdAt: DateTime.now().subtract(const Duration(days: 9)),
      resolvedAt: DateTime.now().subtract(const Duration(days: 6)),
    ),
  ];

  @override
  Future<CompetitorInsights> competitors({String? category}) async => CompetitorInsights(
    category: category,
    campaigns: 128,
    medianBudgetPaise: 2500000,
    avgApplicantsPerCampaign: 34.5,
    contentMix: const [('reel', 58), ('post', 22), ('story', 12), ('video', 8)],
    topBrands: const [
      CompetitorBrand(name: 'Glow Theory', campaigns: 14, avgBudgetPaise: 3200000, applicants: 610),
      CompetitorBrand(name: 'Petal & Co', campaigns: 9, avgBudgetPaise: 1800000, applicants: 340),
    ],
  );

  @override
  Future<AiBrief> brief({
    required String goal,
    required String product,
    required String audience,
    required String tone,
    List<String>? deliverables,
    int? budgetPaise,
  }) async {
    await Future<void>.delayed(const Duration(milliseconds: 600));
    return AiBrief(
      title: '$product — ${goal.replaceAll('_', ' ')} collab',
      brief: 'Show $product in a real routine for $audience. Keep the tone $tone and hook viewers in the first 2 seconds.',
      deliverables: deliverables == null || deliverables.isEmpty ? const ['1 Reel (30–45s)', '2 Stories with link sticker'] : deliverables,
      hashtags: const ['#ad', '#velvetpitch'],
      dos: const ['Tag the brand page', 'Show the product clearly'],
      donts: const ['Mention competitor brands', 'Share contact details'],
    );
  }
}
