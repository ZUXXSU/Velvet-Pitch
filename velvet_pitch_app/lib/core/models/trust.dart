import 'json.dart';
import 'pages.dart';

class AvatarFallback {
  final String initials;
  final int seed;
  const AvatarFallback({required this.initials, required this.seed});

  static AvatarFallback? fromJson(Json? j) =>
      j == null ? null : AvatarFallback(initials: jStr(j, 'initials'), seed: jIntN(j, 'hue') ?? jInt(j, 'seed'));

  Json toJson() => {'initials': initials, 'seed': seed};
}

class RatingAggregate {
  final double? average;
  final int count;
  const RatingAggregate({this.average, this.count = 0});

  bool get hasRatings => count > 0 && average != null;

  static RatingAggregate? fromJson(Json? j) => j == null ? null : RatingAggregate(average: jDoubleN(j, 'average'), count: jInt(j, 'count'));

  Json toJson() => compact({'average': average, 'count': count});
}

class BranchRequest {
  final String id;
  final PageSummary page;
  final PageSummary master;
  final String requestedByBrandName;
  final String? message;
  final String status;
  final String? decidedByKind;
  final String? reason;
  final DateTime? createdAt;
  final DateTime? decidedAt;

  const BranchRequest({
    required this.id,
    required this.page,
    required this.master,
    this.requestedByBrandName = '',
    this.message,
    this.status = 'pending',
    this.decidedByKind,
    this.reason,
    this.createdAt,
    this.decidedAt,
  });

  bool get isPending => status == 'pending';

  factory BranchRequest.fromJson(Json j) => BranchRequest(
    id: jStr(j, 'id'),
    page: PageSummary.fromJson(jObj(j, 'page') ?? const {}),
    master: PageSummary.fromJson(jObj(j, 'master') ?? const {}),
    requestedByBrandName: jStr(jObj(j, 'requestedByBrand') ?? const {}, 'name'),
    message: jStrN(j, 'message'),
    status: jStr(j, 'status', 'pending'),
    decidedByKind: jStrN(jObj(j, 'decidedBy') ?? const {}, 'kind'),
    reason: jStrN(j, 'reason'),
    createdAt: jDate(j, 'createdAt'),
    decidedAt: jDate(j, 'decidedAt'),
  );
}

class Appeal {
  final String text;
  final String status;
  final String? decidedReason;
  final DateTime? createdAt;
  const Appeal({required this.text, this.status = 'open', this.decidedReason, this.createdAt});

  factory Appeal.fromJson(Json j) => Appeal(
    text: jStr(j, 'text'),
    status: jStr(j, 'status', 'open'),
    decidedReason: jStrN(j, 'decidedReason'),
    createdAt: jDate(j, 'createdAt'),
  );
}

class EnforcementAction {
  final String id;
  final String targetType;
  final String targetId;
  final String targetName;
  final String action;
  final String reason;
  final String status;
  final bool appealable;
  final Appeal? appeal;
  final DateTime? createdAt;
  final DateTime? appliedAt;

  const EnforcementAction({
    required this.id,
    required this.targetType,
    required this.targetId,
    this.targetName = '',
    required this.action,
    this.reason = '',
    this.status = 'applied',
    this.appealable = true,
    this.appeal,
    this.createdAt,
    this.appliedAt,
  });

  bool get isActive => status == 'applied' && (action == 'suspend' || action == 'terminate');
  bool get isTermination => action == 'terminate';
  bool get canAppeal => appealable && appeal == null && isActive;
  bool get restrictsAccount => isActive && targetType != 'page';

  factory EnforcementAction.fromJson(Json j) => EnforcementAction(
    id: jStr(j, 'id'),
    targetType: jStr(j, 'targetType'),
    targetId: jStr(j, 'targetId'),
    targetName: jStr(j, 'targetName'),
    action: jStr(j, 'action'),
    reason: jStr(j, 'reason'),
    status: jStr(j, 'status', 'applied'),
    appealable: jBool(j, 'appealable', true),
    appeal: jObj(j, 'appeal') == null ? null : Appeal.fromJson(jObj(j, 'appeal')!),
    createdAt: jDate(j, 'createdAt'),
    appliedAt: jDate(j, 'appliedAt'),
  );

  EnforcementAction withAppeal(Appeal a) => EnforcementAction(
    id: id,
    targetType: targetType,
    targetId: targetId,
    targetName: targetName,
    action: action,
    reason: reason,
    status: status,
    appealable: appealable,
    appeal: a,
    createdAt: createdAt,
    appliedAt: appliedAt,
  );
}

abstract final class ReportReasons {
  static const all = <(String, String)>[
    ('fraud', 'Fraud or scam'),
    ('non_payment', 'Non-payment'),
    ('fake_followers', 'Fake followers'),
    ('harassment', 'Harassment'),
    ('ip', 'Copyright or IP'),
    ('spam', 'Spam'),
    ('impersonation', 'Impersonation'),
    ('contact_leak', 'Sharing contact details'),
    ('other', 'Something else'),
  ];
}

class ReportReceipt {
  final String id;
  final String status;
  final DateTime? dueAt;
  const ReportReceipt({required this.id, this.status = 'open', this.dueAt});

  factory ReportReceipt.fromJson(Json j) => ReportReceipt(id: jStr(j, 'id'), status: jStr(j, 'status', 'open'), dueAt: jDate(j, 'dueAt'));
}

abstract final class ReviewKeys {
  static const creatorToBrand = <(String, String)>[
    ('paymentTimeliness', 'Paid on time'),
    ('communication', 'Communication'),
    ('briefClarity', 'Clear brief'),
  ];
  static const brandToCreator = <(String, String)>[
    ('quality', 'Content quality'),
    ('timeliness', 'On time'),
    ('professionalism', 'Professionalism'),
  ];

  static List<(String, String)> forDirection(String direction) => direction == 'creator_to_brand' ? creatorToBrand : brandToCreator;
}

class Review {
  final String id;
  final String direction;
  final String applicationId;
  final String campaignTitle;
  final Map<String, int> scores;
  final double overall;
  final String? text;
  final String? replyText;
  final DateTime? replyAt;
  final bool revealed;
  final String? flagged;
  final String reviewerName;
  final String? reviewerAvatar;
  final DateTime? createdAt;

  const Review({
    required this.id,
    this.direction = 'creator_to_brand',
    this.applicationId = '',
    this.campaignTitle = '',
    this.scores = const {},
    this.overall = 0,
    this.text,
    this.replyText,
    this.replyAt,
    this.revealed = true,
    this.flagged,
    this.reviewerName = '',
    this.reviewerAvatar,
    this.createdAt,
  });

  factory Review.fromJson(Json j) {
    final raw = jObj(j, 'scores') ?? const {};
    final reply = jObj(j, 'reply');
    final reviewer = jObj(j, 'reviewer') ?? const {};
    return Review(
      id: jStr(j, 'id'),
      direction: jStr(j, 'direction', 'creator_to_brand'),
      applicationId: jStr(j, 'applicationId'),
      campaignTitle: jStr(jObj(j, 'campaign') ?? const {}, 'title'),
      scores: {for (final e in raw.entries) e.key: jInt(raw, e.key)},
      overall: jDouble(j, 'overall'),
      text: jStrN(j, 'text'),
      replyText: reply == null ? null : jStrN(reply, 'text'),
      replyAt: reply == null ? null : jDate(reply, 'at'),
      revealed: jBool(j, 'revealed', true),
      flagged: jStrN(j, 'flagged'),
      reviewerName: jStr(reviewer, 'name'),
      reviewerAvatar: jStrN(reviewer, 'avatarUrl'),
      createdAt: jDate(j, 'createdAt'),
    );
  }
}

class ReviewState {
  final bool eligible;
  final Review? mine;
  final Review? theirs;
  final bool theirsSubmitted;
  const ReviewState({this.eligible = false, this.mine, this.theirs, this.theirsSubmitted = false});

  bool get waiting => mine != null && !(mine!.revealed);

  factory ReviewState.fromJson(Json j) {
    final t = jObj(j, 'theirs');
    final theirsFull = t != null && t.containsKey('id');
    return ReviewState(
      eligible: jBool(j, 'eligible'),
      mine: jObj(j, 'mine') == null ? null : Review.fromJson(jObj(j, 'mine')!),
      theirs: theirsFull ? Review.fromJson(t) : null,
      theirsSubmitted: t != null && (theirsFull || jBool(t, 'submitted')),
    );
  }
}

class TierCriterion {
  final String key;
  final String label;
  final Object? required;
  final Object? actual;
  final bool met;
  const TierCriterion({required this.key, required this.label, this.required, this.actual, this.met = false});

  factory TierCriterion.fromJson(Json j) =>
      TierCriterion(key: jStr(j, 'key'), label: jStr(j, 'label'), required: j['required'], actual: j['actual'], met: jBool(j, 'met'));

  double get progress {
    if (met) return 1;
    final r = required;
    final a = actual;
    if (r is num && a is num && r > 0) return (a / r).clamp(0, 1).toDouble();
    return 0;
  }
}

class TierProgress {
  final String tier;
  final bool eligible;
  final List<TierCriterion> criteria;
  const TierProgress({required this.tier, this.eligible = false, this.criteria = const []});

  factory TierProgress.fromJson(Json j) =>
      TierProgress(tier: jStr(j, 'tier'), eligible: jBool(j, 'eligible'), criteria: jList(j, 'criteria', TierCriterion.fromJson));

  int get metCount => criteria.where((c) => c.met).length;
}

class VerificationProgress {
  final String subjectType;
  final String? currentTier;
  final String? nextTier;
  final String? pendingTier;
  final List<TierProgress> tiers;
  const VerificationProgress({required this.subjectType, this.currentTier, this.nextTier, this.pendingTier, this.tiers = const []});

  TierProgress? get next {
    for (final t in tiers) {
      if (t.tier == nextTier) return t;
    }
    return null;
  }

  factory VerificationProgress.fromJson(Json j) => VerificationProgress(
    subjectType: jStr(j, 'subjectType', 'brand'),
    currentTier: jStrN(j, 'currentTier'),
    nextTier: jStrN(j, 'nextTier'),
    pendingTier: jStrN(jObj(j, 'pendingCandidate') ?? const {}, 'tier'),
    tiers: jList(j, 'tiers', TierProgress.fromJson),
  );
}

String tierLabel(String? tier) => switch (tier) {
  'verified' => 'Verified',
  'trusted' => 'Trusted',
  'top_brand' => 'Top brand',
  'rising' => 'Rising',
  'pro' => 'Pro',
  _ => 'Unverified',
};
