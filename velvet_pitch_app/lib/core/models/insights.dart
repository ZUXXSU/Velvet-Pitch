import 'json.dart';

class CreatorDashboard {
  final int lifetimeCampaigns;
  final int totalRevenuePaise;
  final int timeSavedHours;
  final int trustScore;
  final List<({String month, int valuePaise})> monthlyEarnings;
  final List<({String text, DateTime? at})> activity;

  const CreatorDashboard({
    required this.lifetimeCampaigns,
    required this.totalRevenuePaise,
    required this.timeSavedHours,
    required this.trustScore,
    this.monthlyEarnings = const [],
    this.activity = const [],
  });

  factory CreatorDashboard.fromJson(Json j) => CreatorDashboard(
    lifetimeCampaigns: jInt(j, 'lifetimeCampaigns'),
    totalRevenuePaise: jInt(j, 'totalRevenuePaise'),
    timeSavedHours: jInt(j, 'timeSavedHours'),
    trustScore: jInt(j, 'trustScore'),
    monthlyEarnings: jList(j, 'monthlyEarnings', (m) => (month: jStr(m, 'month'), valuePaise: jInt(m, 'valuePaise'))),
    activity: jList(j, 'activity', (a) => (text: jStr(a, 'text'), at: jDate(a, 'at'))),
  );

  Json toJson() => {
    'lifetimeCampaigns': lifetimeCampaigns,
    'totalRevenuePaise': totalRevenuePaise,
    'timeSavedHours': timeSavedHours,
    'trustScore': trustScore,
    'monthlyEarnings': [
      for (final m in monthlyEarnings) {'month': m.month, 'valuePaise': m.valuePaise},
    ],
    'activity': [
      for (final a in activity) compact({'text': a.text, 'at': tsOut(a.at)}),
    ],
  };
}

class HashtagTop {
  final String tag;
  final int posts;
  final int avgViews;
  final double lift;
  final bool lowEvidence;
  const HashtagTop({required this.tag, required this.posts, required this.avgViews, required this.lift, this.lowEvidence = false});
  factory HashtagTop.fromJson(Json j) => HashtagTop(
    tag: jStr(j, 'tag'),
    posts: jInt(j, 'posts'),
    avgViews: jInt(j, 'avgViews'),
    lift: jDouble(j, 'lift'),
    lowEvidence: jBool(j, 'lowEvidence'),
  );
  Json toJson() => {'tag': tag, 'posts': posts, 'avgViews': avgViews, 'lift': lift, 'lowEvidence': lowEvidence};
}

class HashtagCompetitor {
  final String tag;
  final int creators;
  final int avgViews;
  final double lift;
  const HashtagCompetitor({required this.tag, required this.creators, required this.avgViews, required this.lift});
  factory HashtagCompetitor.fromJson(Json j) =>
      HashtagCompetitor(tag: jStr(j, 'tag'), creators: jInt(j, 'creators'), avgViews: jInt(j, 'avgViews'), lift: jDouble(j, 'lift'));
  Json toJson() => {'tag': tag, 'creators': creators, 'avgViews': avgViews, 'lift': lift};
}

class HashtagTrending {
  final String tag;
  final double growth;
  final String region;
  const HashtagTrending({required this.tag, required this.growth, required this.region});
  factory HashtagTrending.fromJson(Json j) => HashtagTrending(tag: jStr(j, 'tag'), growth: jDouble(j, 'growth'), region: jStr(j, 'region'));
  Json toJson() => {'tag': tag, 'growth': growth, 'region': region};
}

class Hashtags {
  final List<HashtagTop> yourTop;
  final List<HashtagCompetitor> competitors;
  final List<HashtagTrending> trending;
  const Hashtags({this.yourTop = const [], this.competitors = const [], this.trending = const []});
  factory Hashtags.fromJson(Json j) => Hashtags(
    yourTop: jList(j, 'yourTop', HashtagTop.fromJson),
    competitors: jList(j, 'competitors', HashtagCompetitor.fromJson),
    trending: jList(j, 'trending', HashtagTrending.fromJson),
  );
  Json toJson() => {
    'yourTop': yourTop.map((e) => e.toJson()).toList(),
    'competitors': competitors.map((e) => e.toJson()).toList(),
    'trending': trending.map((e) => e.toJson()).toList(),
  };
}

class KycDoc {
  final String type;
  final String status;
  final String? last4;
  final String? rejectReason;
  final DateTime? updatedAt;
  const KycDoc({required this.type, required this.status, this.last4, this.rejectReason, this.updatedAt});
  factory KycDoc.fromJson(Json j) => KycDoc(
    type: jStr(j, 'type'),
    status: jStr(j, 'status', 'not_started'),
    last4: jStrN(j, 'last4'),
    rejectReason: jStrN(j, 'rejectReason'),
    updatedAt: jDate(j, 'updatedAt'),
  );
  Json toJson() => compact({'type': type, 'status': status, 'last4': last4, 'rejectReason': rejectReason, 'updatedAt': tsOut(updatedAt)});
}

class PayoutAccount {
  final String holderName;
  final String accountLast4;
  final String ifsc;
  final bool verified;
  const PayoutAccount({required this.holderName, required this.accountLast4, required this.ifsc, this.verified = false});
  factory PayoutAccount.fromJson(Json j) => PayoutAccount(
    holderName: jStr(j, 'holderName'),
    accountLast4: jStr(j, 'accountLast4'),
    ifsc: jStr(j, 'ifsc'),
    verified: jBool(j, 'verified'),
  );
  Json toJson() => {'holderName': holderName, 'accountLast4': accountLast4, 'ifsc': ifsc, 'verified': verified};
}

class KycOverview {
  final String overallStatus;
  final List<KycDoc> docs;
  final PayoutAccount? payoutAccount;
  const KycOverview({required this.overallStatus, this.docs = const [], this.payoutAccount});
  factory KycOverview.fromJson(Json j) => KycOverview(
    overallStatus: jStr(j, 'overallStatus', 'not_started'),
    docs: jList(j, 'docs', KycDoc.fromJson),
    payoutAccount: jObj(j, 'payoutAccount') == null ? null : PayoutAccount.fromJson(jObj(j, 'payoutAccount')!),
  );
  Json toJson() =>
      compact({'overallStatus': overallStatus, 'docs': docs.map((e) => e.toJson()).toList(), 'payoutAccount': payoutAccount?.toJson()});

  KycDoc doc(String type) => docs.where((d) => d.type == type).firstOrNull ?? KycDoc(type: type, status: 'not_started');
}

class AppNotification {
  final String id;
  final String type;
  final String title;
  final String body;
  final String? deepLink;
  final bool read;
  final DateTime? at;
  const AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    this.deepLink,
    this.read = false,
    this.at,
  });
  factory AppNotification.fromJson(Json j) => AppNotification(
    id: jStr(j, 'id'),
    type: jStr(j, 'type', 'system'),
    title: jStr(j, 'title'),
    body: jStr(j, 'body'),
    deepLink: jStrN(j, 'deepLink'),
    read: jBool(j, 'read'),
    at: jDate(j, 'at'),
  );
  Json toJson() => compact({'id': id, 'type': type, 'title': title, 'body': body, 'deepLink': deepLink, 'read': read, 'at': tsOut(at)});
  AppNotification copyWith({bool? read}) =>
      AppNotification(id: id, type: type, title: title, body: body, deepLink: deepLink, read: read ?? this.read, at: at);
}
