import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:dio/dio.dart';

import '../models/creator_tools.dart';
import '../models/models.dart';
import '../network/api_client.dart';
import '../network/api_exception.dart';

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

class ExportFile {
  final Uint8List bytes;
  final String name;
  final String mime;
  const ExportFile({required this.bytes, required this.name, required this.mime});
}

abstract interface class CreatorToolsRepository {
  Future<MediaKit> mediaKit();
  Future<MediaKit> regenerateMediaKit();
  Future<List<CalendarItem>> calendar(DateTime from, DateTime to);
  Future<CalendarItem> createCalendarItem(CalendarDraft d);
  Future<CalendarItem> updateCalendarItem(String id, Json patch);
  Future<void> deleteCalendarItem(String id);
  Future<CalendarFeed> calendarFeed();
  Future<CalendarFeed> rotateCalendarFeed();
  Future<Earnings> earnings(String? fy);
  Future<ExportFile> exportEarnings(String fy, String format);
  Future<BioSettings> bio();
  Future<BioLink> addBioLink(String title, String url);
  Future<BioLink> updateBioLink(String id, {String? title, String? url, bool? active});
  Future<void> deleteBioLink(String id);
  Future<List<BioLink>> reorderBioLinks(List<String> ids);
  Future<String> setBioTheme(String theme);
  Future<BioAnalytics> bioAnalytics({int days = 30});
  Future<PublicBio> publicBio(String handle);
  Future<void> clickBioLink(String id);
  Future<Map<String, Flair>> flair(List<String> ids);
}

class HttpCreatorToolsRepository implements CreatorToolsRepository {
  HttpCreatorToolsRepository(this._api);
  final ApiClient _api;

  static String _day(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  @override
  Future<MediaKit> mediaKit() async => MediaKit.fromJson(_o(await _api.get('/creator-tools/media-kit')));

  @override
  Future<MediaKit> regenerateMediaKit() async => MediaKit.fromJson(_o(await _api.post('/creator-tools/media-kit/regenerate')));

  @override
  Future<List<CalendarItem>> calendar(DateTime from, DateTime to) async {
    final v = _o(await _api.get('/creator-tools/calendar', query: {'from': _day(from), 'to': _day(to)}));
    return jList(v, 'items', CalendarItem.fromJson);
  }

  @override
  Future<CalendarItem> createCalendarItem(CalendarDraft d) async =>
      CalendarItem.fromJson(_o(await _api.post('/creator-tools/calendar', body: compact(d.toJson()))));

  @override
  Future<CalendarItem> updateCalendarItem(String id, Json patch) async =>
      CalendarItem.fromJson(_o(await _api.patch('/creator-tools/calendar/${Uri.encodeComponent(id)}', body: patch)));

  @override
  Future<void> deleteCalendarItem(String id) async => _api.delete('/creator-tools/calendar/${Uri.encodeComponent(id)}');

  @override
  Future<CalendarFeed> calendarFeed() async => CalendarFeed.fromJson(_o(await _api.get('/creator-tools/calendar/feed')));

  @override
  Future<CalendarFeed> rotateCalendarFeed() async => CalendarFeed.fromJson(_o(await _api.post('/creator-tools/calendar/feed/rotate')));

  @override
  Future<Earnings> earnings(String? fy) async => Earnings.fromJson(_o(await _api.get('/creator-tools/earnings', query: {'fy': ?fy})));

  @override
  Future<ExportFile> exportEarnings(String fy, String format) async {
    try {
      final r = await _api.dio.get<List<int>>(
        '/creator-tools/earnings/export',
        queryParameters: {'fy': fy, 'format': format},
        options: Options(responseType: ResponseType.bytes),
      );
      return ExportFile(
        bytes: Uint8List.fromList(r.data ?? const []),
        name: 'earnings-$fy.$format',
        mime: format == 'pdf' ? 'application/pdf' : 'text/csv',
      );
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  @override
  Future<BioSettings> bio() async => BioSettings.fromJson(_o(await _api.get('/creator-tools/bio')));

  @override
  Future<BioLink> addBioLink(String title, String url) async =>
      BioLink.fromJson(_o(await _api.post('/creator-tools/bio/links', body: {'title': title, 'url': url})));

  @override
  Future<BioLink> updateBioLink(String id, {String? title, String? url, bool? active}) async => BioLink.fromJson(
    _o(await _api.patch('/creator-tools/bio/links/${Uri.encodeComponent(id)}', body: {'title': ?title, 'url': ?url, 'active': ?active})),
  );

  @override
  Future<void> deleteBioLink(String id) async => _api.delete('/creator-tools/bio/links/${Uri.encodeComponent(id)}');

  @override
  Future<List<BioLink>> reorderBioLinks(List<String> ids) async =>
      jList(_o(await _api.put('/creator-tools/bio/links/order', body: {'ids': ids})), 'links', BioLink.fromJson);

  @override
  Future<String> setBioTheme(String theme) async => jStr(_o(await _api.put('/creator-tools/bio/theme', body: {'theme': theme})), 'theme', theme);

  @override
  Future<BioAnalytics> bioAnalytics({int days = 30}) async =>
      BioAnalytics.fromJson(_o(await _api.get('/creator-tools/bio/analytics', query: {'days': days})));

  @override
  Future<PublicBio> publicBio(String handle) async => PublicBio.fromJson(
    _o(await _api.get('/creator-tools/public/bio/${Uri.encodeComponent(handle.trim().replaceFirst('@', '').toLowerCase())}', auth: false)),
  );

  @override
  Future<void> clickBioLink(String id) async => _api.post('/creator-tools/public/bio/links/${Uri.encodeComponent(id)}/click', auth: false);

  @override
  Future<Map<String, Flair>> flair(List<String> ids) async {
    if (ids.isEmpty) return const {};
    final items = _o(_o(await _api.get('/creator-tools/flair', query: {'ids': ids.join(',')}))['items']);
    return {for (final e in items.entries) e.key: Flair.fromJson(_o(e.value))};
  }
}

class MockCreatorToolsRepository implements CreatorToolsRepository {
  static final List<CalendarItem> _items = _seedCalendar();
  static final List<BioLink> _links = [
    const BioLink(id: 'bl1', title: 'Latest YouTube vlog', url: 'https://youtube.com/@aanya', position: 0, clicks: 214),
    const BioLink(id: 'bl2', title: 'Skincare routine — shop my picks', url: 'https://example.com/shop', position: 1, clicks: 132),
    const BioLink(id: 'bl3', title: 'Book a collab', url: 'https://velvetpitch.in/c/?handle=aanya', position: 2, clicks: 58),
    const BioLink(id: 'bl4', title: 'Old giveaway', url: 'https://example.com/giveaway', position: 3, active: false, clicks: 9),
  ];
  static String _theme = 'velvet';
  static String _feedToken = 'mock-feed-token';
  static int _seq = 100;

  static List<CalendarItem> _seedCalendar() {
    final now = DateTime.now();
    final d = DateTime(now.year, now.month, now.day);
    return [
      CalendarItem(
        id: 'app:a1',
        source: 'deliverable',
        title: 'Glow Serum launch reel',
        platform: 'instagram',
        startsAt: d.add(const Duration(days: 2, hours: 18)),
        applicationId: 'a1',
        campaignId: 'c1',
        brandName: 'Lumière Skin',
      ),
      CalendarItem(
        id: 'app:a2',
        source: 'deliverable',
        title: 'Monsoon sneaker drop',
        platform: 'youtube',
        startsAt: d.add(const Duration(days: 9, hours: 12)),
        applicationId: 'a2',
        campaignId: 'c2',
        brandName: 'Stride Co.',
      ),
      CalendarItem(
        id: 'ci1',
        source: 'planned_post',
        title: 'GRWM: wedding season',
        platform: 'instagram',
        startsAt: d.add(const Duration(days: 1, hours: 19)),
        remindAt: d.add(const Duration(days: 1, hours: 18)),
      ),
      CalendarItem(id: 'ci2', source: 'reminder', title: 'Send invoice to Stride Co.', startsAt: d.add(const Duration(days: 4)), allDay: true),
      CalendarItem(
        id: 'ci3',
        source: 'planned_post',
        title: 'Café hopping vlog',
        platform: 'youtube',
        startsAt: d.subtract(const Duration(days: 3)).add(const Duration(hours: 17)),
        done: true,
      ),
    ];
  }

  static const _platforms = [('instagram', 182000), ('youtube', 64000)];

  @override
  Future<MediaKit> mediaKit() async => MediaKit(
    token: 'mk-demo',
    shareUrl: 'https://velvetpitch.in/mk/?t=mk-demo',
    data: MediaKitData(
      creator: const MediaKitCreator(
        name: 'Aanya Kapoor',
        handle: 'aanya',
        bio: 'Beauty & lifestyle storyteller from Mumbai. Honest reviews, soft aesthetics.',
        category: 'Beauty',
        city: 'Mumbai',
        tier: 'micro',
        verified: true,
      ),
      stats: const MediaKitStats(followers: 246000, engagementRate: 4.8, avgViews: 58000, collabs: 23, rating: 4.9, ratingCount: 17),
      platforms: _platforms,
      languages: const ['English', 'Hindi'],
      rateCard: const [('Instagram reel', 3500000), ('Story set (3)', 1200000), ('YouTube integration', 6000000)],
      portfolio: const [
        PortfolioItem(id: 'p1', brandName: 'Lumière Skin', title: 'Night routine reel', views: 120000),
        PortfolioItem(id: 'p2', brandName: 'Stride Co.', title: 'Sneaker styling', views: 86000),
        PortfolioItem(id: 'p3', brandName: 'Chai Point', title: 'Morning ritual', views: 64000),
      ],
      pastCollabs: [
        MediaKitCollab(campaignTitle: 'Festive glow edit', brandName: 'Lumière Skin', completedAt: DateTime.now().subtract(const Duration(days: 20))),
        MediaKitCollab(campaignTitle: 'Run the city', brandName: 'Stride Co.', completedAt: DateTime.now().subtract(const Duration(days: 64))),
      ],
      flair: _mockFlair('me'),
      contactUrl: 'https://velvetpitch.in/c/?handle=aanya',
    ),
  );

  @override
  Future<MediaKit> regenerateMediaKit() async {
    await Future<void>.delayed(const Duration(milliseconds: 700));
    final k = await mediaKit();
    return MediaKit(token: k.token, shareUrl: k.shareUrl, pdfUrl: 'https://velvetpitch.in/mk/?t=mk-demo', generatedAt: DateTime.now(), data: k.data);
  }

  @override
  Future<List<CalendarItem>> calendar(DateTime from, DateTime to) async =>
      _items.where((e) => !e.startsAt.isBefore(from) && e.startsAt.isBefore(to)).toList()..sort((a, b) => a.startsAt.compareTo(b.startsAt));

  @override
  Future<CalendarItem> createCalendarItem(CalendarDraft d) async {
    final item = CalendarItem(
      id: 'ci${_seq++}',
      source: d.kind,
      title: d.title,
      notes: d.notes,
      platform: d.platform,
      startsAt: d.startsAt,
      allDay: d.allDay,
      remindAt: d.remindMinutesBefore == null ? null : d.startsAt.subtract(Duration(minutes: d.remindMinutesBefore!)),
    );
    _items.add(item);
    return item;
  }

  @override
  Future<CalendarItem> updateCalendarItem(String id, Json patch) async {
    final i = _items.indexWhere((e) => e.id == id);
    if (i < 0) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Item not found');
    final o = _items[i];
    final startsAt = patch['startsAt'] is String ? DateTime.parse(patch['startsAt'] as String).toLocal() : o.startsAt;
    final rm = patch.containsKey('remindMinutesBefore') ? patch['remindMinutesBefore'] as int? : o.remindMinutesBefore;
    final n = CalendarItem(
      id: o.id,
      source: (patch['kind'] as String?) ?? o.source,
      title: (patch['title'] as String?) ?? o.title,
      notes: patch.containsKey('notes') ? patch['notes'] as String? : o.notes,
      platform: patch.containsKey('platform') ? patch['platform'] as String? : o.platform,
      startsAt: startsAt,
      allDay: (patch['allDay'] as bool?) ?? o.allDay,
      done: (patch['done'] as bool?) ?? o.done,
      remindAt: rm == null ? null : startsAt.subtract(Duration(minutes: rm)),
    );
    _items[i] = n;
    return n;
  }

  @override
  Future<void> deleteCalendarItem(String id) async => _items.removeWhere((e) => e.id == id);

  @override
  Future<CalendarFeed> calendarFeed() async => CalendarFeed(url: 'https://api.velvetpitch.in/v1/creator-tools/ics/$_feedToken.ics', token: _feedToken);

  @override
  Future<CalendarFeed> rotateCalendarFeed() async {
    _feedToken = 'mock-${Random().nextInt(1 << 32).toRadixString(16)}';
    return calendarFeed();
  }

  @override
  Future<Earnings> earnings(String? fy) async {
    final f = fy ?? '2026-27';
    final start = int.tryParse(f.split('-').first) ?? 2026;
    final r = Random(start);
    final months = [
      for (var i = 0; i < 12; i++)
        () {
          final m = DateTime(start, 4 + i);
          final g = m.isAfter(DateTime.now()) ? 0 : 1500000 + r.nextInt(6000000);
          final net = (g * 0.82).round();
          final paid = i < 6 ? net : (net * 0.4).round();
          return EarningsMonth(
            month: '${m.year}-${m.month.toString().padLeft(2, '0')}',
            grossPaise: g,
            netPaise: net,
            paidPaise: paid,
            pendingPaise: net - paid,
          );
        }(),
    ];
    final gross = months.fold(0, (a, m) => a + m.grossPaise);
    final net = months.fold(0, (a, m) => a + m.netPaise);
    final paid = months.fold(0, (a, m) => a + m.paidPaise);
    final tds = (gross * 0.1).round();
    return Earnings(
      fy: f,
      fys: const ['2026-27', '2025-26', '2024-25'],
      totals: EarningsTotals(grossPaise: gross, commissionPaise: (gross * 0.08).round(), tdsPaise: tds, netPaise: net, paidPaise: paid, pendingPaise: net - paid),
      monthly: months,
      byBrand: [
        EarningsBrand(brandName: 'Lumière Skin', count: 4, grossPaise: (gross * 0.45).round(), netPaise: (net * 0.45).round()),
        EarningsBrand(brandName: 'Stride Co.', count: 3, grossPaise: (gross * 0.35).round(), netPaise: (net * 0.35).round()),
        EarningsBrand(brandName: 'Chai Point', count: 2, grossPaise: (gross * 0.2).round(), netPaise: (net * 0.2).round()),
      ],
      tax: EarningsTax(
        tdsPaise: tds,
        tdsBySection: [('194R', (tds * 0.7).round()), ('194J', (tds * 0.3).round())],
        gstInvoicedPaise: (gross * 0.18).round(),
        invoicedPaise: gross,
        invoiceCount: 9,
      ),
      payouts: [
        EarningsPayout(
          id: 'po1',
          campaignTitle: 'Festive glow edit',
          brandName: 'Lumière Skin',
          status: 'paid',
          grossPaise: 3500000,
          tdsPaise: 350000,
          netPaise: 2870000,
          paidAt: DateTime.now().subtract(const Duration(days: 12)),
        ),
        EarningsPayout(
          id: 'po2',
          campaignTitle: 'Run the city',
          brandName: 'Stride Co.',
          status: 'processing',
          grossPaise: 6000000,
          tdsPaise: 600000,
          netPaise: 4920000,
          expectedAt: DateTime.now().add(const Duration(days: 5)),
        ),
        EarningsPayout(
          id: 'po3',
          campaignTitle: 'Morning ritual',
          brandName: 'Chai Point',
          status: 'queued',
          grossPaise: 1200000,
          tdsPaise: 120000,
          netPaise: 984000,
          expectedAt: DateTime.now().add(const Duration(days: 11)),
        ),
      ],
    );
  }

  @override
  Future<ExportFile> exportEarnings(String fy, String format) async {
    final e = await earnings(fy);
    final csv = [
      'campaign,brand,status,gross,tds,net',
      for (final p in e.payouts) '${p.campaignTitle},${p.brandName},${p.status},${p.grossPaise / 100},${p.tdsPaise / 100},${p.netPaise / 100}',
    ].join('\n');
    return ExportFile(
      bytes: Uint8List.fromList(utf8.encode(csv)),
      name: 'earnings-$fy.${format == 'pdf' ? 'csv' : format}',
      mime: 'text/csv',
    );
  }

  @override
  Future<BioSettings> bio() async => BioSettings(
    theme: _theme,
    themesAllowed: false,
    themes: const ['velvet', 'noir', 'rose_gold', 'aurora', 'pearl'],
    links: List.of(_links),
  );

  @override
  Future<BioLink> addBioLink(String title, String url) async {
    if (_links.length >= 30) throw const ApiException(status: 400, code: 'LIMIT_REACHED', message: 'You can add up to 30 links');
    final l = BioLink(id: 'bl${_seq++}', title: title, url: url, position: _links.length);
    _links.add(l);
    return l;
  }

  @override
  Future<BioLink> updateBioLink(String id, {String? title, String? url, bool? active}) async {
    final i = _links.indexWhere((e) => e.id == id);
    _links[i] = _links[i].copyWith(title: title, url: url, active: active);
    return _links[i];
  }

  @override
  Future<void> deleteBioLink(String id) async => _links.removeWhere((e) => e.id == id);

  @override
  Future<List<BioLink>> reorderBioLinks(List<String> ids) async {
    final byId = {for (final l in _links) l.id: l};
    final next = [for (var i = 0; i < ids.length; i++) byId[ids[i]]!.copyWith(position: i)];
    _links
      ..clear()
      ..addAll(next);
    return List.of(_links);
  }

  @override
  Future<String> setBioTheme(String theme) async {
    if (theme != 'velvet') {
      throw const ApiException(status: 402, code: 'ENTITLEMENT_REQUIRED', message: 'Profile themes need Creator Pro');
    }
    return _theme = theme;
  }

  @override
  Future<BioAnalytics> bioAnalytics({int days = 30}) async {
    final r = Random(days);
    final now = DateTime.now();
    final series = [for (var i = days - 1; i >= 0; i--) (now.subtract(Duration(days: i)) as DateTime?, r.nextInt(40))];
    return BioAnalytics(
      total: series.fold(0, (a, e) => a + e.$2),
      days: series,
      links: [for (final l in _links) (l.id, l.title, l.clicks)],
    );
  }

  @override
  Future<PublicBio> publicBio(String handle) async => PublicBio(
    theme: _theme,
    links: [for (final l in _links.where((e) => e.active)) l],
    flair: _mockFlair(handle),
  );

  @override
  Future<void> clickBioLink(String id) async {}

  static Flair _mockFlair(String id) {
    final h = id.codeUnits.fold(0, (a, c) => a + c);
    return Flair(
      pro: h % 2 == 0,
      streak: h % 7,
      achievements: [
        if (h % 3 != 1) const FlairAchievement(key: 'first_collab', title: 'First collab'),
        if (h % 4 == 0) const FlairAchievement(key: 'five_star', title: '5-star streak'),
      ],
    );
  }

  @override
  Future<Map<String, Flair>> flair(List<String> ids) async => {for (final id in ids) id: _mockFlair(id)};
}
