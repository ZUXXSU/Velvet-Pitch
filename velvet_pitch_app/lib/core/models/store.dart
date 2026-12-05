import 'json.dart';

DateTime? _d(Json j, String k) => jDate(j, k);

class PackSale {
  final String label;
  final DateTime? endsAt;
  const PackSale({required this.label, this.endsAt});
  bool get live => endsAt == null || DateTime.now().isBefore(endsAt!);
}

class GemPack {
  final String id;
  final String key;
  final String name;
  final int gems;
  final int bonusPct;
  final int bonusGems;
  final int pricePaise;
  final int listPricePaise;
  final PackSale? sale;
  final String audience;
  final List<({String kind, int days})> boosts;
  final String? appleProductId;
  final String? googleProductId;

  const GemPack({
    required this.id,
    this.key = '',
    required this.name,
    required this.gems,
    this.bonusPct = 0,
    this.bonusGems = 0,
    required this.pricePaise,
    int? listPricePaise,
    this.sale,
    this.audience = 'all',
    this.boosts = const [],
    this.appleProductId,
    this.googleProductId,
  }) : listPricePaise = listPricePaise ?? pricePaise;

  bool get isBundle => boosts.isNotEmpty;
  bool get onSale => sale != null && sale!.live && listPricePaise > pricePaise;
  int get totalGems => gems + bonusGems;

  factory GemPack.fromJson(Json j) {
    final sale = jObj(j, 'sale');
    final extras = jObj(j, 'extras') ?? const {};
    return GemPack(
      id: jStr(j, 'id'),
      key: jStr(j, 'key'),
      name: jStr(j, 'name'),
      gems: jInt(j, 'gems'),
      bonusPct: jInt(j, 'bonusPct'),
      bonusGems: jInt(j, 'bonusGems'),
      pricePaise: jInt(j, 'pricePaise'),
      listPricePaise: jIntN(j, 'listPricePaise'),
      sale: sale == null ? null : PackSale(label: jStr(sale, 'label'), endsAt: _d(sale, 'endsAt')),
      audience: jStr(j, 'audience', 'all'),
      boosts: jList(extras, 'boosts', (b) => (kind: jStr(b, 'kind'), days: jInt(b, 'days'))),
      appleProductId: jStrN(j, 'appleProductId'),
      googleProductId: jStrN(j, 'googleProductId'),
    );
  }
}

class PlanPrice {
  final String id;
  final String period;
  final int pricePaise;
  final int listPricePaise;
  final int discountPct;
  final String? appleProductId;
  final String? googleProductId;
  const PlanPrice({
    required this.id,
    required this.period,
    required this.pricePaise,
    int? listPricePaise,
    this.discountPct = 0,
    this.appleProductId,
    this.googleProductId,
  }) : listPricePaise = listPricePaise ?? pricePaise;

  int get months => periodMonths(period);
  int get perMonthPaise => months == 0 ? pricePaise : (pricePaise / months).round();

  factory PlanPrice.fromJson(Json j) => PlanPrice(
    id: jStr(j, 'id'),
    period: jStr(j, 'period', 'monthly'),
    pricePaise: jInt(j, 'pricePaise'),
    listPricePaise: jIntN(j, 'listPricePaise'),
    discountPct: jInt(j, 'discountPct'),
    appleProductId: jStrN(j, 'appleProductId'),
    googleProductId: jStrN(j, 'googleProductId'),
  );
}

int periodMonths(String p) => switch (p) {
  'quarterly' => 3,
  'half_yearly' => 6,
  'yearly' => 12,
  _ => 1,
};

String periodLabel(String p) => switch (p) {
  'quarterly' => 'Quarterly',
  'half_yearly' => '6 months',
  'yearly' => 'Yearly',
  _ => 'Monthly',
};

const kPeriods = ['monthly', 'quarterly', 'half_yearly', 'yearly'];

class Plan {
  final String id;
  final String key;
  final String audience;
  final String name;
  final int rank;
  final int trialDays;
  final Map<String, Object?> entitlements;
  final List<PlanPrice> prices;
  const Plan({
    required this.id,
    required this.key,
    this.audience = 'creator',
    required this.name,
    this.rank = 0,
    this.trialDays = 0,
    this.entitlements = const {},
    this.prices = const [],
  });

  bool get isFree => prices.isEmpty || prices.every((p) => p.pricePaise == 0);
  bool get contactSales => key == 'brand_enterprise';
  PlanPrice? priceFor(String period) {
    for (final p in prices) {
      if (p.period == period) return p;
    }
    return null;
  }

  factory Plan.fromJson(Json j) => Plan(
    id: jStr(j, 'id'),
    key: jStr(j, 'key'),
    audience: jStr(j, 'audience', 'creator'),
    name: jStr(j, 'name'),
    rank: jInt(j, 'rank'),
    trialDays: jInt(j, 'trialDays'),
    entitlements: Map<String, Object?>.from(jObj(j, 'entitlements') ?? const {}),
    prices: jList(j, 'prices', PlanPrice.fromJson),
  );
}

class BoostProduct {
  final String kind;
  final String name;
  final List<int> durations;
  final String pricing;
  final int gemsPerDay;
  final int? minBidGemsPerDay;
  final int slotsPerSegment;
  final bool active;
  const BoostProduct({
    required this.kind,
    required this.name,
    this.durations = const [1, 3, 7, 14, 30],
    this.pricing = 'fixed',
    this.gemsPerDay = 0,
    this.minBidGemsPerDay,
    this.slotsPerSegment = 1,
    this.active = true,
  });

  bool get isAuction => pricing == 'auction';
  bool get isOneOff => kind == 'push_blast';

  factory BoostProduct.fromJson(Json j) => BoostProduct(
    kind: jStr(j, 'kind'),
    name: jStr(j, 'name'),
    durations: (j['durations'] is List) ? (j['durations'] as List).map((e) => (e as num).toInt()).toList() : const [],
    pricing: jStr(j, 'pricing', 'fixed'),
    gemsPerDay: jInt(j, 'gemsPerDay'),
    minBidGemsPerDay: jIntN(j, 'minBidGemsPerDay'),
    slotsPerSegment: jInt(j, 'slotsPerSegment', 1),
    active: jBool(j, 'active', true),
  );
}

String boostKindLabel(String k) => switch (k) {
  'campaign_boost' => 'Sponsored campaign',
  'page_boost' => 'Page boost',
  'creator_spotlight' => 'Creator spotlight',
  'featured_badge' => 'Featured badge',
  'urgent_tag' => 'Urgent tag',
  'push_blast' => 'Push blast',
  'carousel_slot' => 'Homepage carousel',
  _ => k,
};

class Offer {
  final String id;
  final String kind;
  final String title;
  final String body;
  final String? couponCode;
  final String? packId;
  final String? planKey;
  final DateTime? endsAt;
  const Offer({
    required this.id,
    this.kind = 'limited_time',
    required this.title,
    this.body = '',
    this.couponCode,
    this.packId,
    this.planKey,
    this.endsAt,
  });

  factory Offer.fromJson(Json j) => Offer(
    id: jStr(j, 'id'),
    kind: jStr(j, 'kind', 'limited_time'),
    title: jStr(j, 'title'),
    body: jStr(j, 'body'),
    couponCode: jStrN(j, 'couponCode'),
    packId: jStrN(j, 'packId'),
    planKey: jStrN(j, 'planKey'),
    endsAt: _d(j, 'endsAt'),
  );
}

class StoreCatalog {
  final String channel;
  final List<GemPack> packs;
  final List<Plan> plans;
  final List<BoostProduct> boosts;
  final List<Offer> offers;
  const StoreCatalog({this.channel = 'web', this.packs = const [], this.plans = const [], this.boosts = const [], this.offers = const []});

  factory StoreCatalog.fromJson(Json j) => StoreCatalog(
    channel: jStr(j, 'channel', 'web'),
    packs: jList(j, 'packs', GemPack.fromJson),
    plans: jList(j, 'plans', Plan.fromJson),
    boosts: jList(j, 'boosts', BoostProduct.fromJson),
    offers: jList(j, 'offers', Offer.fromJson),
  );
}

class Wallet {
  final int paid;
  final int promo;
  final List<({int amount, DateTime? expiresAt})> expiring;
  const Wallet({this.paid = 0, this.promo = 0, this.expiring = const []});
  int get total => paid + promo;

  factory Wallet.fromJson(Json j) {
    final g = jObj(j, 'gems') ?? const {};
    return Wallet(
      paid: jInt(g, 'paid'),
      promo: jInt(g, 'promo'),
      expiring: jList(j, 'expiring', (e) => (amount: jInt(e, 'amount'), expiresAt: _d(e, 'expiresAt'))),
    );
  }
}

class LedgerLine {
  final String id;
  final String kind;
  final int delta;
  final String bucket;
  final int balanceAfter;
  final String label;
  final DateTime? createdAt;
  const LedgerLine({
    required this.id,
    this.kind = '',
    required this.delta,
    this.bucket = 'paid',
    this.balanceAfter = 0,
    this.label = '',
    this.createdAt,
  });

  factory LedgerLine.fromJson(Json j) => LedgerLine(
    id: jStr(j, 'id'),
    kind: jStr(j, 'kind'),
    delta: jInt(j, 'delta'),
    bucket: jStr(j, 'bucket', 'paid'),
    balanceAfter: jInt(j, 'balanceAfter'),
    label: jStr(j, 'label'),
    createdAt: _d(j, 'createdAt'),
  );
}

class StoreOrder {
  final String id;
  final String itemType;
  final String itemId;
  final String itemName;
  final String channel;
  final String status;
  final int totalPaise;
  final String? invoiceId;
  final DateTime? createdAt;
  const StoreOrder({
    required this.id,
    this.itemType = 'gem_pack',
    this.itemId = '',
    this.itemName = '',
    this.channel = 'web',
    this.status = 'paid',
    this.totalPaise = 0,
    this.invoiceId,
    this.createdAt,
  });

  bool get isPaid => status == 'paid';

  factory StoreOrder.fromJson(Json j) => StoreOrder(
    id: jStr(j, 'id'),
    itemType: jStr(j, 'itemType', 'gem_pack'),
    itemId: jStr(j, 'itemId'),
    itemName: jStr(j, 'itemName'),
    channel: jStr(j, 'channel', 'web'),
    status: jStr(j, 'status', 'paid'),
    totalPaise: jInt(j, 'totalPaise'),
    invoiceId: jStrN(j, 'invoiceId'),
    createdAt: _d(j, 'createdAt'),
  );
}

class Subscription {
  final String id;
  final String planKey;
  final String planName;
  final String period;
  final String status;
  final DateTime? currentPeriodEnd;
  final DateTime? trialEndsAt;
  final bool cancelAtPeriodEnd;
  final String channel;
  const Subscription({
    required this.id,
    required this.planKey,
    this.planName = '',
    this.period = 'monthly',
    this.status = 'active',
    this.currentPeriodEnd,
    this.trialEndsAt,
    this.cancelAtPeriodEnd = false,
    this.channel = 'web',
  });

  factory Subscription.fromJson(Json j) {
    final p = jObj(j, 'plan') ?? const {};
    return Subscription(
      id: jStr(j, 'id'),
      planKey: jStr(p, 'key'),
      planName: jStr(p, 'name'),
      period: jStr(j, 'period', 'monthly'),
      status: jStr(j, 'status', 'active'),
      currentPeriodEnd: _d(j, 'currentPeriodEnd'),
      trialEndsAt: _d(j, 'trialEndsAt'),
      cancelAtPeriodEnd: jBool(j, 'cancelAtPeriodEnd'),
      channel: jStr(j, 'channel', 'web'),
    );
  }
}

class Entitlements {
  final String planKey;
  final String planName;
  final int planRank;
  final Subscription? subscription;
  final Map<String, Object?> values;
  final Map<String, int> usage;
  const Entitlements({
    this.planKey = 'creator_free',
    this.planName = 'Free',
    this.planRank = 0,
    this.subscription,
    this.values = const {},
    this.usage = const {},
  });

  bool allows(String key) {
    final v = values[key];
    if (v is bool) return v;
    if (v is num) return v == -1 || v > 0;
    return false;
  }

  int? limit(String key) {
    final v = values[key];
    return v is num ? v.toInt() : null;
  }

  factory Entitlements.fromJson(Json j) {
    final plan = jObj(j, 'plan') ?? const {};
    final usage = jObj(j, 'usage') ?? const {};
    return Entitlements(
      planKey: jStr(plan, 'key', 'creator_free'),
      planName: jStr(plan, 'name', 'Free'),
      planRank: jInt(plan, 'rank'),
      subscription: jObj(j, 'subscription') == null ? null : Subscription.fromJson(jObj(j, 'subscription')!),
      values: Map<String, Object?>.from(jObj(j, 'entitlements') ?? const {}),
      usage: {for (final e in usage.entries) e.key: jInt(usage, e.key)},
    );
  }
}

class Paywall {
  final String feature;
  final String label;
  final bool locked;
  final String currentPlan;
  final String? requiredPlanKey;
  final String? requiredPlanName;
  final int? cheapestPricePaise;
  final String? period;
  final List<({String key, String name, Object? value})> plans;
  final String cta;
  const Paywall({
    required this.feature,
    this.label = '',
    this.locked = true,
    this.currentPlan = '',
    this.requiredPlanKey,
    this.requiredPlanName,
    this.cheapestPricePaise,
    this.period,
    this.plans = const [],
    this.cta = 'upgrade',
  });

  factory Paywall.fromJson(Json j) {
    final r = jObj(j, 'requiredPlan') ?? const {};
    return Paywall(
      feature: jStr(j, 'feature'),
      label: jStr(j, 'label'),
      locked: jBool(j, 'locked', true),
      currentPlan: jStr(j, 'currentPlan'),
      requiredPlanKey: jStrN(r, 'key'),
      requiredPlanName: jStrN(r, 'name'),
      cheapestPricePaise: jIntN(r, 'cheapestPricePaise'),
      period: jStrN(r, 'period'),
      plans: jList(j, 'plans', (p) => (key: jStr(p, 'key'), name: jStr(p, 'name'), value: p['value'])),
      cta: jStr(j, 'cta', 'upgrade'),
    );
  }
}

class Boost {
  final String id;
  final String kind;
  final String targetType;
  final String targetId;
  final String targetName;
  final String status;
  final String? category;
  final String? city;
  final String pricing;
  final int? bidGemsPerDay;
  final int gemsPaid;
  final int gemsRefunded;
  final String source;
  final DateTime? startsAt;
  final DateTime? endsAt;
  final int impressions;
  final int clicks;
  final int conversions;
  const Boost({
    required this.id,
    required this.kind,
    this.targetType = 'campaign',
    this.targetId = '',
    this.targetName = '',
    this.status = 'active',
    this.category,
    this.city,
    this.pricing = 'fixed',
    this.bidGemsPerDay,
    this.gemsPaid = 0,
    this.gemsRefunded = 0,
    this.source = 'gems',
    this.startsAt,
    this.endsAt,
    this.impressions = 0,
    this.clicks = 0,
    this.conversions = 0,
  });

  bool get isRunning => status == 'active' || status == 'queued' || status == 'scheduled';

  factory Boost.fromJson(Json j) {
    final t = jObj(j, 'target') ?? const {};
    final seg = jObj(j, 'segment') ?? const {};
    return Boost(
      id: jStr(j, 'id'),
      kind: jStr(j, 'kind'),
      targetType: jStr(t, 'type', 'campaign'),
      targetId: jStr(t, 'id'),
      targetName: jStr(t, 'name'),
      status: jStr(j, 'status', 'active'),
      category: jStrN(seg, 'category'),
      city: jStrN(seg, 'city'),
      pricing: jStr(j, 'pricing', 'fixed'),
      bidGemsPerDay: jIntN(j, 'bidGemsPerDay'),
      gemsPaid: jInt(j, 'gemsPaid'),
      gemsRefunded: jInt(j, 'gemsRefunded'),
      source: jStr(j, 'source', 'gems'),
      startsAt: _d(j, 'startsAt'),
      endsAt: _d(j, 'endsAt'),
      impressions: jInt(j, 'impressions'),
      clicks: jInt(j, 'clicks'),
      conversions: jInt(j, 'conversions'),
    );
  }
}

class BoostDraft {
  final String kind;
  final String targetId;
  final int? days;
  final String? category;
  final String? city;
  final String pricing;
  final int? bidGemsPerDay;
  final String source;
  const BoostDraft({
    required this.kind,
    required this.targetId,
    this.days,
    this.category,
    this.city,
    this.pricing = 'fixed',
    this.bidGemsPerDay,
    this.source = 'gems',
  });

  Json toJson() => compact({
    'kind': kind,
    'targetId': targetId,
    'days': days,
    'category': category,
    'city': city,
    'pricing': pricing,
    'bidGemsPerDay': bidGemsPerDay,
    'source': source,
  });
}

class BoostAnalytics {
  final Boost boost;
  final int impressions;
  final int clicks;
  final int conversions;
  final double ctr;
  final double cvr;
  final int gemsSpent;
  final double costPerClickGems;
  final List<({DateTime? date, int impressions, int clicks, int conversions})> daily;
  const BoostAnalytics({
    required this.boost,
    this.impressions = 0,
    this.clicks = 0,
    this.conversions = 0,
    this.ctr = 0,
    this.cvr = 0,
    this.gemsSpent = 0,
    this.costPerClickGems = 0,
    this.daily = const [],
  });

  factory BoostAnalytics.fromJson(Json j) {
    final t = jObj(j, 'totals') ?? const {};
    return BoostAnalytics(
      boost: Boost.fromJson(jObj(j, 'boost') ?? const {}),
      impressions: jInt(t, 'impressions'),
      clicks: jInt(t, 'clicks'),
      conversions: jInt(t, 'conversions'),
      ctr: jDouble(t, 'ctr'),
      cvr: jDouble(t, 'cvr'),
      gemsSpent: jInt(t, 'gemsSpent'),
      costPerClickGems: jDouble(t, 'costPerClickGems'),
      daily: jList(
        j,
        'daily',
        (d) => (date: _d(d, 'date'), impressions: jInt(d, 'impressions'), clicks: jInt(d, 'clicks'), conversions: jInt(d, 'conversions')),
      ),
    );
  }
}

class ReferralInfo {
  final String code;
  final String link;
  final int invited;
  final int rewarded;
  final int pendingRewards;
  const ReferralInfo({required this.code, this.link = '', this.invited = 0, this.rewarded = 0, this.pendingRewards = 0});

  factory ReferralInfo.fromJson(Json j) => ReferralInfo(
    code: jStr(j, 'code'),
    link: jStr(j, 'link'),
    invited: jInt(j, 'invited'),
    rewarded: jInt(j, 'rewarded'),
    pendingRewards: jInt(j, 'pendingRewards'),
  );
}

class CouponCheck {
  final bool valid;
  final int discountPaise;
  final String? reason;
  const CouponCheck({required this.valid, this.discountPaise = 0, this.reason});

  factory CouponCheck.fromJson(Json j) =>
      CouponCheck(valid: jBool(j, 'valid'), discountPaise: jInt(j, 'discountPaise'), reason: jStrN(j, 'reason'));
}

class StreakStatus {
  final int current;
  final int longest;
  final int todayReward;
  final int? nextMilestone;
  const StreakStatus({this.current = 0, this.longest = 0, this.todayReward = 0, this.nextMilestone});

  factory StreakStatus.fromJson(Json j) {
    final n = j['nextMilestone'];
    return StreakStatus(
      current: jInt(j, 'current'),
      longest: jInt(j, 'longest'),
      todayReward: jInt(j, 'todayReward'),
      nextMilestone: n is num ? n.toInt() : (n is Map ? jIntN(Map<String, dynamic>.from(n), 'days') : null),
    );
  }
}

class Achievement {
  final String key;
  final String title;
  final String description;
  final int progress;
  final int target;
  final int rewardGems;
  final DateTime? completedAt;
  final DateTime? claimedAt;
  const Achievement({
    required this.key,
    required this.title,
    this.description = '',
    this.progress = 0,
    this.target = 1,
    this.rewardGems = 0,
    this.completedAt,
    this.claimedAt,
  });

  bool get completed => completedAt != null || progress >= target;
  bool get claimable => completed && claimedAt == null;
  double get ratio => target == 0 ? 1 : (progress / target).clamp(0, 1).toDouble();

  factory Achievement.fromJson(Json j) => Achievement(
    key: jStr(j, 'key'),
    title: jStr(j, 'title'),
    description: jStr(j, 'description'),
    progress: jInt(j, 'progress'),
    target: jInt(j, 'target', 1),
    rewardGems: jInt(j, 'rewardGems'),
    completedAt: _d(j, 'completedAt'),
    claimedAt: _d(j, 'claimedAt'),
  );

  Achievement claimed() => Achievement(
    key: key,
    title: title,
    description: description,
    progress: progress,
    target: target,
    rewardGems: rewardGems,
    completedAt: completedAt ?? DateTime.now(),
    claimedAt: DateTime.now(),
  );
}

class LeaderboardEntry {
  final int rank;
  final String creatorId;
  final String name;
  final String handle;
  final String? avatarUrl;
  final String? badgeTier;
  final double score;
  final int completed;
  final double avgRating;
  const LeaderboardEntry({
    required this.rank,
    required this.creatorId,
    required this.name,
    this.handle = '',
    this.avatarUrl,
    this.badgeTier,
    this.score = 0,
    this.completed = 0,
    this.avgRating = 0,
  });

  factory LeaderboardEntry.fromJson(Json j) {
    final c = jObj(j, 'creator') ?? const {};
    return LeaderboardEntry(
      rank: jInt(j, 'rank'),
      creatorId: jStr(c, 'id'),
      name: jStr(c, 'name'),
      handle: jStr(c, 'handle'),
      avatarUrl: jStrN(c, 'avatarUrl'),
      badgeTier: jStrN(c, 'badgeTier') ?? jStrN(c, 'tier'),
      score: jDouble(j, 'score'),
      completed: jInt(j, 'completed'),
      avgRating: jDouble(j, 'avgRating'),
    );
  }
}

class IapReceipt {
  final String productId;
  final String platform;
  final String? signedTransaction;
  final String? receiptData;
  final String? purchaseToken;
  final String kind;
  const IapReceipt({
    required this.productId,
    required this.platform,
    this.signedTransaction,
    this.receiptData,
    this.purchaseToken,
    this.kind = 'product',
  });
}
