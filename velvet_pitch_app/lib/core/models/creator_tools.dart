import 'creator.dart';
import 'json.dart';

List<T> _l<T>(dynamic v, T Function(Json) f) => v is List ? v.whereType<Map>().map((e) => f(Map<String, dynamic>.from(e))).toList() : <T>[];

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

class FlairAchievement {
  final String key;
  final String title;
  const FlairAchievement({required this.key, required this.title});
  factory FlairAchievement.fromJson(Json j) => FlairAchievement(key: jStr(j, 'key'), title: jStr(j, 'title'));
}

class Flair {
  final bool pro;
  final int streak;
  final List<FlairAchievement> achievements;
  const Flair({this.pro = false, this.streak = 0, this.achievements = const []});
  factory Flair.fromJson(Json j) => Flair(
    pro: jBool(j, 'pro'),
    streak: jInt(j, 'streak'),
    achievements: _l(j['achievements'], FlairAchievement.fromJson),
  );
  bool get isEmpty => !pro && streak < 3 && achievements.isEmpty;
}

class MediaKitCreator {
  final String name;
  final String handle;
  final String? avatarUrl;
  final String? coverUrl;
  final String bio;
  final String category;
  final String city;
  final String tier;
  final bool verified;
  const MediaKitCreator({
    this.name = '',
    this.handle = '',
    this.avatarUrl,
    this.coverUrl,
    this.bio = '',
    this.category = '',
    this.city = '',
    this.tier = '',
    this.verified = false,
  });
  factory MediaKitCreator.fromJson(Json j) => MediaKitCreator(
    name: jStr(j, 'name'),
    handle: jStr(j, 'handle'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    coverUrl: jStrN(j, 'coverUrl'),
    bio: jStr(j, 'bio'),
    category: jStr(j, 'category'),
    city: jStr(j, 'city'),
    tier: jStr(j, 'tier'),
    verified: jBool(j, 'verified'),
  );
}

class MediaKitStats {
  final int followers;
  final double engagementRate;
  final int avgViews;
  final int collabs;
  final double rating;
  final int ratingCount;
  const MediaKitStats({this.followers = 0, this.engagementRate = 0, this.avgViews = 0, this.collabs = 0, this.rating = 0, this.ratingCount = 0});
  factory MediaKitStats.fromJson(Json j) => MediaKitStats(
    followers: jInt(j, 'followers'),
    engagementRate: jDouble(j, 'engagementRate'),
    avgViews: jInt(j, 'avgViews'),
    collabs: jInt(j, 'collabs'),
    rating: jDouble(j, 'rating'),
    ratingCount: jInt(j, 'ratingCount'),
  );
}

class MediaKitCollab {
  final String campaignTitle;
  final String brandName;
  final DateTime? completedAt;
  const MediaKitCollab({required this.campaignTitle, required this.brandName, this.completedAt});
  factory MediaKitCollab.fromJson(Json j) =>
      MediaKitCollab(campaignTitle: jStr(j, 'campaignTitle'), brandName: jStr(j, 'brandName'), completedAt: jDate(j, 'completedAt'));
}

class MediaKitData {
  final MediaKitCreator creator;
  final MediaKitStats stats;
  final List<(String, int)> platforms;
  final List<String> languages;
  final List<(String, int)> rateCard;
  final List<PortfolioItem> portfolio;
  final List<MediaKitCollab> pastCollabs;
  final Flair flair;
  final String contactUrl;
  const MediaKitData({
    this.creator = const MediaKitCreator(),
    this.stats = const MediaKitStats(),
    this.platforms = const [],
    this.languages = const [],
    this.rateCard = const [],
    this.portfolio = const [],
    this.pastCollabs = const [],
    this.flair = const Flair(),
    this.contactUrl = '',
  });
  factory MediaKitData.fromJson(Json j) {
    final a = _o(j['audience']);
    return MediaKitData(
      creator: MediaKitCreator.fromJson(_o(j['creator'])),
      stats: MediaKitStats.fromJson(_o(j['stats'])),
      platforms: _l(a['platforms'], (e) => (jStr(e, 'platform'), jInt(e, 'followers'))),
      languages: jStrList(a, 'languages'),
      rateCard: _l(j['rateCard'], (e) => (jStr(e, 'label'), jInt(e, 'pricePaise'))),
      portfolio: _l(j['portfolio'], PortfolioItem.fromJson),
      pastCollabs: _l(j['pastCollabs'], MediaKitCollab.fromJson),
      flair: Flair.fromJson(_o(j['flair'])),
      contactUrl: jStr(j, 'contactUrl'),
    );
  }
}

class MediaKit {
  final String token;
  final String shareUrl;
  final String? pdfUrl;
  final DateTime? generatedAt;
  final MediaKitData data;
  const MediaKit({this.token = '', this.shareUrl = '', this.pdfUrl, this.generatedAt, this.data = const MediaKitData()});
  factory MediaKit.fromJson(Json j) => MediaKit(
    token: jStr(j, 'token'),
    shareUrl: jStr(j, 'shareUrl'),
    pdfUrl: jStrN(j, 'pdfUrl'),
    generatedAt: jDate(j, 'generatedAt'),
    data: MediaKitData.fromJson(_o(j['data'])),
  );
}

class CalendarItem {
  final String id;
  final String source;
  final String title;
  final String? notes;
  final String? platform;
  final DateTime startsAt;
  final bool allDay;
  final bool done;
  final DateTime? remindAt;
  final String? applicationId;
  final String? campaignId;
  final String? brandName;
  const CalendarItem({
    required this.id,
    required this.source,
    required this.title,
    this.notes,
    this.platform,
    required this.startsAt,
    this.allDay = false,
    this.done = false,
    this.remindAt,
    this.applicationId,
    this.campaignId,
    this.brandName,
  });
  factory CalendarItem.fromJson(Json j) => CalendarItem(
    id: jStr(j, 'id'),
    source: jStr(j, 'source', 'planned_post'),
    title: jStr(j, 'title'),
    notes: jStrN(j, 'notes'),
    platform: jStrN(j, 'platform'),
    startsAt: jDate(j, 'startsAt') ?? DateTime.now(),
    allDay: jBool(j, 'allDay'),
    done: jBool(j, 'done'),
    remindAt: jDate(j, 'remindAt'),
    applicationId: jStrN(j, 'applicationId'),
    campaignId: jStrN(j, 'campaignId'),
    brandName: jStrN(j, 'brandName'),
  );
  bool get isDeliverable => source == 'deliverable';
  int? get remindMinutesBefore => remindAt == null ? null : startsAt.difference(remindAt!).inMinutes;
}

class CalendarDraft {
  final String title;
  final String? notes;
  final String kind;
  final String? platform;
  final DateTime startsAt;
  final bool allDay;
  final int? remindMinutesBefore;
  const CalendarDraft({
    required this.title,
    this.notes,
    required this.kind,
    this.platform,
    required this.startsAt,
    this.allDay = false,
    this.remindMinutesBefore,
  });
  Json toJson() => {
    'title': title,
    'notes': notes,
    'kind': kind,
    'platform': platform,
    'startsAt': tsOut(startsAt),
    'allDay': allDay,
    'remindMinutesBefore': remindMinutesBefore,
  };
}

class CalendarFeed {
  final String url;
  final String token;
  const CalendarFeed({required this.url, required this.token});
  factory CalendarFeed.fromJson(Json j) => CalendarFeed(url: jStr(j, 'url'), token: jStr(j, 'token'));
  String get webcalUrl => url.replaceFirst(RegExp(r'^https?://'), 'webcal://');
}

class EarningsTotals {
  final int grossPaise;
  final int commissionPaise;
  final int tdsPaise;
  final int netPaise;
  final int paidPaise;
  final int pendingPaise;
  const EarningsTotals({this.grossPaise = 0, this.commissionPaise = 0, this.tdsPaise = 0, this.netPaise = 0, this.paidPaise = 0, this.pendingPaise = 0});
  factory EarningsTotals.fromJson(Json j) => EarningsTotals(
    grossPaise: jInt(j, 'grossPaise'),
    commissionPaise: jInt(j, 'commissionPaise'),
    tdsPaise: jInt(j, 'tdsPaise'),
    netPaise: jInt(j, 'netPaise'),
    paidPaise: jInt(j, 'paidPaise'),
    pendingPaise: jInt(j, 'pendingPaise'),
  );
}

class EarningsMonth {
  final String month;
  final int grossPaise;
  final int netPaise;
  final int paidPaise;
  final int pendingPaise;
  const EarningsMonth({required this.month, this.grossPaise = 0, this.netPaise = 0, this.paidPaise = 0, this.pendingPaise = 0});
  factory EarningsMonth.fromJson(Json j) => EarningsMonth(
    month: jStr(j, 'month'),
    grossPaise: jInt(j, 'grossPaise'),
    netPaise: jInt(j, 'netPaise'),
    paidPaise: jInt(j, 'paidPaise'),
    pendingPaise: jInt(j, 'pendingPaise'),
  );
}

class EarningsBrand {
  final String brandName;
  final int count;
  final int grossPaise;
  final int netPaise;
  const EarningsBrand({required this.brandName, this.count = 0, this.grossPaise = 0, this.netPaise = 0});
  factory EarningsBrand.fromJson(Json j) =>
      EarningsBrand(brandName: jStr(j, 'brandName'), count: jInt(j, 'count'), grossPaise: jInt(j, 'grossPaise'), netPaise: jInt(j, 'netPaise'));
}

class EarningsTax {
  final int tdsPaise;
  final List<(String, int)> tdsBySection;
  final int gstInvoicedPaise;
  final int invoicedPaise;
  final int invoiceCount;
  const EarningsTax({this.tdsPaise = 0, this.tdsBySection = const [], this.gstInvoicedPaise = 0, this.invoicedPaise = 0, this.invoiceCount = 0});
  factory EarningsTax.fromJson(Json j) => EarningsTax(
    tdsPaise: jInt(j, 'tdsPaise'),
    tdsBySection: _l(j['tdsBySection'], (e) => (jStr(e, 'section'), jInt(e, 'paise'))),
    gstInvoicedPaise: jInt(j, 'gstInvoicedPaise'),
    invoicedPaise: jInt(j, 'invoicedPaise'),
    invoiceCount: jInt(j, 'invoiceCount'),
  );
}

class EarningsPayout {
  final String id;
  final String campaignTitle;
  final String brandName;
  final String status;
  final int grossPaise;
  final int tdsPaise;
  final int netPaise;
  final DateTime? paidAt;
  final DateTime? expectedAt;
  const EarningsPayout({
    required this.id,
    required this.campaignTitle,
    this.brandName = '',
    this.status = '',
    this.grossPaise = 0,
    this.tdsPaise = 0,
    this.netPaise = 0,
    this.paidAt,
    this.expectedAt,
  });
  factory EarningsPayout.fromJson(Json j) => EarningsPayout(
    id: jStr(j, 'id'),
    campaignTitle: jStr(j, 'campaignTitle'),
    brandName: jStr(j, 'brandName'),
    status: jStr(j, 'status'),
    grossPaise: jInt(j, 'grossPaise'),
    tdsPaise: jInt(j, 'tdsPaise'),
    netPaise: jInt(j, 'netPaise'),
    paidAt: jDate(j, 'paidAt'),
    expectedAt: jDate(j, 'expectedAt'),
  );
}

class Earnings {
  final String fy;
  final List<String> fys;
  final EarningsTotals totals;
  final List<EarningsMonth> monthly;
  final List<EarningsBrand> byBrand;
  final EarningsTax tax;
  final List<EarningsPayout> payouts;
  const Earnings({
    required this.fy,
    this.fys = const [],
    this.totals = const EarningsTotals(),
    this.monthly = const [],
    this.byBrand = const [],
    this.tax = const EarningsTax(),
    this.payouts = const [],
  });
  factory Earnings.fromJson(Json j) => Earnings(
    fy: jStr(j, 'fy'),
    fys: jStrList(j, 'fys'),
    totals: EarningsTotals.fromJson(_o(j['totals'])),
    monthly: _l(j['monthly'], EarningsMonth.fromJson),
    byBrand: _l(j['byBrand'], EarningsBrand.fromJson),
    tax: EarningsTax.fromJson(_o(j['tax'])),
    payouts: _l(j['payouts'], EarningsPayout.fromJson),
  );
}

class BioLink {
  final String id;
  final String title;
  final String url;
  final int position;
  final bool active;
  final int clicks;
  const BioLink({required this.id, required this.title, required this.url, this.position = 0, this.active = true, this.clicks = 0});
  factory BioLink.fromJson(Json j) => BioLink(
    id: jStr(j, 'id'),
    title: jStr(j, 'title'),
    url: jStr(j, 'url'),
    position: jInt(j, 'position'),
    active: jBool(j, 'active', true),
    clicks: jInt(j, 'clicks'),
  );
  BioLink copyWith({String? title, String? url, int? position, bool? active, int? clicks}) => BioLink(
    id: id,
    title: title ?? this.title,
    url: url ?? this.url,
    position: position ?? this.position,
    active: active ?? this.active,
    clicks: clicks ?? this.clicks,
  );
}

class BioSettings {
  final String theme;
  final bool themesAllowed;
  final List<String> themes;
  final List<BioLink> links;
  const BioSettings({this.theme = 'velvet', this.themesAllowed = false, this.themes = const [], this.links = const []});
  factory BioSettings.fromJson(Json j) => BioSettings(
    theme: jStr(j, 'theme', 'velvet'),
    themesAllowed: jBool(j, 'themesAllowed'),
    themes: jStrList(j, 'themes'),
    links: _l(j['links'], BioLink.fromJson),
  );
}

class BioAnalytics {
  final int total;
  final List<(DateTime?, int)> days;
  final List<(String, String, int)> links;
  const BioAnalytics({this.total = 0, this.days = const [], this.links = const []});
  factory BioAnalytics.fromJson(Json j) => BioAnalytics(
    total: jInt(j, 'total'),
    days: _l(j['days'], (e) => (jDate(e, 'day'), jInt(e, 'clicks'))),
    links: _l(j['links'], (e) => (jStr(e, 'id'), jStr(e, 'title'), jInt(e, 'clicks'))),
  );
}

class PublicBio {
  final String theme;
  final List<BioLink> links;
  final Flair flair;
  const PublicBio({this.theme = 'velvet', this.links = const [], this.flair = const Flair()});
  factory PublicBio.fromJson(Json j) =>
      PublicBio(theme: jStr(j, 'theme', 'velvet'), links: _l(j['links'], BioLink.fromJson), flair: Flair.fromJson(_o(j['flair'])));
}
