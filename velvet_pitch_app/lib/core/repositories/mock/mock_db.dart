import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;

import '../../models/models.dart';

class MockDb {
  MockDb._();
  static final MockDb I = MockDb._();

  Future<void>? _loading;
  Future<void> get ready => _loading ??= _load();

  static Future<void> latency([int ms = 250]) => Future.delayed(Duration(milliseconds: ms));

  late String creatorId;
  late String brandId;

  final Map<String, BrandProfile> brands = {};
  final Map<String, CreatorProfile> creators = {};
  final Map<String, List<PortfolioItem>> portfolio = {};
  final Map<String, Campaign> campaigns = {};
  final Map<String, Application> applications = {};
  late Lookups lookups;
  late Credits credits;
  late Payouts payouts;
  late CreatorDashboard creatorDashboard;
  late Hashtags hashtags;
  final List<Invoice> invoices = [];
  final List<PortfolioTemplate> templates = [];
  final List<TeamMember> team = [];
  final List<TeamInvite> invites = [];
  final Map<String, List<AppNotification>> notifications = {};
  late BrandDashboard brandDashboard;
  final List<CampaignReport> reports = [];
  final Map<String, DelegationRules> delegation = {};
  KycOverview kyc = const KycOverview(
    overallStatus: 'not_started',
    docs: [
      KycDoc(type: 'pan', status: 'not_started'),
      KycDoc(type: 'aadhaar', status: 'not_started'),
      KycDoc(type: 'bank_account', status: 'not_started'),
      KycDoc(type: 'gst', status: 'not_started'),
    ],
  );
  Map<String, dynamic> creatorSettings = {
    'notifications.push': true,
    'notifications.whatsapp': true,
    'notifications.email': false,
    'privacy.showInSearch': true,
  };
  Map<String, dynamic> brandSettings = {
    'notifications.newApplicants': true,
    'notifications.weeklyReport': true,
    'approvals.requireTwoStep': false,
  };

  int _seq = 1000;
  String nextId(String prefix) => '${prefix}_${_seq++}';

  Future<Json> _json(String name) async =>
      Map<String, dynamic>.from(json.decode(await rootBundle.loadString('assets/mock/$name.json')) as Map);

  static int _p(Object? rupees) => rupees is num ? (rupees * 100).round() : 0;
  static int? _pn(Object? rupees) => rupees is num ? (rupees * 100).round() : null;

  static String trustBand(int score) => score >= 90
      ? 'excellent'
      : score >= 75
      ? 'good'
      : score >= 60
      ? 'review'
      : 'high_risk';

  Future<void> _load() async {
    final session = await _json('session');
    creatorId = session['creatorId'] as String;
    brandId = session['brandId'] as String;

    final cat = await _json('categories');
    int parseK(String s) {
      s = s.trim().toUpperCase();
      final m = RegExp(r'([\d.]+)\s*([KM]?)').firstMatch(s);
      if (m == null) return 0;
      final n = double.parse(m.group(1)!);
      return (n *
              (m.group(2) == 'M'
                  ? 1000000
                  : m.group(2) == 'K'
                  ? 1000
                  : 1))
          .round();
    }

    lookups = Lookups(
      categories: [
        for (final c in (cat['categories'] as List).cast<Map>())
          CategoryOption(key: c['key'] as String, label: c['label'] as String, emoji: (c['emoji'] ?? '') as String),
      ],
      tiers: [
        for (final t in (cat['tiers'] as List).cast<Map>())
          () {
            final range = (t['range'] as String).replaceAll('+', '');
            final parts = range.split(RegExp('[–-]'));
            return TierOption(
              key: t['key'] as String,
              label: t['label'] as String,
              minFollowers: parseK(parts.first),
              maxFollowers: parts.length > 1 ? parseK(parts[1]) : null,
            );
          }(),
      ],
      languages: [for (final l in (cat['languages'] as List).cast<String>()) LanguageOption(code: l.toLowerCase(), label: l)],
      cities: [
        for (final (i, c) in (cat['cities'] as List).cast<Map>().indexed)
          CityOption(id: 'city_$i', name: c['city'] as String, state: c['state'] as String, tier: (c['tier'] as num).toInt()),
      ],
    );

    for (final b in ((await _json('brands'))['brands'] as List).cast<Map>()) {
      final m = Map<String, dynamic>.from(b);
      brands[m['id'] as String] = BrandProfile(
        id: m['id'] as String,
        name: m['name'] as String,
        logoUrl: m['logo'] as String?,
        coverUrl: m['cover'] as String?,
        category: (m['category'] ?? '') as String,
        city: (m['city'] ?? '') as String,
        verified: m['verified'] == true,
        rating: (m['rating'] as num?)?.toDouble(),
        gstin: m['gst'] as String?,
        campaignsCount: (m['campaigns'] as num?)?.toInt() ?? 0,
        about: 'Building delightful products for India.',
        website: 'https://${(m['name'] as String).toLowerCase().replaceAll(' ', '')}.in',
      );
    }

    final cr = await _json('creators');
    for (final p in (cr['portfolio'] as List).cast<Map>()) {
      final m = Map<String, dynamic>.from(p);
      final list = portfolio.putIfAbsent(m['creatorId'] as String, () => []);
      list.add(
        PortfolioItem(
          id: m['id'] as String,
          brandName: (m['brand'] ?? '') as String,
          title: (m['title'] ?? '') as String,
          type: (m['type'] ?? 'reel') as String,
          coverUrl: m['cover'] as String?,
          link: (m['link'] ?? '') as String,
          views: (m['views'] as num?)?.toInt(),
          likes: (m['likes'] as num?)?.toInt(),
          position: list.length,
        ),
      );
    }
    for (final c in (cr['creators'] as List).cast<Map>()) {
      final m = Map<String, dynamic>.from(c);
      final id = m['id'] as String;
      final socials = Map<String, dynamic>.from((m['socials'] ?? const {}) as Map);
      final score = (m['trustScore'] as num?)?.toInt() ?? 0;
      creators[id] = CreatorProfile(
        id: id,
        name: m['name'] as String,
        handle: m['handle'] as String,
        avatarUrl: m['avatar'] as String?,
        coverUrl: m['cover'] as String?,
        category: (m['category'] ?? '') as String,
        tier: (m['tier'] ?? 'nano') as String,
        city: (m['city'] ?? '') as String,
        state: m['state'] as String?,
        languages: ((m['languages'] ?? const []) as List).cast<String>(),
        followers: (m['followers'] as num?)?.toInt() ?? 0,
        engagementRate: (m['engagement'] as num?)?.toDouble() ?? 0,
        avgViews: (m['avgViews'] as num?)?.toInt() ?? 0,
        trustScore: score,
        trustBand: trustBand(score),
        premium: m['premium'] == true,
        yearsExperience: (m['yearsExperience'] as num?)?.toInt() ?? 0,
        portfolio: portfolio[id] ?? const [],
        bio: m['bio'] as String?,
        ratePaise: _pn(m['rate']),
        email: '${(m['handle'] as String).replaceAll('@', '')}@example.com',
        whatsapp: '+91 98765 43210',
        socials: [
          for (final platform in const ['instagram', 'youtube'])
            if (socials[platform] != null)
              SocialAccount(
                platform: platform,
                username: socials[platform] as String,
                connected: platform == 'instagram',
                status: platform == 'instagram' ? 'active' : 'disconnected',
                followers: platform == 'instagram' ? (m['followers'] as num?)?.toInt() : null,
                lastSyncedAt: platform == 'instagram' ? DateTime.now().subtract(const Duration(hours: 3)) : null,
              ),
        ],
        kycStatus: id == creatorId ? 'not_started' : 'verified',
      );
    }

    for (final c in ((await _json('campaigns'))['campaigns'] as List).cast<Map>()) {
      final m = Map<String, dynamic>.from(c);
      final crit = Map<String, dynamic>.from((m['criteria'] ?? const {}) as Map);
      final b = brands[m['brandId']];
      campaigns[m['id'] as String] = Campaign(
        id: m['id'] as String,
        brand: _summary(b, m['brandId'] as String),
        title: m['title'] as String,
        coverUrl: m['cover'] as String?,
        type: (m['type'] ?? 'paid') as String,
        contentType: (m['contentType'] ?? 'reel') as String,
        budgetPaise: _pn(m['budget']),
        productValuePaise: _pn(m['productValue']),
        deliverables: ((m['deliverables'] ?? const []) as List).cast<String>(),
        slots: (m['slots'] as num?)?.toInt() ?? 0,
        slotsFilled: (m['slotsFilled'] as num?)?.toInt() ?? 0,
        applicantsCount: (m['applicants'] as num?)?.toInt() ?? 0,
        deadline: DateTime.tryParse((m['deadline'] ?? '') as String),
        guidelines: (m['guidelines'] ?? '') as String,
        criteria: CampaignCriteria(
          category: crit['category'] as String?,
          tiers: ((crit['tier'] ?? const []) as List).cast<String>(),
          languages: ((crit['language'] ?? const []) as List).cast<String>(),
          locations: ((crit['location'] ?? const []) as List).cast<String>(),
          minEngagement: (crit['minEngagement'] as num?)?.toDouble(),
        ),
        status: (m['status'] ?? 'live') as String,
        creditCost: (m['creditCost'] as num?)?.toInt() ?? 0,
        createdAt: DateTime.tryParse((m['createdAt'] ?? '') as String),
        publishedAt: DateTime.tryParse((m['createdAt'] ?? '') as String),
      );
    }

    for (final a in ((await _json('applications'))['applications'] as List).cast<Map>()) {
      final m = Map<String, dynamic>.from(a);
      final cmp = campaigns[m['campaignId']];
      if (cmp == null) continue;
      final metrics = m['metrics'] is Map ? Map<String, dynamic>.from(m['metrics'] as Map) : null;
      final views = (metrics?['views'] as num?)?.toInt() ?? 0;
      final likes = (metrics?['likes'] as num?)?.toInt() ?? 0;
      final comments = (metrics?['comments'] as num?)?.toInt() ?? 0;
      final appliedAt = DateTime.tryParse((m['appliedAt'] ?? '') as String);
      applications[m['id'] as String] = Application(
        id: m['id'] as String,
        campaign: cmp,
        creator: creators[m['creatorId']],
        status: (m['status'] ?? 'applied') as String,
        appliedAt: appliedAt,
        note: m['note'] as String?,
        creditCost: (m['creditCost'] as num?)?.toInt() ?? cmp.creditCost,
        liveLink: m['liveLink'] as String?,
        metrics: metrics == null
            ? null
            : PostMetrics(
                views: views,
                likes: likes,
                comments: comments,
                shares: (likes * 0.08).round(),
                saves: (likes * 0.15).round(),
                reach: (views * 0.82).round(),
                engagementRate: views == 0 ? 0 : double.parse(((likes + comments) / views * 100).toStringAsFixed(2)),
                capturedAt: DateTime.now().subtract(const Duration(hours: 2)),
                daily: [
                  for (var d = 0; d < 7; d++)
                    (
                      date: (appliedAt ?? DateTime.now()).add(Duration(days: 7 + d)),
                      views: (views * (0.30 - d * 0.035)).clamp(0, views).round(),
                    ),
                ],
              ),
        timeline: [
          for (final t in ((m['timeline'] ?? const []) as List).cast<Map>())
            TimelineEvent(event: t['event'] as String, at: DateTime.tryParse((t['at'] ?? '') as String)),
        ],
        payout: m['payoutAmount'] == null
            ? null
            : ApplicationPayout(
                amountPaise: _p(m['payoutAmount']),
                status: (m['payoutStatus'] ?? 'queued') as String,
                paidAt: m['payoutStatus'] == 'paid' ? DateTime.tryParse('2026-07-25') : null,
                utr: m['payoutStatus'] == 'paid' ? 'UTR7788123456' : null,
              ),
      );
    }
    for (final a in applications.values.where((a) => a.creator?.id == creatorId)) {
      final c = campaigns[a.campaign.id];
      if (c != null) campaigns[c.id] = c.copyWith(hasApplied: true);
    }

    final cj = await _json('credits');
    credits = Credits(
      balance: ((cj['balance'] as num?)?.toInt() ?? 0).clamp(0, (cj['monthlyFree'] as num?)?.toInt() ?? 100),
      monthlyFree: (cj['monthlyFree'] as num?)?.toInt() ?? 100,
      usedThisMonth: (cj['usedThisMonth'] as num?)?.toInt() ?? 0,
      resetsOn: DateTime.tryParse((cj['resetsOn'] ?? '') as String),
      history: [
        for (final h in ((cj['history'] ?? const []) as List).cast<Map>())
          if (!(h['reason'] as String).toLowerCase().startsWith('top-up'))
            CreditEntry(
              id: h['id'] as String,
              delta: (h['delta'] as num).toInt(),
              reason: (h['delta'] as num) < 0
                  ? 'application_spend'
                  : ((h['reason'] as String).toLowerCase().contains('monthly') ? 'monthly_free' : 'bonus'),
              label: h['reason'] as String,
              at: DateTime.tryParse((h['at'] ?? '') as String),
            ),
      ],
    );

    final pj = await _json('payouts');
    Payout payout(Map m) {
      final gross = _p(m['amount']);
      final commission = (gross * 0.05).round();
      final tds = (gross * 0.01).round();
      final title = (m['campaign'] ?? '') as String;
      return Payout(
        id: m['id'] as String,
        campaignId: campaigns.values.where((c) => title.startsWith(c.brand.name.split(' ').first)).firstOrNull?.id ?? '',
        campaignTitle: title,
        grossPaise: gross,
        commissionPaise: commission,
        tdsPaise: tds,
        netPaise: gross - commission - tds,
        status: (m['status'] ?? 'queued') as String,
        expectedAt: DateTime.tryParse((m['expectedAt'] ?? '') as String),
        paidAt: DateTime.tryParse((m['paidAt'] ?? '') as String),
        utr: m['utr'] as String?,
      );
    }

    final ps = Map<String, dynamic>.from(pj['summary'] as Map);
    payouts = Payouts(
      summary: PayoutSummary(
        lifetimeEarningsPaise: _p(ps['lifetimeEarnings']),
        pendingPaise: _p(ps['pending']),
        thisMonthPaise: _p(ps['thisMonth']),
        avgCycleDays: (ps['avgCycleDays'] as num?)?.toInt() ?? 0,
      ),
      upcoming: [for (final m in (pj['upcoming'] as List).cast<Map>()) payout(m)],
      history: [for (final m in (pj['history'] as List).cast<Map>()) payout(m)],
    );

    final dj = await _json('creator_dashboard');
    creatorDashboard = CreatorDashboard(
      lifetimeCampaigns: (dj['lifetimeCampaigns'] as num).toInt(),
      totalRevenuePaise: _p(dj['totalRevenue']),
      timeSavedHours: (dj['timeSavedHours'] as num).toInt(),
      trustScore: (dj['trustScore'] as num).toInt(),
      monthlyEarnings: [
        for (final e in (dj['monthlyEarnings'] as List).cast<Map>()) (month: e['month'] as String, valuePaise: _p(e['value'])),
      ],
      activity: [
        for (final e in (dj['activity'] as List).cast<Map>()) (text: e['text'] as String, at: DateTime.tryParse((e['at'] ?? '') as String)),
      ],
    );

    final hj = await _json('hashtags');
    hashtags = Hashtags(
      yourTop: [
        for (final h in (hj['yourTop'] as List).cast<Map>())
          HashtagTop(
            tag: h['tag'] as String,
            posts: (h['posts'] as num).toInt(),
            avgViews: (h['avgViews'] as num).toInt(),
            lift: (h['delta'] as num).toDouble(),
            lowEvidence: (h['posts'] as num) < 5,
          ),
      ],
      competitors: [
        for (final h in (hj['competitors'] as List).cast<Map>())
          HashtagCompetitor(tag: h['tag'] as String, creators: 1, avgViews: (h['avgViews'] as num).toInt(), lift: 0),
      ],
      trending: [
        for (final h in (hj['trending'] as List).cast<Map>())
          HashtagTrending(tag: h['tag'] as String, growth: (h['growth'] as num).toDouble(), region: (h['region'] ?? 'IN') as String),
      ],
    );

    for (final i in ((await _json('invoices'))['invoices'] as List).cast<Map>()) {
      invoices.add(
        Invoice(
          id: i['id'] as String,
          number: (i['id'] as String).toUpperCase().replaceAll('_', '-'),
          brandName: (i['brand'] ?? '') as String,
          campaignId: i['campaignId'] as String?,
          issuedAt: DateTime.tryParse((i['issuedAt'] ?? '') as String),
          amountPaise: _p(i['amount']),
          gstPaise: _p(i['gst']),
          totalPaise: _p(i['total']),
          status: (i['status'] ?? 'draft') as String,
        ),
      );
    }

    for (final t in ((await _json('portfolio_templates'))['templates'] as List).cast<Map>()) {
      templates.add(
        PortfolioTemplate(
          id: t['id'] as String,
          name: t['name'] as String,
          previewUrl: t['preview'] as String?,
          accent: (t['accent'] ?? '#111827') as String,
          layout: (t['layout'] ?? 'grid-2') as String,
        ),
      );
    }

    String roleKey(String label) =>
        brandRoleLabels.entries.where((e) => e.value.toLowerCase() == label.toLowerCase()).firstOrNull?.key ?? 'analyst';
    final tj = await _json('team');
    for (final t in (tj['team'] as List).cast<Map>()) {
      team.add(
        TeamMember(
          id: t['id'] as String,
          userId: 'u_${t['id']}',
          name: t['name'] as String,
          email: t['email'] as String,
          role: roleKey(t['role'] as String),
          avatarUrl: t['avatar'] as String?,
          lastActiveAt: DateTime.tryParse((t['lastActive'] ?? '') as String),
        ),
      );
    }
    for (final (i, t) in ((tj['pendingInvites'] ?? const []) as List).cast<Map>().indexed) {
      final sent = DateTime.tryParse((t['sentAt'] ?? '') as String);
      invites.add(
        TeamInvite(
          id: 'inv_$i',
          email: t['email'] as String,
          role: roleKey(t['role'] as String),
          sentAt: sent,
          expiresAt: sent?.add(const Duration(days: 7)),
        ),
      );
    }

    final nj = await _json('notifications');
    for (final audience in const ['creator', 'brand']) {
      notifications[audience] = [
        for (final n in ((nj[audience] ?? const []) as List).cast<Map>())
          AppNotification(
            id: n['id'] as String,
            type: (n['type'] ?? 'system') as String,
            title: n['title'] as String,
            body: n['body'] as String,
            read: n['read'] == true,
            at: DateTime.tryParse((n['at'] ?? '') as String),
            deepLink: switch (n['type']) {
              'shortlisted' => '/applications/app_01',
              'new_campaign' => '/campaigns/cmp_01',
              'applicant' => '/campaigns/cmp_01',
              _ => null,
            },
          ),
      ];
    }

    final rj = await _json('reports');
    final bd = Map<String, dynamic>.from(rj['brandDashboard'] as Map);
    final k = Map<String, dynamic>.from(bd['kpis'] as Map);
    brandDashboard = BrandDashboard(
      kpis: BrandKpis(
        liveCampaigns: (k['liveCampaigns'] as num).toInt(),
        totalApplicants: (k['totalApplicants'] as num).toInt(),
        activeCreators: (k['activeCreators'] as num).toInt(),
        totalReach: (k['totalReach'] as num).toInt(),
        totalEngagement: (k['totalEngagement'] as num).toInt(),
        spendMtdPaise: _p(k['spendMtd']),
      ),
      weeklyReach: [for (final d in (bd['weeklyReach'] as List).cast<Map>()) (day: d['day'] as String, value: (d['value'] as num).toInt())],
    );
    for (final r in (rj['perCampaign'] as List).cast<Map>()) {
      reports.add(
        CampaignReport(
          campaignId: r['campaignId'] as String,
          title: campaigns[r['campaignId']]?.title ?? r['campaignId'] as String,
          reach: (r['reach'] as num).toInt(),
          engagement: (r['engagement'] as num).toInt(),
          ctr: (r['ctr'] as num).toDouble(),
          posts: (r['posts'] as num).toInt(),
          cpePaise: _p(r['cpe']),
        ),
      );
    }
  }

  static BrandSummary _summary(BrandProfile? b, String id) => b == null
      ? BrandSummary(id: id, name: 'Brand')
      : BrandSummary(
          id: b.id,
          name: b.name,
          logoUrl: b.logoUrl,
          coverUrl: b.coverUrl,
          category: b.category,
          city: b.city,
          verified: b.verified,
          rating: b.rating,
        );

  BrandSummary brandSummary(String id) => _summary(brands[id], id);

  CreatorProfile get me => creators[creatorId]!;
  BrandProfile get myBrand => brands[brandId]!;

  CreatorPublic publicCreator(CreatorProfile c) => CreatorPublic.fromJson(
    c.toJson()
      ..remove('email')
      ..remove('whatsapp')
      ..remove('socials')
      ..remove('bio')
      ..remove('ratePaise')
      ..remove('kycStatus'),
  );

  Application forBrand(Application a) => Application.fromJson(
    a.toJson()
      ..['creator'] = a.creator == null
          ? null
          : publicCreator(a.creator is CreatorProfile ? a.creator! as CreatorProfile : creators[a.creator!.id] ?? me).toJson(),
  );

  Application forCreator(Application a) => Application.fromJson(a.toJson()..remove('creator'));
}

extension MockJobs on MockDb {
  static final Map<String, int> _polls = {};
  static final Map<String, String> _kinds = {};

  String createJob(String kind) {
    final id = nextId('job');
    _polls[id] = 0;
    _kinds[id] = kind;
    return id;
  }

  Job pollJob(String id) {
    final n = (_polls[id] ?? 1) + 1;
    _polls[id] = n;
    if (n < 2) return Job(id: id, status: 'running');
    final ext = (_kinds[id] ?? 'pdf').endsWith('xlsx')
        ? 'xlsx'
        : (_kinds[id] ?? 'pdf').endsWith('csv')
        ? 'csv'
        : 'pdf';
    return Job(id: id, status: 'done', resultUrl: 'https://files.velvetpitch.in/mock/$id.$ext');
  }
}
