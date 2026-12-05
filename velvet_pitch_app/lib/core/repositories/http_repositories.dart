library;

import '../models/models.dart';
import '../network/api_client.dart';
import 'repositories.dart';

Json _obj(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

List<T> _list<T>(dynamic v, T Function(Json) f) {
  if (v is List) return v.whereType<Map>().map((e) => f(Map<String, dynamic>.from(e))).toList();
  return jList(_obj(v), 'data', f);
}

Paged<T> _paged<T>(dynamic v, T Function(Json) f) {
  if (v is List) {
    final data = v.whereType<Map>().map((e) => f(Map<String, dynamic>.from(e))).toList();
    return Paged(data: data, total: data.length, pageSize: data.isEmpty ? 20 : data.length);
  }
  return Paged.fromJson(_obj(v), f);
}

String _jobId(dynamic v) => jStr(_obj(v), 'jobId');

const _settingsAliases = <String, String>{'privacy.showInSearch': 'profileVisible', 'approvals.requireTwoStep': 'twoStepApprovals'};

Json _flattenSettings(Json src) {
  final out = <String, dynamic>{};
  void walk(String prefix, Json m) {
    for (final e in m.entries) {
      final k = prefix.isEmpty ? e.key : '$prefix.${e.key}';
      final v = e.value;
      if (v is Map) {
        walk(k, Map<String, dynamic>.from(v));
      } else {
        out[k] = v;
      }
    }
  }

  walk('', src);
  for (final a in _settingsAliases.entries) {
    if (out.containsKey(a.value)) out[a.key] = out.remove(a.value);
  }
  return out;
}

Json _expandSettings(Json flat) {
  final out = <String, dynamic>{};
  for (final e in flat.entries) {
    final parts = (_settingsAliases[e.key] ?? e.key).split('.');
    var cur = out;
    for (var i = 0; i < parts.length - 1; i++) {
      cur = (cur[parts[i]] ??= <String, dynamic>{}) as Map<String, dynamic>;
    }
    cur[parts.last] = e.value;
  }
  return out;
}

class HttpAuthRepository implements AuthRepository {
  HttpAuthRepository(this._api);
  final ApiClient _api;

  @override
  Future<OtpSent> sendOtp({required String channel, required String identifier, String purpose = 'login', String? roleHint}) async =>
      OtpSent.fromJson(
        await _api.postJson('/auth/otp/send', body: {'channel': channel, 'identifier': identifier, 'purpose': purpose}, auth: false),
      );

  @override
  Future<AuthTokens> verifyOtp({required String otpId, required String code}) async =>
      AuthTokens.fromJson(await _api.postJson('/auth/otp/verify', body: {'otpId': otpId, 'code': code}, auth: false));

  @override
  Future<OtpSent> signupCreator(CreatorSignup body) async =>
      OtpSent.fromJson(await _api.postJson('/auth/creator/signup', body: body.toJson(), auth: false));

  @override
  Future<OtpSent> signupBrand(BrandSignup body) async =>
      OtpSent.fromJson(await _api.postJson('/auth/brand/signup', body: body.toJson(), auth: false));

  @override
  Future<LoginResult> login({required String email, required String password}) async =>
      LoginResult.fromJson(await _api.postJson('/auth/login', body: {'email': email, 'password': password}, auth: false));

  @override
  Future<AuthTokens> verifyMfa({required String mfaToken, required String code}) async =>
      AuthTokens.fromJson(await _api.postJson('/auth/mfa/verify', body: {'mfaToken': mfaToken, 'code': code}, auth: false));

  @override
  Future<LoginResult> google(String idToken) async =>
      LoginResult.fromJson(await _api.postJson('/auth/google', body: {'idToken': idToken}, auth: false));

  @override
  Future<void> forgotPassword(String email) => _api.post('/auth/password/forgot', body: {'email': email}, auth: false);

  @override
  Future<InviteAcceptResult> acceptInvite({required String token, String? name, String? phone}) async => InviteAcceptResult.fromJson(
    await _api.postJson('/brand/invites/accept', body: compact({'token': token, 'name': name, 'phone': phone}), auth: false),
  );

  @override
  Future<LoginResult> setPassword({required String token, required String password}) async =>
      LoginResult.fromJson(await _api.postJson('/auth/password/set', body: {'token': token, 'password': password}, auth: false));

  @override
  Future<void> logout() => _api.post('/auth/logout');
}

class HttpMeRepository implements MeRepository {
  HttpMeRepository(this._api);
  final ApiClient _api;

  @override
  Future<Me> me() async => Me.fromJson(await _api.getJson('/me'));

  @override
  Future<void> registerDevice({required String token, required String platform}) =>
      _api.post('/me/devices', body: {'token': token, 'platform': platform});
}

class HttpPrivacyRepository implements PrivacyRepository {
  HttpPrivacyRepository(this._api);
  final ApiClient _api;

  @override
  Future<PrivacyNotice> notice({String locale = 'en'}) async =>
      PrivacyNotice.fromJson(await _api.getJson('/privacy/notice', query: {'locale': locale}));
}

class HttpLookupsRepository implements LookupsRepository {
  HttpLookupsRepository(this._api);
  final ApiClient _api;
  Lookups? _cache;

  @override
  Future<Lookups> lookups() async => _cache ??= Lookups.fromJson(await _api.getJson('/meta/lookups'));
}

class HttpNotificationsRepository implements NotificationsRepository {
  HttpNotificationsRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<AppNotification>> list() async => _list(await _api.get('/notifications', query: {'pageSize': 100}), AppNotification.fromJson);

  @override
  Future<void> markRead(String id) => _api.patch('/notifications/$id/read');

  @override
  Future<void> markAllRead() => _api.post('/notifications/read-all');
}

class HttpUploadsRepository implements UploadsRepository {
  HttpUploadsRepository(this._api);
  final ApiClient _api;

  @override
  Future<PresignedUpload> presign({required String purpose, required String contentType, required int sizeBytes}) async =>
      PresignedUpload.fromJson(
        await _api.postJson('/uploads/presign', body: {'purpose': purpose, 'contentType': contentType, 'sizeBytes': sizeBytes}),
      );

  @override
  Future<String> upload(PresignedUpload target, List<int> bytes, {void Function(double progress)? onProgress}) async {
    await _api.uploadBytes(
      url: target.uploadUrl,
      method: target.method,
      headers: target.headers,
      bytes: bytes,
      onProgress: onProgress == null ? null : (s, t) => onProgress(t <= 0 ? 0 : s / t),
    );
    return target.key;
  }
}

class HttpJobsRepository implements JobsRepository {
  HttpJobsRepository(this._api);
  final ApiClient _api;

  @override
  Future<Job> get(String id) async => Job.fromJson(await _api.getJson('/jobs/$id'));
}

class HttpCampaignsRepository implements CampaignsRepository {
  HttpCampaignsRepository(this._api);
  final ApiClient _api;

  @override
  Future<Paged<Campaign>> search(CampaignQuery q, {int page = 1}) async {
    final res = await _api.get(
      '/campaigns',
      query: {
        'q': q.q,
        'type': q.type,
        'category': q.category,
        'tier': q.tier,
        'budgetMin': q.budgetMinPaise,
        'budgetMax': q.budgetMaxPaise,
        'page': page,
        'pageSize': 20,
      },
    );
    if (res is List) return Paged(data: _list(res, Campaign.fromJson));
    return Paged.fromJson(_obj(res), Campaign.fromJson);
  }

  @override
  Future<Campaign> get(String id) async => Campaign.fromJson(await _api.getJson('/campaigns/$id'));

  @override
  Future<ApplyResult> apply(String campaignId, {String? note}) async =>
      ApplyResult.fromJson(await _api.postJson('/campaigns/$campaignId/apply', body: compact({'note': note})));
}

class HttpApplicationsRepository implements ApplicationsRepository {
  HttpApplicationsRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<Application>> list({String? status}) async =>
      _list(await _api.get('/creator/applications', query: {'status': status, 'pageSize': 100}), Application.fromJson);

  @override
  Future<Application> get(String id) async => Application.fromJson(await _api.getJson('/creator/applications/$id'));

  @override
  Future<Application> withdraw(String id) async => Application.fromJson(await _api.postJson('/creator/applications/$id/withdraw'));

  @override
  Future<Application> submitContent(String id, {required String url, String? caption}) async {
    await _api.post('/creator/applications/$id/submissions', body: compact({'url': url, 'caption': caption}));
    return get(id);
  }

  @override
  Future<PostMetrics> metrics(String id) async => PostMetrics.fromJson(_obj(await _api.get('/creator/applications/$id/metrics')));
}

class HttpCreatorProfileRepository implements CreatorProfileRepository {
  HttpCreatorProfileRepository(this._api);
  final ApiClient _api;

  @override
  Future<CreatorProfile> get() async => CreatorProfile.fromJson(await _api.getJson('/creator/profile'));

  @override
  Future<CreatorProfile> update(CreatorProfilePatch patch) async =>
      CreatorProfile.fromJson(_obj(await _api.patch('/creator/profile', body: patch.toJson())));

  @override
  Future<Map<String, dynamic>> settings() async => _flattenSettings(await _api.getJson('/creator/settings'));

  @override
  Future<Map<String, dynamic>> saveSettings(Map<String, dynamic> settings) async =>
      _flattenSettings(_obj(await _api.put('/creator/settings', body: _expandSettings(settings))));
}

class HttpKycRepository implements KycRepository {
  HttpKycRepository(this._api);
  final ApiClient _api;

  @override
  Future<KycOverview> overview() async => KycOverview.fromJson(await _api.getJson('/creator/kyc'));

  @override
  Future<KycOverview> submitPan({required String pan, required String nameOnPan}) async =>
      KycOverview.fromJson(_obj(await _api.put('/creator/kyc/pan', body: {'pan': pan, 'nameOnPan': nameOnPan})));

  @override
  Future<String> startDigilocker() async => jStr(await _api.postJson('/creator/kyc/aadhaar/digilocker'), 'redirectUrl');

  @override
  Future<KycOverview> uploadDocument({required String type, required String key}) async =>
      KycOverview.fromJson(_obj(await _api.put('/creator/kyc/documents/$type', body: {'key': key})));

  @override
  Future<KycOverview> saveBank({required String holderName, required String accountNumber, required String ifsc}) async =>
      KycOverview.fromJson(
        _obj(await _api.put('/creator/kyc/bank', body: {'holderName': holderName, 'accountNumber': accountNumber, 'ifsc': ifsc})),
      );

  @override
  Future<KycOverview> saveGst({String? gstin, bool skip = false}) async =>
      KycOverview.fromJson(_obj(await _api.put('/creator/kyc/gst', body: skip ? {'skip': true} : {'gstin': gstin})));

  @override
  Future<KycOverview> submit() async => KycOverview.fromJson(_obj(await _api.post('/creator/kyc/submit')));
}

class HttpSocialsRepository implements SocialsRepository {
  HttpSocialsRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<SocialAccount>> list() async => _list(await _api.get('/creator/socials'), SocialAccount.fromJson);

  @override
  Future<String> connect(String platform) async => jStr(await _api.postJson('/creator/socials/$platform/connect'), 'authUrl');

  @override
  Future<void> disconnect(String platform) => _api.delete('/creator/socials/$platform');
}

class HttpPortfolioRepository implements PortfolioRepository {
  HttpPortfolioRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<PortfolioItem>> list() async =>
      _list(await _api.get('/creator/portfolio'), PortfolioItem.fromJson)..sort((a, b) => a.position.compareTo(b.position));

  @override
  Future<PortfolioItem> add(PortfolioDraft draft) async =>
      PortfolioItem.fromJson(await _api.postJson('/creator/portfolio', body: draft.toJson()));

  @override
  Future<PortfolioItem> update(String id, PortfolioDraft draft) async =>
      PortfolioItem.fromJson(_obj(await _api.patch('/creator/portfolio/$id', body: draft.toJson())));

  @override
  Future<void> delete(String id) => _api.delete('/creator/portfolio/$id');

  @override
  Future<List<PortfolioTemplate>> templates() async => _list(await _api.get('/portfolio-templates'), PortfolioTemplate.fromJson);

  @override
  Future<String> export({required String templateId, required List<String> itemIds}) async =>
      _jobId(await _api.post('/creator/portfolio/export', body: {'templateId': templateId, 'itemIds': itemIds}));
}

class HttpCreatorDashboardRepository implements CreatorDashboardRepository {
  HttpCreatorDashboardRepository(this._api);
  final ApiClient _api;

  @override
  Future<CreatorDashboard> dashboard() async => CreatorDashboard.fromJson(await _api.getJson('/creator/dashboard'));
}

class HttpPayoutsRepository implements PayoutsRepository {
  HttpPayoutsRepository(this._api);
  final ApiClient _api;

  @override
  Future<Payouts> payouts() async => Payouts.fromJson(await _api.getJson('/creator/payouts'));
}

class HttpCreditsRepository implements CreditsRepository {
  HttpCreditsRepository(this._api);
  final ApiClient _api;

  @override
  Future<Credits> credits() async => Credits.fromJson(await _api.getJson('/creator/credits'));
}

class HttpInvoicesRepository implements InvoicesRepository {
  HttpInvoicesRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<Invoice>> list() async => _list(await _api.get('/creator/invoices'), Invoice.fromJson);

  @override
  Future<Invoice> create(InvoiceDraft draft) async => Invoice.fromJson(await _api.postJson('/creator/invoices', body: draft.toJson()));

  @override
  Future<String> pdf(String id) async => _jobId(await _api.post('/creator/invoices/$id/pdf'));
}

class HttpHashtagsRepository implements HashtagsRepository {
  HttpHashtagsRepository(this._api);
  final ApiClient _api;

  @override
  Future<Hashtags> hashtags() async => Hashtags.fromJson(await _api.getJson('/creator/hashtags'));
}

class HttpRateCardRepository implements RateCardRepository {
  HttpRateCardRepository(this._api);
  final ApiClient _api;

  @override
  Future<String> generate({required String brandName, required List<String> deliverables, required int ratePaise}) async =>
      _jobId(await _api.post('/creator/rate-cards', body: {'brandName': brandName, 'deliverables': deliverables, 'ratePaise': ratePaise}));
}

class HttpBrandCampaignsRepository implements BrandCampaignsRepository {
  HttpBrandCampaignsRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<Campaign>> list({String? status}) async =>
      _list(await _api.get('/brand/campaigns', query: {'status': status, 'pageSize': 100}), Campaign.fromJson);

  @override
  Future<Campaign> get(String id) async => Campaign.fromJson(await _api.getJson('/brand/campaigns/$id'));

  @override
  Future<Campaign> create(CampaignDraft draft) async {
    final c = Campaign.fromJson(await _api.postJson('/brand/campaigns', body: draft.toJson()));
    return draft.publish ? action(c.id, 'publish') : c;
  }

  @override
  Future<Campaign> update(String id, CampaignDraft draft) async =>
      Campaign.fromJson(_obj(await _api.patch('/brand/campaigns/$id', body: draft.toJson())));

  @override
  Future<Campaign> action(String id, String action) async {
    final res = await _api.post('/brand/campaigns/$id/$action');
    final m = _obj(res);
    return m.containsKey('id') ? Campaign.fromJson(m) : get(id);
  }

  @override
  Future<DelegationRules> delegation(String id) async => DelegationRules.fromJson(await _api.getJson('/brand/campaigns/$id/delegation'));

  @override
  Future<DelegationRules> saveDelegation(String id, DelegationRules rules) async =>
      DelegationRules.fromJson(_obj(await _api.put('/brand/campaigns/$id/delegation', body: rules.toJson())));

  @override
  Future<void> requestVelvet(String brief) => _api.post('/brand/campaign-requests', body: {'brief': brief});

  @override
  Future<Paged<TrackedPost>> posts(String id, {int page = 1, int pageSize = 20}) async =>
      _paged(await _api.get('/brand/campaigns/$id/posts', query: {'page': page, 'pageSize': pageSize}), TrackedPost.fromJson);
}

class HttpBrandApplicationsRepository implements BrandApplicationsRepository {
  HttpBrandApplicationsRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<Application>> list({String? campaignId, String? status}) async => _list(
    await _api.get('/brand/applications', query: {'campaignId': campaignId, 'status': status, 'pageSize': 100}),
    Application.fromJson,
  );

  @override
  Future<Application> get(String id) async => Application.fromJson(await _api.getJson('/brand/applications/$id'));

  @override
  Future<Application> decide(String id, String action, {String? reason}) async {
    final res = _obj(await _api.post('/brand/applications/$id/$action', body: compact({'reason': reason})));
    return res.containsKey('id') ? Application.fromJson(res) : get(id);
  }

  @override
  Future<void> bulk(List<String> ids, String action) => _api.post('/brand/applications/bulk', body: {'ids': ids, 'action': action});
}

class HttpBrandReportsRepository implements BrandReportsRepository {
  HttpBrandReportsRepository(this._api);
  final ApiClient _api;

  @override
  Future<BrandDashboard> dashboard({String range = '7d'}) async =>
      BrandDashboard.fromJson(await _api.getJson('/brand/reports/dashboard', query: {'range': range}));

  @override
  Future<Paged<CampaignReport>> campaignReports({String range = 'all', String? sort, int page = 1, int pageSize = 20}) async => _paged(
    await _api.get('/brand/reports/campaigns', query: {'range': range, 'sort': sort, 'page': page, 'pageSize': pageSize}),
    CampaignReport.fromJson,
  );

  @override
  Future<String> export({
    required String scope,
    required String format,
    String? range,
    List<String> fields = const [],
    Map<String, dynamic>? filters,
  }) async => _jobId(
    await _api.post('/exports', body: compact({'scope': scope, 'format': format, 'range': range, 'fields': fields, 'filters': filters})),
  );
}

class HttpTeamRepository implements TeamRepository {
  HttpTeamRepository(this._api);
  final ApiClient _api;

  @override
  Future<Team> team() async {
    final res = await _api.get('/brand/team');
    if (res is List) return Team(members: _list(res, TeamMember.fromJson));
    return Team.fromJson(_obj(res));
  }

  @override
  Future<void> invite(List<({String email, String role})> invites) => _api.post(
    '/brand/team/invites',
    body: [
      for (final i in invites) {'email': i.email, 'role': i.role},
    ],
  );

  @override
  Future<void> resendInvite(String id) => _api.post('/brand/team/invites/$id/resend');

  @override
  Future<void> revokeInvite(String id) => _api.delete('/brand/team/invites/$id');

  @override
  Future<void> updateRole(String memberId, String role) => _api.patch('/brand/team/$memberId', body: {'role': role});

  @override
  Future<void> remove(String memberId) => _api.delete('/brand/team/$memberId');
}

class HttpBillingRepository implements BillingRepository {
  HttpBillingRepository(this._api);
  final ApiClient _api;

  @override
  Future<BillingSummary> summary() async => BillingSummary.fromJson(await _api.getJson('/brand/billing/summary'));

  @override
  Future<List<Invoice>> invoices() async => _list(await _api.get('/brand/invoices'), Invoice.fromJson);
}

class HttpBrandSettingsRepository implements BrandSettingsRepository {
  HttpBrandSettingsRepository(this._api);
  final ApiClient _api;

  @override
  Future<BrandProfile> profile() async => BrandProfile.fromJson(await _api.getJson('/brand/profile'));

  @override
  Future<BrandProfile> updateProfile(Map<String, dynamic> patch) async =>
      BrandProfile.fromJson(_obj(await _api.patch('/brand/profile', body: patch)));

  @override
  Future<Map<String, dynamic>> settings() async => _flattenSettings(await _api.getJson('/brand/settings'));

  @override
  Future<Map<String, dynamic>> saveSettings(Map<String, dynamic> settings) async =>
      _flattenSettings(_obj(await _api.put('/brand/settings', body: _expandSettings(settings))));
}

Map<String, dynamic> _q(Map<String, Object?> m) => {
  for (final e in m.entries)
    if (e.value != null && e.value.toString().isNotEmpty) e.key: e.value,
};

class HttpSessionRepository implements SessionRepository {
  HttpSessionRepository(this._api);
  final ApiClient _api;

  @override
  Future<AppSession> session() async => AppSession.fromJson(await _api.getJson('/me/session'));

  @override
  Future<AuthTokens> switchBrand(String brandId) async =>
      AuthTokens.fromJson(await _api.postJson('/auth/switch-brand', body: {'brandId': brandId}));
}

class HttpFeedRepository implements FeedRepository {
  HttpFeedRepository(this._api);
  final ApiClient _api;

  @override
  Future<CursorList<FeedItem>> feed(FeedQuery query, {String? cursor, int limit = 20}) async => CursorList.fromJson(
    await _api.getJson(
      '/feed',
      query: _q({'cursor': cursor, 'limit': limit, 'q': query.q, 'category': query.category, 'type': query.type}),
    ),
    FeedItem.fromJson,
  );

  @override
  Future<CursorList<FeedItem>> saved({String? cursor, int limit = 20}) async =>
      CursorList.fromJson(await _api.getJson('/feed/saved', query: _q({'cursor': cursor, 'limit': limit})), FeedItem.fromJson);

  @override
  Future<bool> save(String campaignId) async => jBool(_obj(await _api.post('/feed/$campaignId/save')), 'saved', true);

  @override
  Future<bool> unsave(String campaignId) async => jBool(_obj(await _api.delete('/feed/$campaignId/save')), 'saved');

  @override
  Future<SearchResults> search(String q, {String type = 'all', int limit = 10}) async =>
      SearchResults.fromJson(await _api.getJson('/search', query: {'q': q, 'type': type, 'limit': limit}));
}

class HttpPagesRepository implements PagesRepository {
  HttpPagesRepository(this._api);
  final ApiClient _api;

  @override
  Future<BrandPage> page(String slug) async => BrandPage.fromJson(await _api.getJson('/pages/$slug'));

  @override
  Future<CursorList<FeedItem>> campaigns(String slug, {String? cursor, int limit = 20}) async =>
      CursorList.fromJson(await _api.getJson('/pages/$slug/campaigns', query: _q({'cursor': cursor, 'limit': limit})), FeedItem.fromJson);

  @override
  Future<FollowResult> follow(String slug) async => FollowResult.fromJson(_obj(await _api.post('/pages/$slug/follow')));

  @override
  Future<FollowResult> unfollow(String slug) async => FollowResult.fromJson(_obj(await _api.delete('/pages/$slug/follow')));

  @override
  Future<Paged<PageSummary>> following({int page = 1, int pageSize = 20}) async =>
      _paged(await _api.get('/creator/following', query: {'page': page, 'pageSize': pageSize}), PageSummary.fromJson);
}

class HttpBrandPagesRepository implements BrandPagesRepository {
  HttpBrandPagesRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<BrandPage>> list() async => _list(await _api.get('/brand/pages'), BrandPage.fromJson);

  @override
  Future<BrandPage> get(String id) async => BrandPage.fromJson(await _api.getJson('/brand/pages/$id'));

  @override
  Future<BrandPage> create(PageDraft draft) async => BrandPage.fromJson(await _api.postJson('/brand/pages', body: draft.toJson()));

  @override
  Future<BrandPage> update(String id, Map<String, dynamic> patch) async =>
      BrandPage.fromJson(_obj(await _api.patch('/brand/pages/$id', body: patch)));

  @override
  Future<BrandPage> linkAccount(String id, {required String brandId, required String role}) async =>
      BrandPage.fromJson(await _api.postJson('/brand/pages/$id/accounts', body: {'brandId': brandId, 'role': role}));

  @override
  Future<BrandPage> unlinkAccount(String id, String brandId) async =>
      BrandPage.fromJson(_obj(await _api.delete('/brand/pages/$id/accounts/$brandId')));
}

class HttpTrustRepository implements TrustRepository {
  HttpTrustRepository(this._api);
  final ApiClient _api;

  @override
  Future<CursorList<PageSummary>> branches(String slug, {String? cursor, int limit = 20}) async =>
      CursorList.fromJson(await _api.getJson('/pages/$slug/branches', query: _q({'cursor': cursor, 'limit': limit})), PageSummary.fromJson);

  @override
  Future<CursorList<FeedItem>> branchCampaigns(String slug, {String? cursor, int limit = 20}) async => CursorList.fromJson(
    await _api.getJson('/pages/$slug/branch-campaigns', query: _q({'cursor': cursor, 'limit': limit})),
    FeedItem.fromJson,
  );

  @override
  Future<BranchRequest> requestBranch(String pageId, {required String masterPageId, String? message}) async => BranchRequest.fromJson(
    await _api.postJson('/brand/pages/$pageId/branch-requests', body: compact({'masterPageId': masterPageId, 'message': message})),
  );

  @override
  Future<List<BranchRequest>> branchRequests() async => _list(await _api.get('/brand/branch-requests'), BranchRequest.fromJson);

  @override
  Future<ReportReceipt> report({required String targetType, required String targetId, required String reason, String? details}) async =>
      ReportReceipt.fromJson(
        await _api.postJson(
          '/reports',
          body: compact({'targetType': targetType, 'targetId': targetId, 'reason': reason, 'details': details}),
        ),
      );

  @override
  Future<ReviewState> reviewState(String applicationId, {required String side}) async =>
      ReviewState.fromJson(await _api.getJson('/$side/applications/$applicationId/review'));

  @override
  Future<Review> submitReview(String applicationId, {required String side, required Map<String, int> scores, String? text}) async =>
      Review.fromJson(await _api.postJson('/$side/applications/$applicationId/review', body: compact({...scores, 'text': text})));

  @override
  Future<Review> reply(String reviewId, String text) async =>
      Review.fromJson(await _api.postJson('/reviews/$reviewId/reply', body: {'text': text}));

  @override
  Future<CursorList<Review>> pageReviews(String slug, {String? cursor, int limit = 20}) async =>
      CursorList.fromJson(await _api.getJson('/pages/$slug/reviews', query: _q({'cursor': cursor, 'limit': limit})), Review.fromJson);

  @override
  Future<CursorList<Review>> creatorReviews(String creatorId, {String? cursor, int limit = 20}) async => CursorList.fromJson(
    await _api.getJson('/creators/$creatorId/reviews', query: _q({'cursor': cursor, 'limit': limit})),
    Review.fromJson,
  );

  @override
  Future<List<EnforcementAction>> myEnforcement() async => _list(await _api.get('/enforcement/mine'), EnforcementAction.fromJson);

  @override
  Future<EnforcementAction> appeal(String id, String text) async =>
      EnforcementAction.fromJson(await _api.postJson('/enforcement/$id/appeal', body: {'text': text}));

  @override
  Future<VerificationProgress> verification({required String side}) async =>
      VerificationProgress.fromJson(await _api.getJson('/$side/verification/progress'));

  @override
  Future<VerificationProgress> evaluate({required String side}) async =>
      VerificationProgress.fromJson(await _api.postJson('/$side/verification/evaluate'));
}

class HttpStoreRepository implements StoreRepository {
  HttpStoreRepository(this._api);
  final ApiClient _api;

  @override
  Future<StoreCatalog> catalog({required String channel}) async =>
      StoreCatalog.fromJson(await _api.getJson('/store/catalog', query: {'channel': channel}));

  @override
  Future<Wallet> wallet() async => Wallet.fromJson(await _api.getJson('/wallet'));

  @override
  Future<CursorList<LedgerLine>> ledger({String? cursor, int limit = 30}) async =>
      CursorList.fromJson(await _api.getJson('/wallet/ledger', query: _q({'cursor': cursor, 'limit': limit})), LedgerLine.fromJson);

  @override
  Future<CursorList<StoreOrder>> orders({String? cursor, int limit = 20}) async =>
      CursorList.fromJson(await _api.getJson('/store/orders', query: _q({'cursor': cursor, 'limit': limit})), StoreOrder.fromJson);

  @override
  Future<StoreOrder> verifyApple({required String productId, String? signedTransaction, String? receiptData}) async => StoreOrder.fromJson(
    await _api.postJson(
      '/store/iap/apple/verify',
      body: compact({'productId': productId, 'signedTransaction': signedTransaction, 'receiptData': receiptData}),
    ),
  );

  @override
  Future<StoreOrder> verifyGoogle({required String productId, required String purchaseToken, required String kind}) async =>
      StoreOrder.fromJson(
        await _api.postJson('/store/iap/google/verify', body: {'productId': productId, 'purchaseToken': purchaseToken, 'kind': kind}),
      );

  @override
  Future<CouponCheck> validateCoupon(String code, {required String itemType, required String itemId}) async => CouponCheck.fromJson(
    await _api.postJson(
      '/store/coupons/validate',
      body: {
        'code': code,
        'item': {'type': itemType, 'id': itemId},
      },
    ),
  );

  @override
  Future<Entitlements> entitlements() async => Entitlements.fromJson(await _api.getJson('/entitlements'));

  @override
  Future<Paywall> paywall(String feature) async => Paywall.fromJson(await _api.getJson('/paywall/$feature'));

  @override
  Future<Subscription?> subscription() async {
    final v = await _api.get('/subscription');
    return v is Map && v.isNotEmpty ? Subscription.fromJson(Map<String, dynamic>.from(v)) : null;
  }

  @override
  Future<Subscription> cancelSubscription({String? reason}) async =>
      Subscription.fromJson(await _api.postJson('/subscription/cancel', body: compact({'reason': reason})));

  @override
  Future<Subscription> resumeSubscription() async => Subscription.fromJson(await _api.postJson('/subscription/resume'));

  @override
  Future<List<BoostProduct>> boostProducts() async => _list(await _api.get('/boosts/products'), BoostProduct.fromJson);

  @override
  Future<Boost> createBoost(BoostDraft draft) async => Boost.fromJson(await _api.postJson('/boosts', body: draft.toJson()));

  @override
  Future<List<Boost>> boosts({String? status}) async => _list(await _api.get('/boosts', query: _q({'status': status})), Boost.fromJson);

  @override
  Future<Boost> cancelBoost(String id) async => Boost.fromJson(await _api.postJson('/boosts/$id/cancel'));

  @override
  Future<BoostAnalytics> boostAnalytics(String id) async => BoostAnalytics.fromJson(await _api.getJson('/boosts/$id/analytics'));

  @override
  Future<void> boostEvent(String id, String type) async => _api.post('/boosts/$id/events', body: {'type': type});

  @override
  Future<ReferralInfo> referral() async => ReferralInfo.fromJson(await _api.getJson('/referrals/me'));

  @override
  Future<void> redeemReferral(String code) async => _api.post('/referrals/redeem', body: {'code': code});

  @override
  Future<StreakStatus> checkIn() async => StreakStatus.fromJson(await _api.postJson('/streaks/check-in'));

  @override
  Future<List<Achievement>> achievements() async => _list(await _api.get('/achievements'), Achievement.fromJson);

  @override
  Future<int> claimAchievement(String key) async => jInt(await _api.postJson('/achievements/$key/claim'), 'rewardGems');

  @override
  Future<List<LeaderboardEntry>> leaderboard({String? category, String period = '30d', int limit = 50}) async => _list(
    await _api.get('/leaderboards/creators', query: _q({'category': category, 'period': period, 'limit': limit})),
    LeaderboardEntry.fromJson,
  );

  @override
  Future<List<Offer>> offers() async => _list(await _api.get('/offers'), Offer.fromJson);
}
