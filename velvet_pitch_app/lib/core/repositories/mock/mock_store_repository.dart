import '../../models/models.dart';
import '../../network/api_exception.dart';
import '../../storage/token_store.dart';
import '../repositories.dart';
import 'mock_db.dart';

class MockStoreState {
  MockStoreState._();
  static final MockStoreState I = MockStoreState._();

  int paid = 120;
  int promo = 40;
  final List<LedgerLine> ledger = [];
  final List<StoreOrder> orders = [];
  final List<Boost> boosts = [];
  final Set<String> claimed = {};
  Subscription? subscription;
  int streak = 4;
  DateTime? lastCheckIn;
  bool referralRedeemed = false;
  int seq = 0;

  void reset() {
    paid = 120;
    promo = 40;
    ledger.clear();
    orders.clear();
    boosts.clear();
    claimed.clear();
    subscription = null;
    streak = 4;
    lastCheckIn = null;
    referralRedeemed = false;
  }

  void move(int delta, String label, {String bucket = 'paid', String kind = 'purchase'}) {
    if (bucket == 'promo') {
      promo += delta;
    } else {
      paid += delta;
    }
    ledger.insert(
      0,
      LedgerLine(
        id: 'lg_${seq++}',
        kind: kind,
        delta: delta,
        bucket: bucket,
        balanceAfter: paid + promo,
        label: label,
        createdAt: DateTime.now(),
      ),
    );
  }

  void spend(int gems, String label) {
    if (paid + promo < gems) {
      throw const ApiException(status: 402, code: 'INSUFFICIENT_GEMS', message: 'You need more gems for this.');
    }
    final fromPromo = gems <= promo ? gems : promo;
    if (fromPromo > 0) move(-fromPromo, label, bucket: 'promo', kind: 'spend');
    if (gems - fromPromo > 0) move(-(gems - fromPromo), label, kind: 'spend');
  }
}

final _m = MockStoreState.I;

Future<void> _ready([int ms = 200]) async {
  await MockDb.I.ready;
  await MockDb.latency(ms);
}

const _packs = [
  GemPack(
    id: 'pk_s',
    key: 'starter',
    name: 'Starter sparkle',
    gems: 100,
    pricePaise: 9900,
    appleProductId: 'vp.gems.100',
    googleProductId: 'vp_gems_100',
  ),
  GemPack(
    id: 'pk_m',
    key: 'glow',
    name: 'Glow pouch',
    gems: 550,
    bonusPct: 10,
    bonusGems: 55,
    pricePaise: 44900,
    listPricePaise: 49900,
    sale: PackSale(label: 'Festive sale'),
    appleProductId: 'vp.gems.550',
    googleProductId: 'vp_gems_550',
  ),
  GemPack(
    id: 'pk_l',
    key: 'velvet',
    name: 'Velvet vault',
    gems: 1200,
    bonusPct: 20,
    bonusGems: 240,
    pricePaise: 89900,
    appleProductId: 'vp.gems.1200',
    googleProductId: 'vp_gems_1200',
  ),
  GemPack(
    id: 'pk_b',
    key: 'launch_bundle',
    name: 'Launch bundle',
    gems: 300,
    pricePaise: 34900,
    audience: 'brand',
    boosts: [(kind: 'campaign_boost', days: 3)],
    appleProductId: 'vp.bundle.launch',
    googleProductId: 'vp_bundle_launch',
  ),
];

List<PlanPrice> _prices(String key, int monthly) => [
  for (final (period, months, off) in const [('monthly', 1, 0), ('quarterly', 3, 5), ('half_yearly', 6, 10), ('yearly', 12, 20)])
    PlanPrice(
      id: '${key}_$period',
      period: period,
      pricePaise: (monthly * months * (100 - off) / 100).round(),
      listPricePaise: monthly * months,
      discountPct: off,
      appleProductId: 'vp.$key.$period',
      googleProductId: 'vp_${key}_$period',
    ),
];

Map<String, Object?> _ents(int credits, int boosts, int pages, int branch, bool ai, bool csv, int analytics) => {
  'monthlyCredits': credits,
  'boostsIncludedPerMonth': boosts,
  'analyticsDepthDays': analytics,
  'pageCount': pages,
  'branchPages': branch,
  'aiBriefWriter': ai,
  'exportCsv': csv,
  'exportPdf': csv,
  'competitorInsights': ai,
  'prioritySupport': ai,
  'adFree': csv,
};

final _plans = [
  Plan(id: 'p_cf', key: 'creator_free', audience: 'creator', name: 'Free', rank: 0, entitlements: _ents(10, 0, 0, 0, false, false, 30)),
  Plan(
    id: 'p_cp',
    key: 'creator_plus',
    audience: 'creator',
    name: 'Plus',
    rank: 1,
    trialDays: 7,
    entitlements: _ents(30, 1, 0, 0, false, true, 90),
    prices: _prices('creator_plus', 19900),
  ),
  Plan(
    id: 'p_cpro',
    key: 'creator_pro',
    audience: 'creator',
    name: 'Pro',
    rank: 2,
    trialDays: 14,
    entitlements: _ents(-1, 3, 0, 0, true, true, 365),
    prices: _prices('creator_pro', 49900),
  ),
  Plan(id: 'p_bs', key: 'brand_starter', audience: 'brand', name: 'Starter', rank: 0, entitlements: _ents(0, 0, 1, 0, false, false, 30)),
  Plan(
    id: 'p_bg',
    key: 'brand_growth',
    audience: 'brand',
    name: 'Growth',
    rank: 1,
    trialDays: 7,
    entitlements: _ents(0, 2, 3, 1, true, true, 180),
    prices: _prices('brand_growth', 249900),
  ),
  Plan(
    id: 'p_bsc',
    key: 'brand_scale',
    audience: 'brand',
    name: 'Scale',
    rank: 2,
    trialDays: 14,
    entitlements: _ents(0, 6, 10, 5, true, true, 365),
    prices: _prices('brand_scale', 699900),
  ),
  Plan(
    id: 'p_be',
    key: 'brand_enterprise',
    audience: 'brand',
    name: 'Enterprise',
    rank: 3,
    entitlements: _ents(0, -1, -1, -1, true, true, -1),
  ),
];

const _boostProducts = [
  BoostProduct(
    kind: 'campaign_boost',
    name: 'Sponsored campaign',
    pricing: 'auction',
    gemsPerDay: 40,
    minBidGemsPerDay: 30,
    slotsPerSegment: 2,
  ),
  BoostProduct(kind: 'page_boost', name: 'Page boost', gemsPerDay: 25),
  BoostProduct(kind: 'creator_spotlight', name: 'Creator spotlight', gemsPerDay: 15),
  BoostProduct(kind: 'featured_badge', name: 'Featured badge', gemsPerDay: 10),
  BoostProduct(kind: 'urgent_tag', name: 'Urgent tag', gemsPerDay: 8, durations: [1, 3, 7]),
  BoostProduct(kind: 'push_blast', name: 'Push blast', gemsPerDay: 150, durations: []),
  BoostProduct(kind: 'carousel_slot', name: 'Homepage carousel', pricing: 'auction', gemsPerDay: 80, minBidGemsPerDay: 60),
];

class MockStoreRepository implements StoreRepository {
  MockStoreRepository(this._tokens);
  final TokenStore _tokens;

  Future<bool> _isBrand() async => ((await _tokens.accessToken) ?? '').contains('brand');

  @override
  Future<StoreCatalog> catalog({required String channel}) async {
    await _ready();
    final aud = await _isBrand() ? 'brand' : 'creator';
    return StoreCatalog(
      channel: channel,
      packs: _packs.where((p) => p.audience == 'all' || p.audience == aud).toList(),
      plans: _plans.where((p) => p.audience == aud).toList(),
      boosts: _boostProducts,
      offers: await offers(),
    );
  }

  @override
  Future<Wallet> wallet() async {
    await _ready(120);
    return Wallet(
      paid: _m.paid,
      promo: _m.promo,
      expiring: _m.promo > 0 ? [(amount: _m.promo, expiresAt: DateTime.now().add(const Duration(days: 21)))] : const [],
    );
  }

  @override
  Future<CursorList<LedgerLine>> ledger({String? cursor, int limit = 30}) async {
    await _ready();
    final seed = [
      LedgerLine(
        id: 'lg_seed_1',
        kind: 'referral',
        delta: 40,
        bucket: 'promo',
        balanceAfter: 160,
        label: 'Referral reward',
        createdAt: DateTime(2026, 11, 2),
      ),
      LedgerLine(
        id: 'lg_seed_2',
        kind: 'purchase',
        delta: 120,
        balanceAfter: 120,
        label: 'Starter sparkle',
        createdAt: DateTime(2026, 10, 18),
      ),
    ];
    return CursorList(data: [..._m.ledger, ...seed]);
  }

  @override
  Future<CursorList<StoreOrder>> orders({String? cursor, int limit = 20}) async {
    await _ready();
    return CursorList(data: List.of(_m.orders));
  }

  Future<StoreOrder> _fulfil(String productId, String channel) async {
    await _ready(300);
    for (final p in _packs) {
      if (p.appleProductId == productId || p.googleProductId == productId) {
        _m.move(p.gems, p.name);
        if (p.bonusGems > 0) _m.move(p.bonusGems, '${p.name} bonus', bucket: 'promo', kind: 'bonus');
        final o = StoreOrder(
          id: 'so_${_m.seq++}',
          itemType: p.isBundle ? 'bundle' : 'gem_pack',
          itemId: p.id,
          itemName: p.name,
          channel: channel,
          totalPaise: p.pricePaise,
          invoiceId: 'VP-STORE-${_m.seq}',
          createdAt: DateTime.now(),
        );
        _m.orders.insert(0, o);
        return o;
      }
    }
    for (final plan in _plans) {
      for (final price in plan.prices) {
        if (price.appleProductId == productId || price.googleProductId == productId) {
          _m.subscription = Subscription(
            id: 'sub_${_m.seq++}',
            planKey: plan.key,
            planName: plan.name,
            period: price.period,
            status: plan.trialDays > 0 ? 'trialing' : 'active',
            trialEndsAt: plan.trialDays > 0 ? DateTime.now().add(Duration(days: plan.trialDays)) : null,
            currentPeriodEnd: DateTime.now().add(Duration(days: 30 * price.months)),
            channel: channel,
          );
          final o = StoreOrder(
            id: 'so_${_m.seq++}',
            itemType: 'subscription',
            itemId: plan.key,
            itemName: '${plan.name} ${periodLabel(price.period)}',
            channel: channel,
            totalPaise: price.pricePaise,
            createdAt: DateTime.now(),
          );
          _m.orders.insert(0, o);
          return o;
        }
      }
    }
    throw const ApiException(status: 422, code: 'UNKNOWN_PRODUCT', message: 'This item is not available.');
  }

  @override
  Future<StoreOrder> verifyApple({required String productId, String? signedTransaction, String? receiptData}) =>
      _fulfil(productId, 'ios_iap');

  @override
  Future<StoreOrder> verifyGoogle({required String productId, required String purchaseToken, required String kind}) =>
      _fulfil(productId, 'android_play');

  @override
  Future<CouponCheck> validateCoupon(String code, {required String itemType, required String itemId}) async {
    await _ready();
    final c = code.trim().toUpperCase();
    if (c == 'VELVET20') {
      final price = _packs.where((p) => p.id == itemId).map((p) => p.pricePaise).firstOrNull ?? 0;
      return CouponCheck(valid: true, discountPaise: (price * 0.2).round());
    }
    if (c == 'GLOW50') return const CouponCheck(valid: true, discountPaise: 5000);
    return const CouponCheck(valid: false, reason: 'This code is not valid for this item.');
  }

  @override
  Future<Entitlements> entitlements() async {
    await _ready(120);
    final brand = await _isBrand();
    final key = _m.subscription?.planKey ?? (brand ? 'brand_starter' : 'creator_free');
    final plan = _plans.firstWhere((p) => p.key == key);
    return Entitlements(
      planKey: plan.key,
      planName: plan.name,
      planRank: plan.rank,
      subscription: _m.subscription,
      values: plan.entitlements,
      usage: {'pageCount': 1, 'boostsUsedThisMonth': _m.boosts.where((b) => b.source == 'plan').length},
    );
  }

  @override
  Future<Paywall> paywall(String feature) async {
    await _ready();
    final ents = await entitlements();
    final aud = await _isBrand() ? 'brand' : 'creator';
    final plans = _plans.where((p) => p.audience == aud).toList()..sort((a, b) => a.rank.compareTo(b.rank));
    if (ents.allows(feature) && feature != 'pageCount') return Paywall(feature: feature, locked: false);
    final req = plans.firstWhere((p) => p.rank > ents.planRank && !p.isFree, orElse: () => plans.last);
    return Paywall(
      feature: feature,
      label: _featureLabel(feature),
      currentPlan: ents.planKey,
      requiredPlanKey: req.key,
      requiredPlanName: req.name,
      cheapestPricePaise: req.priceFor('yearly')?.perMonthPaise ?? req.priceFor('monthly')?.pricePaise,
      period: 'monthly',
      plans: [for (final p in plans) (key: p.key, name: p.name, value: p.entitlements[feature])],
      cta: req.contactSales ? 'contact_sales' : 'upgrade',
    );
  }

  @override
  Future<Subscription?> subscription() async {
    await _ready(100);
    return _m.subscription;
  }

  @override
  Future<Subscription> cancelSubscription({String? reason}) async {
    await _ready();
    final s = _m.subscription;
    if (s == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'No subscription.');
    return _m.subscription = Subscription(
      id: s.id,
      planKey: s.planKey,
      planName: s.planName,
      period: s.period,
      status: s.status,
      currentPeriodEnd: s.currentPeriodEnd,
      trialEndsAt: s.trialEndsAt,
      cancelAtPeriodEnd: true,
      channel: s.channel,
    );
  }

  @override
  Future<Subscription> resumeSubscription() async {
    await _ready();
    final s = _m.subscription;
    if (s == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'No subscription.');
    return _m.subscription = Subscription(
      id: s.id,
      planKey: s.planKey,
      planName: s.planName,
      period: s.period,
      status: s.status,
      currentPeriodEnd: s.currentPeriodEnd,
      trialEndsAt: s.trialEndsAt,
      channel: s.channel,
    );
  }

  @override
  Future<List<BoostProduct>> boostProducts() async {
    await _ready();
    return _boostProducts;
  }

  @override
  Future<Boost> createBoost(BoostDraft d) async {
    await _ready(300);
    final p = _boostProducts.firstWhere((e) => e.kind == d.kind);
    final days = p.isOneOff ? 1 : (d.days ?? 3);
    final perDay = p.isAuction ? (d.bidGemsPerDay ?? p.minBidGemsPerDay ?? p.gemsPerDay) : p.gemsPerDay;
    if (p.isAuction && perDay < (p.minBidGemsPerDay ?? 0)) {
      throw ApiException(status: 422, code: 'BID_TOO_LOW', message: 'Bid at least ${p.minBidGemsPerDay} gems a day.');
    }
    final cost = perDay * days;
    if (d.source == 'gems') _m.spend(cost, boostKindLabel(d.kind));
    final competing = _m.boosts.where((b) => b.kind == d.kind && b.category == d.category && b.isRunning).length;
    final b = Boost(
      id: 'bo_${_m.seq++}',
      kind: d.kind,
      targetType: d.kind == 'creator_spotlight' ? 'creator' : (d.kind == 'page_boost' ? 'page' : 'campaign'),
      targetId: d.targetId,
      targetName: 'Target ${d.targetId}',
      status: p.isAuction && competing >= p.slotsPerSegment ? 'queued' : 'active',
      category: d.category,
      city: d.city,
      pricing: p.pricing,
      bidGemsPerDay: p.isAuction ? perDay : null,
      gemsPaid: d.source == 'gems' ? cost : 0,
      source: d.source,
      startsAt: DateTime.now(),
      endsAt: DateTime.now().add(Duration(days: days)),
    );
    _m.boosts.insert(0, b);
    return b;
  }

  @override
  Future<List<Boost>> boosts({String? status}) async {
    await _ready();
    final seed = Boost(
      id: 'bo_seed',
      kind: 'campaign_boost',
      targetName: 'Summer Glow reel',
      status: 'ended',
      category: 'beauty',
      gemsPaid: 120,
      impressions: 4210,
      clicks: 312,
      conversions: 41,
      startsAt: DateTime(2026, 11, 1),
      endsAt: DateTime(2026, 11, 4),
    );
    return [..._m.boosts, seed].where((b) => status == null || b.status == status).toList();
  }

  @override
  Future<Boost> cancelBoost(String id) async {
    await _ready();
    final i = _m.boosts.indexWhere((b) => b.id == id);
    if (i < 0) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Boost not found.');
    final b = _m.boosts[i];
    final refund = (b.gemsPaid / 2).floor();
    if (refund > 0) _m.move(refund, 'Boost refund', kind: 'refund');
    final next = Boost(
      id: b.id,
      kind: b.kind,
      targetType: b.targetType,
      targetId: b.targetId,
      targetName: b.targetName,
      status: 'canceled',
      category: b.category,
      city: b.city,
      pricing: b.pricing,
      bidGemsPerDay: b.bidGemsPerDay,
      gemsPaid: b.gemsPaid,
      gemsRefunded: refund,
      source: b.source,
      startsAt: b.startsAt,
      endsAt: DateTime.now(),
    );
    _m.boosts[i] = next;
    return next;
  }

  @override
  Future<BoostAnalytics> boostAnalytics(String id) async {
    await _ready();
    final b = (await boosts()).firstWhere(
      (e) => e.id == id,
      orElse: () => throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Boost not found.'),
    );
    final daily = [
      for (var i = 0; i < 7; i++)
        (date: DateTime.now().subtract(Duration(days: 6 - i)), impressions: 300 + i * 90, clicks: 20 + i * 7, conversions: 2 + i),
    ];
    final imp = daily.fold<int>(0, (a, d) => a + d.impressions);
    final clk = daily.fold<int>(0, (a, d) => a + d.clicks);
    final conv = daily.fold<int>(0, (a, d) => a + d.conversions);
    return BoostAnalytics(
      boost: b,
      impressions: imp,
      clicks: clk,
      conversions: conv,
      ctr: clk / imp,
      cvr: conv / clk,
      gemsSpent: b.gemsPaid - b.gemsRefunded,
      costPerClickGems: clk == 0 ? 0 : (b.gemsPaid - b.gemsRefunded) / clk,
      daily: daily,
    );
  }

  @override
  Future<void> boostEvent(String id, String type) => _ready(30);

  @override
  Future<ReferralInfo> referral() async {
    await _ready();
    return const ReferralInfo(code: 'GLOW7K2', link: 'https://velvetpitch.in/r/GLOW7K2', invited: 6, rewarded: 3, pendingRewards: 2);
  }

  @override
  Future<void> redeemReferral(String code) async {
    await _ready();
    if (code.trim().toUpperCase() == 'GLOW7K2') {
      throw const ApiException(status: 422, code: 'SELF_REFERRAL', message: 'You cannot use your own code.');
    }
    if (_m.referralRedeemed) throw const ApiException(status: 409, code: 'ALREADY_REDEEMED', message: 'You already used a referral code.');
    if (code.trim().length < 4) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'That code does not exist.');
    _m.referralRedeemed = true;
  }

  @override
  Future<StreakStatus> checkIn() async {
    await _ready();
    final now = DateTime.now();
    final already =
        _m.lastCheckIn != null && _m.lastCheckIn!.year == now.year && _m.lastCheckIn!.month == now.month && _m.lastCheckIn!.day == now.day;
    var reward = 0;
    if (!already) {
      _m.streak++;
      _m.lastCheckIn = now;
      reward = const {3: 10, 7: 30, 14: 60, 30: 150}[_m.streak] ?? 2;
      _m.move(reward, 'Day ${_m.streak} streak', bucket: 'promo', kind: 'streak');
    }
    final next = [3, 7, 14, 30].firstWhere((m) => m > _m.streak, orElse: () => 30);
    return StreakStatus(current: _m.streak, longest: _m.streak < 9 ? 9 : _m.streak, todayReward: reward, nextMilestone: next);
  }

  @override
  Future<List<Achievement>> achievements() async {
    await _ready();
    final brand = await _isBrand();
    final list = brand
        ? const [
            Achievement(
              key: 'complete_profile',
              title: 'Polish your profile',
              description: 'Add logo, bio and website',
              progress: 1,
              target: 1,
              rewardGems: 20,
            ),
            Achievement(
              key: 'create_page',
              title: 'Open a page',
              description: 'Create your first brand page',
              progress: 1,
              target: 1,
              rewardGems: 20,
            ),
            Achievement(
              key: 'first_campaign',
              title: 'First campaign',
              description: 'Publish a campaign',
              progress: 1,
              target: 1,
              rewardGems: 30,
            ),
            Achievement(key: 'first_hire', title: 'First hire', description: 'Shortlist a creator', progress: 0, target: 1, rewardGems: 30),
            Achievement(key: 'first_review', title: 'First review', description: 'Rate a creator', progress: 0, target: 1, rewardGems: 15),
          ]
        : const [
            Achievement(
              key: 'complete_profile',
              title: 'Glow up your profile',
              description: 'Fill in bio, niche and rates',
              progress: 1,
              target: 1,
              rewardGems: 20,
            ),
            Achievement(
              key: 'connect_instagram',
              title: 'Connect Instagram',
              description: 'Link your account',
              progress: 1,
              target: 1,
              rewardGems: 15,
            ),
            Achievement(
              key: 'first_application',
              title: 'First pitch',
              description: 'Apply to an opportunity',
              progress: 1,
              target: 1,
              rewardGems: 10,
            ),
            Achievement(
              key: 'five_completed',
              title: 'High five',
              description: 'Complete five collabs',
              progress: 2,
              target: 5,
              rewardGems: 75,
            ),
            Achievement(key: 'kyc_verified', title: 'Verified payouts', description: 'Finish KYC', progress: 0, target: 1, rewardGems: 25),
          ];
    return [for (final a in list) _m.claimed.contains(a.key) ? a.claimed() : a];
  }

  @override
  Future<int> claimAchievement(String key) async {
    await _ready();
    final a = (await achievements()).firstWhere((e) => e.key == key);
    if (!a.claimable) throw const ApiException(status: 409, code: 'NOT_CLAIMABLE', message: 'Not ready to claim yet.');
    _m.claimed.add(key);
    _m.move(a.rewardGems, a.title, bucket: 'promo', kind: 'achievement');
    return a.rewardGems;
  }

  @override
  Future<List<LeaderboardEntry>> leaderboard({String? category, String period = '30d', int limit = 50}) async {
    await _ready();
    final creators = MockDb.I.creators.values.toList();
    return [
      for (var i = 0; i < creators.length && i < limit; i++)
        LeaderboardEntry(
          rank: i + 1,
          creatorId: creators[i].id,
          name: creators[i].name,
          handle: creators[i].handle,
          avatarUrl: creators[i].avatarUrl,
          badgeTier: i < 2 ? 'pro' : (i < 5 ? 'rising' : null),
          score: 180.0 - i * 13,
          completed: 16 - i,
          avgRating: 4.9 - i * 0.05,
        ),
    ];
  }

  @override
  Future<List<Offer>> offers() async {
    await _ready(80);
    return [
      Offer(
        id: 'of_1',
        kind: 'limited_time',
        title: 'Festive glow: 10% bonus gems',
        body: 'Bonus gems on the Glow pouch until Sunday.',
        packId: 'pk_m',
        endsAt: DateTime.now().add(const Duration(days: 3)),
      ),
    ];
  }
}

String _featureLabel(String f) => switch (f) {
  'pageCount' => 'More brand pages',
  'branchPages' => 'Branch pages',
  'aiBriefWriter' => 'AI brief writer',
  'exportCsv' => 'CSV export',
  'exportPdf' => 'PDF export',
  'competitorInsights' => 'Competitor insights',
  'analyticsDepthDays' => 'Longer analytics history',
  _ => f,
};
