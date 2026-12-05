library;

import '../../models/models.dart';
import '../../network/api_exception.dart';
import '../../storage/token_store.dart';
import '../repositories.dart';
import 'mock_db.dart';
import 'mock_pages_repositories.dart';

final MockDb _db = MockDb.I;

Future<void> _ready([int ms = 250]) async {
  await _db.ready;
  await MockDb.latency(ms);
}

class MockPrivacyRepository implements PrivacyRepository {
  @override
  Future<PrivacyNotice> notice({String locale = 'en'}) async {
    await _ready();
    return const PrivacyNotice(
      id: 'mock-notice',
      version: '1.0',
      noticeUrl: 'https://velvetpitch.in/privacy/',
      grievanceOfficer: GrievanceOfficer(name: 'Grievance Officer', email: 'grievance@velvetpitch.in'),
    );
  }
}

class MockAuthRepository implements AuthRepository {
  String _pendingKind = 'creator';
  bool _pendingNew = false;

  static String _mask(String id) {
    if (id.contains('@')) {
      final parts = id.split('@');
      final name = parts.first;
      return '${name.isEmpty ? '' : name[0]}•••@${parts.last}';
    }
    final digits = id.replaceAll(RegExp(r'\D'), '');
    if (digits.length < 4) return id;
    return '+91 ${digits.substring(0, 2)}••••${digits.substring(digits.length - 2)}';
  }

  OtpSent _sent(String channel, String identifier) =>
      OtpSent(otpId: _db.nextId('otp'), maskedTarget: _mask(identifier), channel: channel, resendAfterSec: 30, expiresInSec: 300);

  @override
  Future<OtpSent> sendOtp({required String channel, required String identifier, String purpose = 'login', String? roleHint}) async {
    await _ready(400);
    if (identifier.trim().isEmpty) {
      throw const ApiException(status: 422, code: 'VALIDATION_FAILED', message: 'Enter your phone number or email.');
    }
    _pendingKind = roleHint ?? mockKindFor(identifier);
    _pendingNew = purpose == 'signup';
    return _sent(channel, identifier);
  }

  @override
  Future<AuthTokens> verifyOtp({required String otpId, required String code}) async {
    await _ready(400);
    if (code.length != 6 || code == '000000') {
      throw const ApiException(status: 400, code: 'OTP_INVALID', message: 'That code is incorrect. Try again.');
    }
    return _tokens(_pendingKind, isNew: _pendingNew);
  }

  @override
  Future<OtpSent> signupCreator(CreatorSignup body) async {
    await _ready(400);
    _pendingKind = 'creator';
    _pendingNew = true;
    return _sent('whatsapp', body.whatsapp);
  }

  @override
  Future<OtpSent> signupBrand(BrandSignup body) async {
    await _ready(400);
    _pendingKind = 'brand_member';
    _pendingNew = true;
    return _sent('email', body.workEmail);
  }

  @override
  Future<LoginResult> login({required String email, required String password}) async {
    await _ready(400);
    if (password.length < 6) {
      throw const ApiException(status: 401, code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.');
    }
    return LoginResult(tokens: _tokens(mockKindFor(email) == 'dual' ? 'dual' : 'brand_member'));
  }

  @override
  Future<AuthTokens> verifyMfa({required String mfaToken, required String code}) async {
    await _ready();
    return _tokens('brand_member');
  }

  @override
  Future<LoginResult> google(String idToken) async {
    await _ready();
    return LoginResult(tokens: _tokens(idToken.startsWith('brand') ? 'brand_member' : 'creator'));
  }

  @override
  Future<void> forgotPassword(String email) => _ready();

  @override
  Future<InviteAcceptResult> acceptInvite({required String token, String? name, String? phone}) async {
    await _ready(400);
    return InviteAcceptResult(
      brandId: _db.brandId,
      brandName: _db.myBrand.name,
      role: 'analyst',
      userId: _db.nextId('u'),
      nextStep: 'set_password',
      setPasswordToken: 'mock-set-password-$token',
      setPasswordExpiresAt: DateTime.now().add(const Duration(minutes: 30)),
    );
  }

  @override
  Future<LoginResult> setPassword({required String token, required String password}) async {
    await _ready(400);
    if (password.length < 8) {
      throw const ApiException(status: 422, code: 'VALIDATION_FAILED', message: 'Use at least 8 characters.');
    }
    return LoginResult(tokens: _tokens('brand_member'));
  }

  @override
  Future<void> logout() => _ready(100);

  AuthTokens _tokens(String kind, {bool isNew = false}) => AuthTokens(
    accessToken: 'mock-access-$kind',
    refreshToken: 'mock-refresh-$kind',
    expiresIn: 900,
    user: mockMe(kind),
    isNewUser: isNew,
  );
}

Me mockMe(String kind) {
  if (kind == 'brand_member') {
    final owner = _db.team.isEmpty ? null : _db.team.first;
    return Me(
      id: owner?.userId ?? 'u_brand',
      kind: 'brand_member',
      name: owner?.name ?? 'Brand owner',
      avatarUrl: owner?.avatarUrl,
      brandId: _db.brandId,
      brandRole: 'owner',
      permissions: const [
        'brand.read',
        'brand.update',
        'campaign.read',
        'campaign.create',
        'campaign.update',
        'campaign.publish',
        'application.read',
        'application.decide',
        'report.read',
        'team.manage',
        'billing.read',
      ],
      onboardingStage: 'complete',
    );
  }
  final c = _db.me;
  return Me(id: 'u_${c.id}', kind: 'creator', name: c.name, avatarUrl: c.avatarUrl, creatorId: c.id, onboardingStage: 'complete');
}

class MockMeRepository implements MeRepository {
  MockMeRepository(this._tokens);
  final TokenStore _tokens;

  @override
  Future<Me> me() async {
    await _ready(150);
    final at = await _tokens.accessToken;
    if (at == null) throw const ApiException(status: 401, code: ApiException.unauthorized, message: 'Not signed in.');
    return mockMe(at.contains('brand') ? 'brand_member' : 'creator');
  }

  @override
  Future<void> registerDevice({required String token, required String platform}) => _ready(50);
}

class MockLookupsRepository implements LookupsRepository {
  @override
  Future<Lookups> lookups() async {
    await _ready(50);
    return _db.lookups;
  }
}

class MockNotificationsRepository implements NotificationsRepository {
  MockNotificationsRepository(this._tokens);
  final TokenStore _tokens;

  Future<String> _audience() async => ((await _tokens.accessToken) ?? '').contains('brand') ? 'brand' : 'creator';

  @override
  Future<List<AppNotification>> list() async {
    await _ready();
    final list = [...?_db.notifications[await _audience()]];
    list.sort((a, b) => (b.at ?? DateTime(0)).compareTo(a.at ?? DateTime(0)));
    return list;
  }

  @override
  Future<void> markRead(String id) async {
    await _ready(80);
    final a = await _audience();
    _db.notifications[a] = [for (final n in _db.notifications[a] ?? <AppNotification>[]) n.id == id ? n.copyWith(read: true) : n];
  }

  @override
  Future<void> markAllRead() async {
    await _ready(80);
    final a = await _audience();
    _db.notifications[a] = [for (final n in _db.notifications[a] ?? <AppNotification>[]) n.copyWith(read: true)];
  }
}

class MockUploadsRepository implements UploadsRepository {
  @override
  Future<PresignedUpload> presign({required String purpose, required String contentType, required int sizeBytes}) async {
    await _ready(120);
    if (sizeBytes > 15 * 1024 * 1024) {
      throw const ApiException(status: 413, code: 'FILE_TOO_LARGE', message: 'Files must be under 15 MB.');
    }
    return PresignedUpload(
      uploadUrl: 'https://storage.mock/upload',
      key: 'mock/$purpose/${_db.nextId('file')}',
      expiresAt: DateTime.now().add(const Duration(minutes: 10)),
    );
  }

  @override
  Future<String> upload(PresignedUpload target, List<int> bytes, {void Function(double progress)? onProgress}) async {
    for (var i = 1; i <= 5; i++) {
      await Future.delayed(const Duration(milliseconds: 120));
      onProgress?.call(i / 5);
    }
    return target.key;
  }
}

class MockJobsRepository implements JobsRepository {
  @override
  Future<Job> get(String id) async {
    await _ready(500);
    return _db.pollJob(id);
  }
}

class MockCampaignsRepository implements CampaignsRepository {
  @override
  Future<Paged<Campaign>> search(CampaignQuery q, {int page = 1}) async {
    await _ready();
    final query = q.q?.trim().toLowerCase() ?? '';
    final list = _db.campaigns.values.where((c) {
      if (c.status != 'live') return false;
      if (q.type != null && c.type != q.type) return false;
      if (q.category != null && c.category.toLowerCase() != q.category!.toLowerCase()) return false;
      if (q.tier != null && c.criteria.tiers.isNotEmpty && !c.criteria.tiers.contains(q.tier)) return false;
      if (q.budgetMinPaise != null && c.valuePaise < q.budgetMinPaise!) return false;
      if (q.budgetMaxPaise != null && c.valuePaise > q.budgetMaxPaise!) return false;
      if (query.isNotEmpty && !c.title.toLowerCase().contains(query) && !c.brand.name.toLowerCase().contains(query)) {
        return false;
      }
      return true;
    }).toList()..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));
    return Paged(data: list, page: 1, pageSize: list.length, total: list.length);
  }

  @override
  Future<Campaign> get(String id) async {
    await _ready();
    final c = _db.campaigns[id];
    if (c == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Campaign not found.');
    return c;
  }

  @override
  Future<ApplyResult> apply(String campaignId, {String? note}) async {
    await _ready(500);
    final c = _db.campaigns[campaignId];
    if (c == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Campaign not found.');
    final already = _db.applications.values.any(
      (a) => a.campaign.id == campaignId && a.creator?.id == _db.creatorId && a.status != 'withdrawn',
    );
    if (already) {
      throw const ApiException(status: 409, code: ApiException.alreadyApplied, message: "You've already applied to this campaign.");
    }
    final cr = _db.credits;
    if (cr.balance < c.creditCost) {
      throw ApiException(
        status: 402,
        code: ApiException.insufficientCredits,
        message: 'Not enough credits.',
        details: {'balance': cr.balance, 'required': c.creditCost, 'resetsOn': dayOut(cr.resetsOn)},
      );
    }
    final now = DateTime.now();
    final app = Application(
      id: _db.nextId('app'),
      campaign: c.copyWith(hasApplied: true),
      creator: _db.me,
      status: 'applied',
      appliedAt: now,
      note: note,
      creditCost: c.creditCost,
      timeline: [TimelineEvent(event: 'Applied', at: now)],
    );
    _db.applications[app.id] = app;
    _db.campaigns[c.id] = c.copyWith(hasApplied: true, applicantsCount: c.applicantsCount + 1);
    _db.credits = Credits(
      balance: cr.balance - c.creditCost,
      monthlyFree: cr.monthlyFree,
      usedThisMonth: cr.usedThisMonth + c.creditCost,
      resetsOn: cr.resetsOn,
      history: [
        CreditEntry(id: _db.nextId('cr'), delta: -c.creditCost, reason: 'application_spend', label: 'Applied — ${c.title}', at: now),
        ...cr.history,
      ],
    );
    return ApplyResult(application: _db.forCreator(app), creditsCharged: c.creditCost, balanceAfter: _db.credits.balance);
  }
}

class MockApplicationsRepository implements ApplicationsRepository {
  Application _mine(String id) {
    final a = _db.applications[id];
    if (a == null || a.creator?.id != _db.creatorId) {
      throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Application not found.');
    }
    return a;
  }

  @override
  Future<List<Application>> list({String? status}) async {
    await _ready();
    return _db.applications.values
        .where((a) => a.creator?.id == _db.creatorId && (status == null || a.status == status))
        .map(_db.forCreator)
        .toList()
      ..sort((a, b) => (b.appliedAt ?? DateTime(0)).compareTo(a.appliedAt ?? DateTime(0)));
  }

  @override
  Future<Application> get(String id) async {
    await _ready();
    return _db.forCreator(_mine(id));
  }

  @override
  Future<Application> withdraw(String id) async {
    await _ready(400);
    final a = _mine(id);
    if (!a.canWithdraw) {
      throw const ApiException(status: 409, code: 'INVALID_STATE', message: 'This application can no longer be withdrawn.');
    }
    final now = DateTime.now();
    final updated = a.copyWith(
      status: 'withdrawn',
      timeline: [
        ...a.timeline,
        TimelineEvent(event: 'Withdrawn', at: now),
      ],
    );
    _db.applications[id] = updated;
    if (a.status == 'applied') {
      final cr = _db.credits;
      _db.credits = Credits(
        balance: cr.balance + a.creditCost,
        monthlyFree: cr.monthlyFree,
        usedThisMonth: (cr.usedThisMonth - a.creditCost).clamp(0, 1 << 30),
        resetsOn: cr.resetsOn,
        history: [
          CreditEntry(id: _db.nextId('cr'), delta: a.creditCost, reason: 'refund', label: 'Refund — ${a.campaign.title}', at: now),
          ...cr.history,
        ],
      );
    }
    return _db.forCreator(updated);
  }

  @override
  Future<Application> submitContent(String id, {required String url, String? caption}) async {
    await _ready(500);
    final a = _mine(id);
    final updated = a.copyWith(
      status: 'content_submitted',
      liveLink: url,
      timeline: [
        ...a.timeline,
        TimelineEvent(event: 'Content submitted', at: DateTime.now()),
      ],
    );
    _db.applications[id] = updated;
    return _db.forCreator(updated);
  }

  @override
  Future<PostMetrics> metrics(String id) async {
    await _ready();
    return _mine(id).metrics ?? PostMetrics(capturedAt: DateTime.now());
  }
}

class MockCreatorProfileRepository implements CreatorProfileRepository {
  @override
  Future<CreatorProfile> get() async {
    await _ready();
    final me = _db.me;
    return CreatorProfile.fromJson({
      ...me.toJson(),
      'portfolio': [for (final p in _db.portfolio[me.id] ?? const <PortfolioItem>[]) p.toJson()],
    });
  }

  @override
  Future<CreatorProfile> update(CreatorProfilePatch patch) async {
    await _ready(400);
    final p = patch.toJson()
      ..remove('avatarKey')
      ..remove('coverKey');
    final updated = CreatorProfile.fromJson({..._db.me.toJson(), ...p});
    _db.creators[_db.creatorId] = updated;
    return get();
  }

  @override
  Future<Map<String, dynamic>> settings() async {
    await _ready(100);
    return Map.of(_db.creatorSettings);
  }

  @override
  Future<Map<String, dynamic>> saveSettings(Map<String, dynamic> settings) async {
    await _ready(200);
    _db.creatorSettings = {..._db.creatorSettings, ...settings};
    return Map.of(_db.creatorSettings);
  }
}

class MockKycRepository implements KycRepository {
  KycOverview _set(String type, String status, {String? last4}) {
    final docs = [
      for (final d in _db.kyc.docs)
        d.type == type ? KycDoc(type: type, status: status, last4: last4 ?? d.last4, updatedAt: DateTime.now()) : d,
      if (!_db.kyc.docs.any((d) => d.type == type)) KycDoc(type: type, status: status, last4: last4, updatedAt: DateTime.now()),
    ];
    _db.kyc = KycOverview(overallStatus: _overall(docs), docs: docs, payoutAccount: _db.kyc.payoutAccount);
    return _db.kyc;
  }

  static String _overall(List<KycDoc> docs) {
    if (docs.any((d) => d.status == 'rejected')) return 'rejected';
    final required = docs.where((d) => d.type != 'gst');
    if (required.every((d) => d.status == 'verified')) return 'verified';
    if (docs.any((d) => d.status != 'not_started')) return 'pending';
    return 'not_started';
  }

  @override
  Future<KycOverview> overview() async {
    await _ready();
    return _db.kyc;
  }

  @override
  Future<KycOverview> submitPan({required String pan, required String nameOnPan}) async {
    await _ready(500);
    if (!RegExp(r'^[A-Z]{5}[0-9]{4}[A-Z]$').hasMatch(pan.toUpperCase())) {
      throw const ApiException(status: 422, code: 'VALIDATION_FAILED', message: 'Enter a valid PAN (e.g. ABCDE1234F).');
    }
    return _set('pan', 'verified', last4: pan.substring(pan.length - 4).toUpperCase());
  }

  @override
  Future<String> startDigilocker() async {
    await _ready(300);
    _set('aadhaar', 'pending');
    return 'https://www.digilocker.gov.in/';
  }

  @override
  Future<KycOverview> uploadDocument({required String type, required String key}) async {
    await _ready(400);
    return _set(type, 'pending');
  }

  @override
  Future<KycOverview> saveBank({required String holderName, required String accountNumber, required String ifsc}) async {
    await _ready(500);
    if (!RegExp(r'^[A-Z]{4}0[A-Z0-9]{6}$').hasMatch(ifsc.toUpperCase())) {
      throw const ApiException(status: 422, code: 'VALIDATION_FAILED', message: 'Enter a valid IFSC (e.g. HDFC0001234).');
    }
    final last4 = accountNumber.length >= 4 ? accountNumber.substring(accountNumber.length - 4) : accountNumber;
    _set('bank_account', 'verified', last4: last4);
    _db.kyc = KycOverview(
      overallStatus: _db.kyc.overallStatus,
      docs: _db.kyc.docs,
      payoutAccount: PayoutAccount(holderName: holderName, accountLast4: last4, ifsc: ifsc.toUpperCase(), verified: true),
    );
    return _db.kyc;
  }

  @override
  Future<KycOverview> saveGst({String? gstin, bool skip = false}) async {
    await _ready(400);
    return _set('gst', skip ? 'skipped' : 'verified', last4: gstin == null || gstin.length < 4 ? null : gstin.substring(gstin.length - 4));
  }

  @override
  Future<KycOverview> submit() async {
    await _ready(500);
    _db.kyc = KycOverview(
      overallStatus: _overall(_db.kyc.docs) == 'verified' ? 'verified' : 'pending',
      docs: _db.kyc.docs,
      payoutAccount: _db.kyc.payoutAccount,
    );
    return _db.kyc;
  }
}

class MockSocialsRepository implements SocialsRepository {
  void _setSocial(String platform, bool connected) {
    final me = _db.me;
    final socials = [
      for (final s in me.socials)
        s.platform == platform
            ? SocialAccount(
                platform: platform,
                username: s.username,
                connected: connected,
                status: connected ? 'active' : 'disconnected',
                followers: connected ? (s.followers ?? me.followers) : null,
                lastSyncedAt: connected ? DateTime.now() : null,
              )
            : s,
      if (!me.socials.any((s) => s.platform == platform) && connected)
        SocialAccount(
          platform: platform,
          username: me.handle.replaceAll('@', ''),
          connected: true,
          status: 'active',
          lastSyncedAt: DateTime.now(),
        ),
    ];
    _db.creators[me.id] = CreatorProfile.fromJson({
      ...me.toJson(),
      'socials': [for (final s in socials) s.toJson()],
    });
  }

  @override
  Future<List<SocialAccount>> list() async {
    await _ready();
    return _db.me.socials;
  }

  @override
  Future<String> connect(String platform) async {
    await _ready(300);
    _setSocial(platform, true);
    return platform == 'youtube'
        ? 'https://accounts.google.com/o/oauth2/v2/auth?mock=1'
        : 'https://www.instagram.com/oauth/authorize?mock=1';
  }

  @override
  Future<void> disconnect(String platform) async {
    await _ready(300);
    _setSocial(platform, false);
  }
}

class MockPortfolioRepository implements PortfolioRepository {
  List<PortfolioItem> get _items => _db.portfolio.putIfAbsent(_db.creatorId, () => []);

  @override
  Future<List<PortfolioItem>> list() async {
    await _ready();
    return List.of(_items);
  }

  @override
  Future<PortfolioItem> add(PortfolioDraft draft) async {
    await _ready(400);
    final item = PortfolioItem(
      id: _db.nextId('p'),
      brandName: draft.brandName,
      title: draft.title,
      type: draft.type,
      link: draft.link,
      position: _items.length,
    );
    _items.add(item);
    return item;
  }

  @override
  Future<PortfolioItem> update(String id, PortfolioDraft draft) async {
    await _ready(300);
    final i = _items.indexWhere((p) => p.id == id);
    if (i < 0) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Item not found.');
    final old = _items[i];
    final item = PortfolioItem(
      id: id,
      brandName: draft.brandName,
      title: draft.title,
      type: draft.type,
      coverUrl: old.coverUrl,
      link: draft.link,
      views: old.views,
      likes: old.likes,
      position: old.position,
    );
    _items[i] = item;
    return item;
  }

  @override
  Future<void> delete(String id) async {
    await _ready(300);
    _items.removeWhere((p) => p.id == id);
  }

  @override
  Future<List<PortfolioTemplate>> templates() async {
    await _ready(100);
    return List.of(_db.templates);
  }

  @override
  Future<String> export({required String templateId, required List<String> itemIds}) async {
    await _ready(300);
    return _db.createJob('portfolio.pdf');
  }
}

class MockCreatorDashboardRepository implements CreatorDashboardRepository {
  @override
  Future<CreatorDashboard> dashboard() async {
    await _ready();
    return _db.creatorDashboard;
  }
}

class MockPayoutsRepository implements PayoutsRepository {
  @override
  Future<Payouts> payouts() async {
    await _ready();
    return _db.payouts;
  }
}

class MockCreditsRepository implements CreditsRepository {
  @override
  Future<Credits> credits() async {
    await _ready();
    return _db.credits;
  }
}

class MockInvoicesRepository implements InvoicesRepository {
  @override
  Future<List<Invoice>> list() async {
    await _ready();
    return List.of(_db.invoices)..sort((a, b) => (b.issuedAt ?? DateTime(0)).compareTo(a.issuedAt ?? DateTime(0)));
  }

  @override
  Future<Invoice> create(InvoiceDraft draft) async {
    await _ready(400);
    final gst = draft.applyGst ? (draft.amountPaise * 0.18).round() : 0;
    final id = _db.nextId('inv');
    final inv = Invoice(
      id: id,
      number: 'INV-2026-${id.split('_').last}',
      brandName: draft.brandName,
      campaignId: draft.campaignId,
      issuedAt: DateTime.now(),
      amountPaise: draft.amountPaise,
      gstPaise: gst,
      totalPaise: draft.amountPaise + gst,
      status: 'pending',
    );
    _db.invoices.add(inv);
    return inv;
  }

  @override
  Future<String> pdf(String id) async {
    await _ready(200);
    return _db.createJob('invoice.pdf');
  }
}

class MockHashtagsRepository implements HashtagsRepository {
  @override
  Future<Hashtags> hashtags() async {
    await _ready();
    return _db.hashtags;
  }
}

class MockRateCardRepository implements RateCardRepository {
  @override
  Future<String> generate({required String brandName, required List<String> deliverables, required int ratePaise}) async {
    await _ready(300);
    return _db.createJob('ratecard.pdf');
  }
}

class MockBrandCampaignsRepository implements BrandCampaignsRepository {
  Campaign _own(String id) {
    final c = _db.campaigns[id];
    if (c == null || c.brand.id != _db.brandId) {
      throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Campaign not found.');
    }
    return c;
  }

  @override
  Future<List<Campaign>> list({String? status}) async {
    await _ready();
    return _db.campaigns.values.where((c) => c.brand.id == _db.brandId && (status == null || c.status == status)).toList()
      ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));
  }

  @override
  Future<Campaign> get(String id) async {
    await _ready();
    return _own(id);
  }

  Campaign _fromDraft(String id, CampaignDraft d, {Campaign? base}) => Campaign(
    id: id,
    brand: _db.brandSummary(_db.brandId),
    title: d.title,
    coverUrl: base?.coverUrl,
    type: d.type,
    contentType: d.contentType,
    budgetPaise: d.budgetPaise,
    productValuePaise: d.productValuePaise,
    deliverables: d.deliverables,
    slots: d.slots,
    slotsFilled: base?.slotsFilled ?? 0,
    applicantsCount: base?.applicantsCount ?? 0,
    deadline: d.deadline,
    guidelines: d.guidelines,
    criteria: d.criteria,
    status: base?.status ?? (d.publish ? 'live' : 'draft'),
    creditCost: base?.creditCost ?? (d.type == 'paid' ? 30 : 20),
    createdAt: base?.createdAt ?? DateTime.now(),
    publishedAt: base?.publishedAt ?? (d.publish ? DateTime.now() : null),
  );

  @override
  Future<Campaign> create(CampaignDraft draft) async {
    await _ready(600);
    final c = _fromDraft(_db.nextId('cmp'), draft);
    _db.campaigns[c.id] = c;
    MockPagesStore.I.campaignPage[c.id] = draft.pageId ?? 'pg_${_db.brandId}';
    return c;
  }

  @override
  Future<Campaign> update(String id, CampaignDraft draft) async {
    await _ready(400);
    final c = _fromDraft(id, draft, base: _own(id));
    _db.campaigns[id] = c;
    return c;
  }

  @override
  Future<Campaign> action(String id, String action) async {
    await _ready(400);
    final c = _own(id);
    final status = switch (action) {
      'publish' => 'live',
      'pause' => 'paused',
      'resume' => 'live',
      'close' => 'completed',
      _ => c.status,
    };
    final updated = c.copyWith(status: status, publishedAt: action == 'publish' ? DateTime.now() : null);
    _db.campaigns[id] = updated;
    return updated;
  }

  @override
  Future<DelegationRules> delegation(String id) async {
    await _ready(150);
    return _db.delegation[id] ?? const DelegationRules(minTrustScore: 75);
  }

  @override
  Future<DelegationRules> saveDelegation(String id, DelegationRules rules) async {
    await _ready(300);
    _db.delegation[id] = rules;
    return rules;
  }

  @override
  Future<void> requestVelvet(String brief) => _ready(500);

  @override
  Future<Paged<TrackedPost>> posts(String id, {int page = 1, int pageSize = 20}) async {
    await _ready();
    _own(id);
    return Paged(data: const <TrackedPost>[], page: page, pageSize: pageSize, total: 0);
  }
}

class MockBrandApplicationsRepository implements BrandApplicationsRepository {
  Application _own(String id) {
    final a = _db.applications[id];
    if (a == null || a.campaign.brand.id != _db.brandId) {
      throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Application not found.');
    }
    return a;
  }

  @override
  Future<List<Application>> list({String? campaignId, String? status}) async {
    await _ready();
    return _db.applications.values
        .where(
          (a) =>
              a.campaign.brand.id == _db.brandId &&
              a.status != 'withdrawn' &&
              (campaignId == null || a.campaign.id == campaignId) &&
              (status == null || a.status == status),
        )
        .map(_db.forBrand)
        .toList()
      ..sort((a, b) => (b.appliedAt ?? DateTime(0)).compareTo(a.appliedAt ?? DateTime(0)));
  }

  @override
  Future<Application> get(String id) async {
    await _ready();
    return _db.forBrand(_own(id));
  }

  Application _decide(String id, String action, String? reason) {
    final a = _own(id);
    final status = switch (action) {
      'shortlist' => 'shortlisted',
      'approve' => a.status == 'content_submitted' ? 'live' : 'shortlisted',
      'reject' => 'rejected',
      _ => a.status,
    };
    final label = switch (status) {
      'shortlisted' => 'Shortlisted',
      'live' => 'Content approved — live tracking on',
      'rejected' => 'Rejected',
      _ => action,
    };
    final updated = a.copyWith(
      status: status,
      reason: reason,
      timeline: [
        ...a.timeline,
        TimelineEvent(event: label, at: DateTime.now(), actor: 'brand'),
      ],
    );
    _db.applications[id] = updated;
    return updated;
  }

  @override
  Future<Application> decide(String id, String action, {String? reason}) async {
    await _ready(400);
    return _db.forBrand(_decide(id, action, reason));
  }

  @override
  Future<void> bulk(List<String> ids, String action) async {
    await _ready(600);
    for (final id in ids) {
      _decide(id, action, null);
    }
  }
}

class MockBrandReportsRepository implements BrandReportsRepository {
  @override
  Future<BrandDashboard> dashboard({String range = '7d'}) async {
    await _ready();
    final f = switch (range) {
      '30d' => 4.1,
      '90d' => 11.8,
      'all' => 26.0,
      _ => 1.0,
    };
    final k = _db.brandDashboard.kpis;
    return BrandDashboard(
      kpis: BrandKpis(
        liveCampaigns: _db.campaigns.values.where((c) => c.brand.id == _db.brandId && c.status == 'live').length,
        totalApplicants: (k.totalApplicants * f).round(),
        activeCreators: k.activeCreators,
        totalReach: (k.totalReach * f).round(),
        totalEngagement: (k.totalEngagement * f).round(),
        spendMtdPaise: k.spendMtdPaise,
      ),
      weeklyReach: _db.brandDashboard.weeklyReach,
    );
  }

  @override
  Future<Paged<CampaignReport>> campaignReports({String range = 'all', String? sort, int page = 1, int pageSize = 20}) async {
    await _ready();
    final own = _db.campaigns.values.where((c) => c.brand.id == _db.brandId).map((c) => c.id).toSet();
    final mine = _db.reports.where((r) => own.contains(r.campaignId)).toList();
    final rows = mine.isEmpty ? List.of(_db.reports) : mine;
    final field = (sort ?? '').replaceFirst('-', '');
    if (field.isNotEmpty) {
      num key(CampaignReport r) => switch (field) {
        'reach' => r.reach,
        'engagement' => r.engagement,
        'ctr' => r.ctr,
        'posts' => r.posts,
        'cpePaise' => r.cpePaise,
        _ => 0,
      };
      rows.sort((a, b) => field == 'title' ? a.title.compareTo(b.title) : key(a).compareTo(key(b)));
      if (sort!.startsWith('-')) {
        final reversed = rows.reversed.toList();
        rows
          ..clear()
          ..addAll(reversed);
      }
    }
    final start = ((page - 1) * pageSize).clamp(0, rows.length);
    final end = (start + pageSize).clamp(0, rows.length);
    return Paged(data: rows.sublist(start, end), page: page, pageSize: pageSize, total: rows.length);
  }

  @override
  Future<String> export({
    required String scope,
    required String format,
    String? range,
    List<String> fields = const [],
    Map<String, dynamic>? filters,
  }) async {
    await _ready(300);
    return _db.createJob('export.$format');
  }
}

class MockTeamRepository implements TeamRepository {
  @override
  Future<Team> team() async {
    await _ready();
    return Team(members: List.of(_db.team), invites: List.of(_db.invites));
  }

  @override
  Future<void> invite(List<({String email, String role})> invites) async {
    await _ready(500);
    final now = DateTime.now();
    for (final i in invites) {
      if (_db.team.any((m) => m.email == i.email) || _db.invites.any((x) => x.email == i.email)) {
        throw ApiException(status: 409, code: 'CONFLICT', message: '${i.email} is already on the team or invited.');
      }
      _db.invites.add(
        TeamInvite(id: _db.nextId('inv'), email: i.email, role: i.role, sentAt: now, expiresAt: now.add(const Duration(days: 7))),
      );
    }
  }

  @override
  Future<void> resendInvite(String id) async {
    await _ready(300);
    final i = _db.invites.indexWhere((x) => x.id == id);
    if (i >= 0) {
      final old = _db.invites[i];
      final now = DateTime.now();
      _db.invites[i] = TeamInvite(id: id, email: old.email, role: old.role, sentAt: now, expiresAt: now.add(const Duration(days: 7)));
    }
  }

  @override
  Future<void> revokeInvite(String id) async {
    await _ready(300);
    _db.invites.removeWhere((x) => x.id == id);
  }

  @override
  Future<void> updateRole(String memberId, String role) async {
    await _ready(300);
    final i = _db.team.indexWhere((m) => m.id == memberId);
    if (i < 0) return;
    final m = _db.team[i];
    if (m.role == 'owner') {
      throw const ApiException(status: 403, code: 'FORBIDDEN', message: "The owner's role can't be changed here.");
    }
    _db.team[i] = TeamMember(
      id: m.id,
      userId: m.userId,
      name: m.name,
      email: m.email,
      role: role,
      avatarUrl: m.avatarUrl,
      lastActiveAt: m.lastActiveAt,
    );
  }

  @override
  Future<void> remove(String memberId) async {
    await _ready(300);
    if (_db.team.any((m) => m.id == memberId && m.role == 'owner')) {
      throw const ApiException(status: 403, code: 'FORBIDDEN', message: "The owner can't be removed.");
    }
    _db.team.removeWhere((m) => m.id == memberId);
  }
}

class MockBillingRepository implements BillingRepository {
  @override
  Future<BillingSummary> summary() async {
    await _ready();
    return BillingSummary(
      spendMtdPaise: _db.brandDashboard.kpis.spendMtdPaise,
      outstandingPaise: 4720000,
      paidLifetimePaise: 186000000,
      lastPaymentAt: DateTime.now().subtract(const Duration(days: 12)),
    );
  }

  @override
  Future<List<Invoice>> invoices() async {
    await _ready();
    final brand = _db.myBrand.name;
    final now = DateTime.now();
    return [
      Invoice(
        id: 'binv_1',
        number: 'HC-B-2026-0142',
        brandName: brand,
        issuedAt: now.subtract(const Duration(days: 3)),
        amountPaise: 4000000,
        gstPaise: 720000,
        totalPaise: 4720000,
        status: 'pending',
      ),
      Invoice(
        id: 'binv_2',
        number: 'HC-B-2026-0118',
        brandName: brand,
        issuedAt: now.subtract(const Duration(days: 34)),
        amountPaise: 12000000,
        gstPaise: 2160000,
        totalPaise: 14160000,
        status: 'paid',
      ),
      Invoice(
        id: 'binv_3',
        number: 'HC-B-2026-0097',
        brandName: brand,
        issuedAt: now.subtract(const Duration(days: 65)),
        amountPaise: 8500000,
        gstPaise: 1530000,
        totalPaise: 10030000,
        status: 'paid',
      ),
    ];
  }
}

class MockBrandSettingsRepository implements BrandSettingsRepository {
  @override
  Future<BrandProfile> profile() async {
    await _ready();
    return _db.myBrand;
  }

  @override
  Future<BrandProfile> updateProfile(Map<String, dynamic> patch) async {
    await _ready(400);
    final p = Map<String, dynamic>.from(patch)..remove('logoKey');
    final updated = BrandProfile.fromJson({..._db.myBrand.toJson(), ...p});
    _db.brands[_db.brandId] = updated;
    return updated;
  }

  @override
  Future<Map<String, dynamic>> settings() async {
    await _ready(100);
    return Map.of(_db.brandSettings);
  }

  @override
  Future<Map<String, dynamic>> saveSettings(Map<String, dynamic> settings) async {
    await _ready(200);
    _db.brandSettings = {..._db.brandSettings, ...settings};
    return Map.of(_db.brandSettings);
  }
}
