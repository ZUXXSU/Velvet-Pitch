import '../../models/models.dart';
import '../../network/api_exception.dart';
import '../repositories.dart';
import 'mock_db.dart';
import 'mock_pages_repositories.dart';

class MockTrustStore {
  MockTrustStore._();
  static final MockTrustStore I = MockTrustStore._();

  final Map<String, Review> mine = {};
  final Map<String, Review> theirs = {};
  final List<BranchRequest> requests = [];
  final Set<String> reported = {};
  final List<EnforcementAction> enforcement = [];
  final Map<String, String> replies = {};
  int seq = 0;

  void reset() {
    mine.clear();
    theirs.clear();
    requests.clear();
    reported.clear();
    enforcement.clear();
    replies.clear();
  }
}

final _t = MockTrustStore.I;
final _p = MockPagesStore.I;

List<Review> _seedReviews(String seed, String direction, int n) => [
  for (var i = 0; i < n; i++)
    Review(
      id: 'rv_${seed}_$i',
      direction: direction,
      campaignTitle: ['Summer Glow reel', 'Festive edit', 'Skincare stories', 'Launch unboxing'][i % 4],
      scores: {for (final k in ReviewKeys.forDirection(direction)) k.$1: 5 - ((i + k.$1.length) % 3 == 0 ? 1 : 0)},
      overall: 4.33 + (i % 3) * 0.33,
      text: ['Smooth collab, paid right on time.', 'Clear brief and lovely team.', 'Would work together again.', null][i % 4],
      replyText: _t.replies['rv_${seed}_$i'] ?? (i == 0 ? 'Thank you, it was a joy.' : null),
      reviewerName: ['Aanya S.', 'Kabir M.', 'Riya P.', 'Meher K.', 'Zoya R.'][i % 5],
      createdAt: DateTime(2026, 10, 1 + i * 3),
    ),
];

Map<String, int> _scores(List<(String, String)> keys, Map<String, int> raw) {
  final out = <String, int>{};
  for (final k in keys) {
    final v = raw[k.$1];
    if (v == null || v < 1 || v > 5) {
      throw const ApiException(status: 422, code: 'VALIDATION_FAILED', message: 'Rate every item from 1 to 5.');
    }
    out[k.$1] = v;
  }
  return out;
}

class MockTrustRepository implements TrustRepository {
  @override
  Future<CursorList<PageSummary>> branches(String slug, {String? cursor, int limit = 20}) async {
    await _p.ready();
    final master = _p.bySlug(slug);
    if (master == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Page not found.');
    return CursorList(data: _p.branchesOf(master.id).map((e) => e.summary).toList());
  }

  @override
  Future<CursorList<FeedItem>> branchCampaigns(String slug, {String? cursor, int limit = 20}) async {
    await _p.ready();
    final master = _p.bySlug(slug);
    if (master == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Page not found.');
    final ids = _p.branchesOf(master.id).map((e) => e.id).toSet();
    return _p.slice(_p.live.where((c) => ids.contains(_p.campaignPage[c.id])).map(_p.item).toList(), cursor, limit);
  }

  @override
  Future<BranchRequest> requestBranch(String pageId, {required String masterPageId, String? message}) async {
    await _p.ready(300);
    final page = _p.pages[pageId];
    final master = _p.pages[masterPageId];
    if (page == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Page not found.');
    if (master == null || !master.isMaster) throw const ApiException(status: 422, code: 'NOT_A_MASTER', message: 'Pick a master page.');
    if (page.isBranch) throw const ApiException(status: 409, code: 'ALREADY_BRANCH', message: 'This page is already a branch.');
    if (_t.requests.any((r) => r.page.id == pageId && r.isPending)) {
      throw const ApiException(status: 409, code: 'REQUEST_PENDING', message: 'A request is already waiting for review.');
    }
    final r = BranchRequest(
      id: 'br_${_t.seq++}',
      page: page.summary,
      master: master.summary,
      requestedByBrandName: page.brands.isEmpty ? '' : page.brands.first.name,
      message: message,
      createdAt: DateTime.now(),
    );
    _t.requests.insert(0, r);
    return r;
  }

  @override
  Future<List<BranchRequest>> branchRequests() async {
    await _p.ready();
    return List.of(_t.requests);
  }

  @override
  Future<ReportReceipt> report({required String targetType, required String targetId, required String reason, String? details}) async {
    await _p.ready(250);
    final key = '$targetType:$targetId';
    if (_t.reported.contains(key)) throw const ApiException(status: 409, code: 'ALREADY_REPORTED', message: 'You already reported this.');
    _t.reported.add(key);
    final urgent = const {'fraud', 'non_payment', 'harassment', 'contact_leak'}.contains(reason);
    return ReportReceipt(
      id: 'rp_${_t.seq++}',
      dueAt: DateTime.now().add(Duration(hours: urgent ? 24 : 72)),
    );
  }

  @override
  Future<ReviewState> reviewState(String applicationId, {required String side}) async {
    await _p.ready();
    final app = MockDb.I.applications[applicationId];
    final eligible = app != null && app.status == 'completed';
    final key = '$side:$applicationId';
    final m = _t.mine[key];
    final th = _t.theirs[key];
    if (m != null && th != null) {
      return ReviewState(eligible: eligible, mine: _revealed(m), theirs: _revealed(th), theirsSubmitted: true);
    }
    return ReviewState(eligible: eligible, mine: m, theirsSubmitted: th != null);
  }

  Review _revealed(Review r) => Review(
    id: r.id,
    direction: r.direction,
    applicationId: r.applicationId,
    campaignTitle: r.campaignTitle,
    scores: r.scores,
    overall: r.overall,
    text: r.text,
    replyText: _t.replies[r.id] ?? r.replyText,
    revealed: true,
    reviewerName: r.reviewerName,
    createdAt: r.createdAt,
  );

  @override
  Future<Review> submitReview(String applicationId, {required String side, required Map<String, int> scores, String? text}) async {
    await _p.ready(300);
    final app = MockDb.I.applications[applicationId];
    if (app == null || app.status != 'completed') {
      throw const ApiException(status: 422, code: 'NOT_COMPLETED', message: 'You can rate once the collab is completed.');
    }
    final key = '$side:$applicationId';
    if (_t.mine.containsKey(key)) {
      throw const ApiException(status: 409, code: 'ALREADY_REVIEWED', message: 'You already rated this collab.');
    }
    final direction = side == 'creator' ? 'creator_to_brand' : 'brand_to_creator';
    final clean = _scores(ReviewKeys.forDirection(direction), scores);
    final overall = double.parse((clean.values.reduce((a, b) => a + b) / clean.length).toStringAsFixed(2));
    final r = Review(
      id: 'rv_${_t.seq++}',
      direction: direction,
      applicationId: applicationId,
      scores: clean,
      overall: overall,
      text: text,
      revealed: false,
      reviewerName: 'You',
      createdAt: DateTime.now(),
    );
    _t.mine[key] = r;
    return r;
  }

  @override
  Future<Review> reply(String reviewId, String text) async {
    await _p.ready(250);
    if (_t.replies.containsKey(reviewId)) throw const ApiException(status: 409, code: 'REPLY_EXISTS', message: 'You already replied.');
    _t.replies[reviewId] = text;
    return Review(id: reviewId, replyText: text, replyAt: DateTime.now());
  }

  @override
  Future<CursorList<Review>> pageReviews(String slug, {String? cursor, int limit = 20}) async {
    await _p.ready();
    final page = _p.bySlug(slug);
    if (page == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Page not found.');
    return CursorList(data: _seedReviews(page.id, 'creator_to_brand', page.rating?.count.clamp(0, 6) ?? 3));
  }

  @override
  Future<CursorList<Review>> creatorReviews(String creatorId, {String? cursor, int limit = 20}) async {
    await _p.ready();
    return CursorList(data: _seedReviews(creatorId, 'brand_to_creator', 4));
  }

  @override
  Future<List<EnforcementAction>> myEnforcement() async {
    await _p.ready(120);
    return List.of(_t.enforcement);
  }

  @override
  Future<EnforcementAction> appeal(String id, String text) async {
    await _p.ready(300);
    final i = _t.enforcement.indexWhere((e) => e.id == id);
    if (i < 0) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Not found.');
    if (_t.enforcement[i].appeal != null) throw const ApiException(status: 409, code: 'APPEAL_EXISTS', message: 'You already appealed.');
    final next = _t.enforcement[i].withAppeal(Appeal(text: text, createdAt: DateTime.now()));
    _t.enforcement[i] = next;
    return next;
  }

  VerificationProgress _progress(String side) {
    TierCriterion c(String key, String label, Object req, Object act) => TierCriterion(
      key: key,
      label: label,
      required: req,
      actual: act,
      met: req is bool ? act == req : (key.startsWith('max') ? (act as num) <= (req as num) : (act as num) >= (req as num)),
    );
    if (side == 'creator') {
      final rising = [c('kycVerified', 'KYC verified', true, true), c('completedCampaigns', 'Completed campaigns', 1, 2)];
      final pro = [
        c('kycVerified', 'KYC verified', true, true),
        c('completedCampaigns', 'Completed campaigns', 5, 2),
        c('minAvgRating', 'Average rating', 4.2, 4.6),
        c('minRatings', 'Ratings received', 10, 4),
        c('maxUpheldReports90d', 'Upheld reports (90 days)', 0, 0),
        c('minAccountAgeDays', 'Account age (days)', 60, 120),
      ];
      return VerificationProgress(
        subjectType: 'creator',
        currentTier: 'rising',
        nextTier: 'pro',
        tiers: [
          TierProgress(tier: 'rising', eligible: true, criteria: rising),
          TierProgress(tier: 'pro', criteria: pro),
        ],
      );
    }
    final verified = [c('kycOrGstVerified', 'KYC or GST verified', true, true), c('completedCampaigns', 'Completed campaigns', 1, 3)];
    final trusted = [
      c('kycOrGstVerified', 'KYC or GST verified', true, true),
      c('completedCampaigns', 'Completed campaigns', 5, 3),
      c('minAvgRating', 'Average rating', 4.2, 4.4),
      c('minRatings', 'Ratings received', 10, 6),
      c('maxUpheldReports90d', 'Upheld reports (90 days)', 0, 0),
      c('maxDisputeRatePct', 'Dispute rate %', 2, 0),
      c('minAccountAgeDays', 'Account age (days)', 60, 210),
    ];
    return VerificationProgress(
      subjectType: 'brand',
      currentTier: 'verified',
      nextTier: 'trusted',
      tiers: [
        TierProgress(tier: 'verified', eligible: true, criteria: verified),
        TierProgress(tier: 'trusted', criteria: trusted),
      ],
    );
  }

  @override
  Future<VerificationProgress> verification({required String side}) async {
    await _p.ready();
    return _progress(side);
  }

  @override
  Future<VerificationProgress> evaluate({required String side}) async {
    await _p.ready(400);
    return _progress(side);
  }
}
