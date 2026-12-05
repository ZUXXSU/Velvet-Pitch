library;

import '../models/models.dart';

abstract interface class AuthRepository {
  Future<OtpSent> sendOtp({required String channel, required String identifier, String purpose = 'login', String? roleHint});

  Future<AuthTokens> verifyOtp({required String otpId, required String code});

  Future<OtpSent> signupCreator(CreatorSignup body);

  Future<OtpSent> signupBrand(BrandSignup body);

  Future<LoginResult> login({required String email, required String password});

  Future<AuthTokens> verifyMfa({required String mfaToken, required String code});

  Future<LoginResult> google(String idToken);

  Future<void> forgotPassword(String email);

  Future<InviteAcceptResult> acceptInvite({required String token, String? name, String? phone});

  Future<LoginResult> setPassword({required String token, required String password});

  Future<void> logout();
}

abstract interface class MeRepository {
  Future<Me> me();

  Future<void> registerDevice({required String token, required String platform});
}

abstract interface class PrivacyRepository {
  Future<PrivacyNotice> notice({String locale = 'en'});
}

abstract interface class LookupsRepository {
  Future<Lookups> lookups();
}

abstract interface class NotificationsRepository {
  Future<List<AppNotification>> list();
  Future<void> markRead(String id);
  Future<void> markAllRead();
}

abstract interface class UploadsRepository {
  Future<PresignedUpload> presign({required String purpose, required String contentType, required int sizeBytes});

  Future<String> upload(PresignedUpload target, List<int> bytes, {void Function(double progress)? onProgress});
}

abstract interface class JobsRepository {
  Future<Job> get(String id);
}

abstract interface class CampaignsRepository {
  Future<Paged<Campaign>> search(CampaignQuery query, {int page = 1});

  Future<Campaign> get(String id);

  Future<ApplyResult> apply(String campaignId, {String? note});
}

abstract interface class ApplicationsRepository {
  Future<List<Application>> list({String? status});
  Future<Application> get(String id);
  Future<Application> withdraw(String id);
  Future<Application> submitContent(String id, {required String url, String? caption});
  Future<PostMetrics> metrics(String id);
}

abstract interface class CreatorProfileRepository {
  Future<CreatorProfile> get();
  Future<CreatorProfile> update(CreatorProfilePatch patch);

  Future<Map<String, dynamic>> settings();
  Future<Map<String, dynamic>> saveSettings(Map<String, dynamic> settings);
}

abstract interface class KycRepository {
  Future<KycOverview> overview();
  Future<KycOverview> submitPan({required String pan, required String nameOnPan});

  Future<String> startDigilocker();
  Future<KycOverview> uploadDocument({required String type, required String key});
  Future<KycOverview> saveBank({required String holderName, required String accountNumber, required String ifsc});
  Future<KycOverview> saveGst({String? gstin, bool skip = false});
  Future<KycOverview> submit();
}

abstract interface class SocialsRepository {
  Future<List<SocialAccount>> list();

  Future<String> connect(String platform);
  Future<void> disconnect(String platform);
}

abstract interface class PortfolioRepository {
  Future<List<PortfolioItem>> list();
  Future<PortfolioItem> add(PortfolioDraft draft);
  Future<PortfolioItem> update(String id, PortfolioDraft draft);
  Future<void> delete(String id);
  Future<List<PortfolioTemplate>> templates();

  Future<String> export({required String templateId, required List<String> itemIds});
}

abstract interface class CreatorDashboardRepository {
  Future<CreatorDashboard> dashboard();
}

abstract interface class PayoutsRepository {
  Future<Payouts> payouts();
}

abstract interface class CreditsRepository {
  Future<Credits> credits();
}

abstract interface class InvoicesRepository {
  Future<List<Invoice>> list();
  Future<Invoice> create(InvoiceDraft draft);

  Future<String> pdf(String id);
}

abstract interface class HashtagsRepository {
  Future<Hashtags> hashtags();
}

abstract interface class RateCardRepository {
  Future<String> generate({required String brandName, required List<String> deliverables, required int ratePaise});
}

abstract interface class BrandCampaignsRepository {
  Future<List<Campaign>> list({String? status});
  Future<Campaign> get(String id);
  Future<Campaign> create(CampaignDraft draft);
  Future<Campaign> update(String id, CampaignDraft draft);

  Future<Campaign> action(String id, String action);
  Future<DelegationRules> delegation(String id);
  Future<DelegationRules> saveDelegation(String id, DelegationRules rules);

  Future<void> requestVelvet(String brief);

  Future<Paged<TrackedPost>> posts(String id, {int page = 1, int pageSize = 20});
}

abstract interface class BrandApplicationsRepository {
  Future<List<Application>> list({String? campaignId, String? status});
  Future<Application> get(String id);

  Future<Application> decide(String id, String action, {String? reason});

  Future<void> bulk(List<String> ids, String action);
}

abstract interface class BrandReportsRepository {
  Future<BrandDashboard> dashboard({String range = '7d'});
  Future<Paged<CampaignReport>> campaignReports({String range = 'all', String? sort, int page = 1, int pageSize = 20});

  Future<String> export({
    required String scope,
    required String format,
    String? range,
    List<String> fields = const [],
    Map<String, dynamic>? filters,
  });
}

abstract interface class TeamRepository {
  Future<Team> team();
  Future<void> invite(List<({String email, String role})> invites);
  Future<void> resendInvite(String id);
  Future<void> revokeInvite(String id);
  Future<void> updateRole(String memberId, String role);
  Future<void> remove(String memberId);
}

abstract interface class BillingRepository {
  Future<BillingSummary> summary();
  Future<List<Invoice>> invoices();
}

abstract interface class BrandSettingsRepository {
  Future<BrandProfile> profile();
  Future<BrandProfile> updateProfile(Map<String, dynamic> patch);
  Future<Map<String, dynamic>> settings();
  Future<Map<String, dynamic>> saveSettings(Map<String, dynamic> settings);
}

abstract interface class SessionRepository {
  Future<AppSession> session();
  Future<AuthTokens> switchBrand(String brandId);
}

abstract interface class FeedRepository {
  Future<CursorList<FeedItem>> feed(FeedQuery query, {String? cursor, int limit = 20});
  Future<CursorList<FeedItem>> saved({String? cursor, int limit = 20});
  Future<bool> save(String campaignId);
  Future<bool> unsave(String campaignId);
  Future<SearchResults> search(String q, {String type = 'all', int limit = 10});
}

abstract interface class PagesRepository {
  Future<BrandPage> page(String slug);
  Future<CursorList<FeedItem>> campaigns(String slug, {String? cursor, int limit = 20});
  Future<FollowResult> follow(String slug);
  Future<FollowResult> unfollow(String slug);
  Future<Paged<PageSummary>> following({int page = 1, int pageSize = 20});
}

abstract interface class BrandPagesRepository {
  Future<List<BrandPage>> list();
  Future<BrandPage> get(String id);
  Future<BrandPage> create(PageDraft draft);
  Future<BrandPage> update(String id, Map<String, dynamic> patch);
  Future<BrandPage> linkAccount(String id, {required String brandId, required String role});
  Future<BrandPage> unlinkAccount(String id, String brandId);
}

abstract interface class TrustRepository {
  Future<CursorList<PageSummary>> branches(String slug, {String? cursor, int limit = 20});
  Future<CursorList<FeedItem>> branchCampaigns(String slug, {String? cursor, int limit = 20});
  Future<BranchRequest> requestBranch(String pageId, {required String masterPageId, String? message});
  Future<List<BranchRequest>> branchRequests();

  Future<ReportReceipt> report({required String targetType, required String targetId, required String reason, String? details});

  Future<ReviewState> reviewState(String applicationId, {required String side});
  Future<Review> submitReview(String applicationId, {required String side, required Map<String, int> scores, String? text});
  Future<Review> reply(String reviewId, String text);
  Future<CursorList<Review>> pageReviews(String slug, {String? cursor, int limit = 20});
  Future<CursorList<Review>> creatorReviews(String creatorId, {String? cursor, int limit = 20});

  Future<List<EnforcementAction>> myEnforcement();
  Future<EnforcementAction> appeal(String id, String text);

  Future<VerificationProgress> verification({required String side});
  Future<VerificationProgress> evaluate({required String side});
}

abstract interface class StoreRepository {
  Future<StoreCatalog> catalog({required String channel});
  Future<Wallet> wallet();
  Future<CursorList<LedgerLine>> ledger({String? cursor, int limit = 30});
  Future<CursorList<StoreOrder>> orders({String? cursor, int limit = 20});
  Future<StoreOrder> verifyApple({required String productId, String? signedTransaction, String? receiptData});
  Future<StoreOrder> verifyGoogle({required String productId, required String purchaseToken, required String kind});
  Future<CouponCheck> validateCoupon(String code, {required String itemType, required String itemId});

  Future<Entitlements> entitlements();
  Future<Paywall> paywall(String feature);
  Future<Subscription?> subscription();
  Future<Subscription> cancelSubscription({String? reason});
  Future<Subscription> resumeSubscription();

  Future<List<BoostProduct>> boostProducts();
  Future<Boost> createBoost(BoostDraft draft);
  Future<List<Boost>> boosts({String? status});
  Future<Boost> cancelBoost(String id);
  Future<BoostAnalytics> boostAnalytics(String id);
  Future<void> boostEvent(String id, String type);

  Future<ReferralInfo> referral();
  Future<void> redeemReferral(String code);
  Future<StreakStatus> checkIn();
  Future<List<Achievement>> achievements();
  Future<int> claimAchievement(String key);
  Future<List<LeaderboardEntry>> leaderboard({String? category, String period = '30d', int limit = 50});
  Future<List<Offer>> offers();
}
