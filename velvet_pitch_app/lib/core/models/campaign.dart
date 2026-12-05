import 'json.dart';
import 'pages.dart';

class BrandSummary {
  final String id;
  final String name;
  final String? logoUrl;
  final String? coverUrl;
  final String category;
  final String city;
  final bool verified;
  final double? rating;

  const BrandSummary({
    required this.id,
    required this.name,
    this.logoUrl,
    this.coverUrl,
    this.category = '',
    this.city = '',
    this.verified = false,
    this.rating,
  });

  factory BrandSummary.fromJson(Json j) => BrandSummary(
    id: jStr(j, 'id'),
    name: jStr(j, 'name'),
    logoUrl: jStrN(j, 'logoUrl'),
    coverUrl: jStrN(j, 'coverUrl'),
    category: jStr(j, 'category'),
    city: jStr(j, 'city'),
    verified: jBool(j, 'verified'),
    rating: jDoubleN(j, 'rating'),
  );

  Json toJson() => compact({
    'id': id,
    'name': name,
    'logoUrl': logoUrl,
    'coverUrl': coverUrl,
    'category': category,
    'city': city,
    'verified': verified,
    'rating': rating,
  });
}

class CampaignCriteria {
  final String? category;
  final List<String> tiers;
  final List<String> languages;
  final List<String> locations;
  final double? minEngagement;
  final int? minFollowers;

  const CampaignCriteria({
    this.category,
    this.tiers = const [],
    this.languages = const [],
    this.locations = const [],
    this.minEngagement,
    this.minFollowers,
  });

  factory CampaignCriteria.fromJson(Json j) => CampaignCriteria(
    category: jStrN(j, 'category'),
    tiers: jStrList(j, 'tiers'),
    languages: jStrList(j, 'languages'),
    locations: jStrList(j, 'locations'),
    minEngagement: jDoubleN(j, 'minEngagement'),
    minFollowers: jIntN(j, 'minFollowers'),
  );

  Json toJson() => compact({
    'category': category,
    'tiers': tiers,
    'languages': languages,
    'locations': locations,
    'minEngagement': minEngagement,
    'minFollowers': minFollowers,
  });
}

class Campaign {
  final String id;
  final BrandSummary brand;
  final String title;
  final String? coverUrl;
  final String type;
  final String contentType;
  final int? budgetPaise;
  final int? productValuePaise;
  final List<String> deliverables;
  final int slots;
  final int slotsFilled;
  final int applicantsCount;
  final DateTime? deadline;
  final String guidelines;
  final CampaignCriteria criteria;
  final String status;
  final int creditCost;
  final DateTime? createdAt;
  final DateTime? publishedAt;
  final bool? hasApplied;
  final String? pageId;
  final PageSummary? page;

  const Campaign({
    required this.id,
    required this.brand,
    required this.title,
    this.coverUrl,
    this.type = 'paid',
    this.contentType = 'reel',
    this.budgetPaise,
    this.productValuePaise,
    this.deliverables = const [],
    this.slots = 0,
    this.slotsFilled = 0,
    this.applicantsCount = 0,
    this.deadline,
    this.guidelines = '',
    this.criteria = const CampaignCriteria(),
    this.status = 'live',
    this.creditCost = 0,
    this.createdAt,
    this.publishedAt,
    this.hasApplied,
    this.pageId,
    this.page,
  });

  bool get isPaid => type == 'paid';

  int get valuePaise => (isPaid ? budgetPaise : productValuePaise) ?? 0;

  String get category => criteria.category ?? brand.category;

  double get fillRatio => slots == 0 ? 0 : (slotsFilled / slots).clamp(0, 1).toDouble();

  factory Campaign.fromJson(Json j) => Campaign(
    id: jStr(j, 'id'),
    brand: BrandSummary.fromJson(jObj(j, 'brand') ?? const {}),
    title: jStr(j, 'title'),
    coverUrl: jStrN(j, 'coverUrl'),
    type: jStr(j, 'type', 'paid'),
    contentType: jStr(j, 'contentType', 'reel'),
    budgetPaise: jIntN(j, 'budgetPaise'),
    productValuePaise: jIntN(j, 'productValuePaise'),
    deliverables: jStrList(j, 'deliverables'),
    slots: jInt(j, 'slots'),
    slotsFilled: jInt(j, 'slotsFilled'),
    applicantsCount: jInt(j, 'applicantsCount'),
    deadline: jDate(j, 'deadline'),
    guidelines: jStr(j, 'guidelines'),
    criteria: CampaignCriteria.fromJson(jObj(j, 'criteria') ?? const {}),
    status: jStr(j, 'status', 'live'),
    creditCost: jInt(j, 'creditCost'),
    createdAt: jDate(j, 'createdAt'),
    publishedAt: jDate(j, 'publishedAt'),
    hasApplied: j['hasApplied'] == null ? null : jBool(j, 'hasApplied'),
    pageId: jStrN(j, 'pageId') ?? jStrN(jObj(j, 'page') ?? const {}, 'id'),
    page: jObj(j, 'page') == null ? null : PageSummary.fromJson(jObj(j, 'page')!),
  );

  Json toJson() => compact({
    'id': id,
    'brand': brand.toJson(),
    'title': title,
    'coverUrl': coverUrl,
    'type': type,
    'contentType': contentType,
    'budgetPaise': budgetPaise,
    'productValuePaise': productValuePaise,
    'deliverables': deliverables,
    'slots': slots,
    'slotsFilled': slotsFilled,
    'applicantsCount': applicantsCount,
    'deadline': dayOut(deadline),
    'guidelines': guidelines,
    'criteria': criteria.toJson(),
    'status': status,
    'creditCost': creditCost,
    'createdAt': tsOut(createdAt),
    'publishedAt': tsOut(publishedAt),
    'hasApplied': hasApplied,
    'pageId': pageId,
    'page': page?.toJson(),
  });

  Campaign copyWith({String? status, int? slotsFilled, int? applicantsCount, bool? hasApplied, DateTime? publishedAt}) => Campaign(
    id: id,
    brand: brand,
    title: title,
    coverUrl: coverUrl,
    type: type,
    contentType: contentType,
    budgetPaise: budgetPaise,
    productValuePaise: productValuePaise,
    deliverables: deliverables,
    slots: slots,
    slotsFilled: slotsFilled ?? this.slotsFilled,
    applicantsCount: applicantsCount ?? this.applicantsCount,
    deadline: deadline,
    guidelines: guidelines,
    criteria: criteria,
    status: status ?? this.status,
    creditCost: creditCost,
    createdAt: createdAt,
    publishedAt: publishedAt ?? this.publishedAt,
    hasApplied: hasApplied ?? this.hasApplied,
    pageId: pageId,
    page: page,
  );
}

class CampaignDraft {
  final String title;
  final String type;
  final String contentType;
  final int? budgetPaise;
  final int? productValuePaise;
  final List<String> deliverables;
  final int slots;
  final DateTime? deadline;
  final String guidelines;
  final CampaignCriteria criteria;
  final String? coverKey;
  final bool publish;
  final String? pageId;

  const CampaignDraft({
    required this.title,
    required this.type,
    required this.contentType,
    this.budgetPaise,
    this.productValuePaise,
    this.deliverables = const [],
    required this.slots,
    this.deadline,
    this.guidelines = '',
    this.criteria = const CampaignCriteria(),
    this.coverKey,
    this.publish = false,
    this.pageId,
  });

  Json toJson() => compact({
    'title': title,
    'type': type,
    'contentType': contentType,
    'budgetPaise': budgetPaise,
    'productValuePaise': productValuePaise,
    'deliverables': deliverables,
    'slots': slots,
    'deadline': dayOut(deadline),
    'guidelines': guidelines,
    'criteria': criteria.toJson(),
    'coverKey': coverKey,
    'pageId': pageId,
  });
}

typedef CampaignQuery = ({String? q, String? type, String? category, String? tier, int? budgetMinPaise, int? budgetMaxPaise});

const CampaignQuery kAllCampaigns = (q: null, type: null, category: null, tier: null, budgetMinPaise: null, budgetMaxPaise: null);
