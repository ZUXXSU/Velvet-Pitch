import 'campaign.dart';
import 'creator.dart';
import 'json.dart';

class PostMetrics {
  final int views;
  final int likes;
  final int comments;
  final int? shares;
  final int? saves;
  final int? reach;
  final double engagementRate;
  final DateTime? capturedAt;
  final List<({DateTime date, int views})> daily;

  const PostMetrics({
    this.views = 0,
    this.likes = 0,
    this.comments = 0,
    this.shares,
    this.saves,
    this.reach,
    this.engagementRate = 0,
    this.capturedAt,
    this.daily = const [],
  });

  factory PostMetrics.fromJson(Json j) => PostMetrics(
    views: jInt(j, 'views'),
    likes: jInt(j, 'likes'),
    comments: jInt(j, 'comments'),
    shares: jIntN(j, 'shares'),
    saves: jIntN(j, 'saves'),
    reach: jIntN(j, 'reach'),
    engagementRate: jDouble(j, 'engagementRate'),
    capturedAt: jDate(j, 'capturedAt'),
    daily: jList(j, 'daily', (d) => (date: jDate(d, 'date') ?? DateTime(1970), views: jInt(d, 'views'))),
  );

  Json toJson() => compact({
    'views': views,
    'likes': likes,
    'comments': comments,
    'shares': shares,
    'saves': saves,
    'reach': reach,
    'engagementRate': engagementRate,
    'capturedAt': tsOut(capturedAt),
    'daily': [
      for (final d in daily) {'date': dayOut(d.date), 'views': d.views},
    ],
  });
}

class TimelineEvent {
  final String event;
  final DateTime? at;
  final String? actor;
  const TimelineEvent({required this.event, this.at, this.actor});
  factory TimelineEvent.fromJson(Json j) => TimelineEvent(event: jStr(j, 'event'), at: jDate(j, 'at'), actor: jStrN(j, 'actor'));
  Json toJson() => compact({'event': event, 'at': tsOut(at), 'actor': actor});
}

class ApplicationPayout {
  final int amountPaise;
  final String status;
  final DateTime? expectedAt;
  final DateTime? paidAt;
  final String? utr;
  const ApplicationPayout({required this.amountPaise, required this.status, this.expectedAt, this.paidAt, this.utr});
  factory ApplicationPayout.fromJson(Json j) => ApplicationPayout(
    amountPaise: jInt(j, 'amountPaise'),
    status: jStr(j, 'status', 'queued'),
    expectedAt: jDate(j, 'expectedAt'),
    paidAt: jDate(j, 'paidAt'),
    utr: jStrN(j, 'utr'),
  );
  Json toJson() =>
      compact({'amountPaise': amountPaise, 'status': status, 'expectedAt': tsOut(expectedAt), 'paidAt': tsOut(paidAt), 'utr': utr});
}

class Application {
  final String id;
  final Campaign campaign;
  final CreatorPublic? creator;
  final String status;
  final DateTime? appliedAt;
  final String? note;
  final int creditCost;
  final String? reason;
  final String? liveLink;
  final PostMetrics? metrics;
  final List<TimelineEvent> timeline;
  final ApplicationPayout? payout;

  const Application({
    required this.id,
    required this.campaign,
    this.creator,
    required this.status,
    this.appliedAt,
    this.note,
    this.creditCost = 0,
    this.reason,
    this.liveLink,
    this.metrics,
    this.timeline = const [],
    this.payout,
  });

  bool get canWithdraw => const {'applied', 'under_review', 'shortlisted'}.contains(status);

  bool get canSubmitContent => const {'shortlisted', 'content_submitted'}.contains(status);

  bool get isTracking => const {'live', 'completed'}.contains(status);

  factory Application.fromJson(Json j) => Application(
    id: jStr(j, 'id'),
    campaign: Campaign.fromJson(jObj(j, 'campaign') ?? const {}),
    creator: jObj(j, 'creator') == null ? null : CreatorPublic.fromJson(jObj(j, 'creator')!),
    status: jStr(j, 'status', 'applied'),
    appliedAt: jDate(j, 'appliedAt'),
    note: jStrN(j, 'note'),
    creditCost: jInt(j, 'creditCost'),
    reason: jStrN(j, 'reason'),
    liveLink: jStrN(j, 'liveLink'),
    metrics: jObj(j, 'metrics') == null ? null : PostMetrics.fromJson(jObj(j, 'metrics')!),
    timeline: jList(j, 'timeline', TimelineEvent.fromJson),
    payout: jObj(j, 'payout') == null ? null : ApplicationPayout.fromJson(jObj(j, 'payout')!),
  );

  Json toJson() => compact({
    'id': id,
    'campaign': campaign.toJson(),
    'creator': creator?.toJson(),
    'status': status,
    'appliedAt': tsOut(appliedAt),
    'note': note,
    'creditCost': creditCost,
    'reason': reason,
    'liveLink': liveLink,
    'metrics': metrics?.toJson(),
    'timeline': timeline.map((e) => e.toJson()).toList(),
    'payout': payout?.toJson(),
  });

  Application copyWith({String? status, String? reason, String? liveLink, List<TimelineEvent>? timeline}) => Application(
    id: id,
    campaign: campaign,
    creator: creator,
    status: status ?? this.status,
    appliedAt: appliedAt,
    note: note,
    creditCost: creditCost,
    reason: reason ?? this.reason,
    liveLink: liveLink ?? this.liveLink,
    metrics: metrics,
    timeline: timeline ?? this.timeline,
    payout: payout,
  );
}

class ApplyResult {
  final Application application;
  final int creditsCharged;
  final int balanceAfter;
  const ApplyResult({required this.application, required this.creditsCharged, required this.balanceAfter});
  factory ApplyResult.fromJson(Json j) => ApplyResult(
    application: Application.fromJson(jObj(j, 'application') ?? const {}),
    creditsCharged: jInt(j, 'creditsCharged'),
    balanceAfter: jInt(j, 'balanceAfter'),
  );
  Json toJson() => {'application': application.toJson(), 'creditsCharged': creditsCharged, 'balanceAfter': balanceAfter};
}
