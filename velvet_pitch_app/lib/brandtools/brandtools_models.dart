import '../core/models/models.dart';

Json _m(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

class TemplateDeliverable {
  final String label;
  final String? contentType;
  final int? quantity;
  const TemplateDeliverable({required this.label, this.contentType, this.quantity});
  factory TemplateDeliverable.fromJson(Json j) => TemplateDeliverable(label: jStr(j, 'label'), contentType: jStrN(j, 'contentType'), quantity: jIntN(j, 'quantity'));
}

class TemplateBrief {
  final String title;
  final String type;
  final String contentType;
  final String guidelines;
  final int? budgetPaise;
  final int slots;
  final List<TemplateDeliverable> deliverables;
  const TemplateBrief({required this.title, required this.type, required this.contentType, this.guidelines = '', this.budgetPaise, this.slots = 0, this.deliverables = const []});
  factory TemplateBrief.fromJson(Json j) => TemplateBrief(
    title: jStr(j, 'title'),
    type: jStr(j, 'type', 'paid'),
    contentType: jStr(j, 'contentType'),
    guidelines: jStr(j, 'guidelines'),
    budgetPaise: jIntN(j, 'budgetPaise'),
    slots: jInt(j, 'slots'),
    deliverables: jList(j, 'deliverables', TemplateDeliverable.fromJson),
  );
}

class CampaignTemplate {
  final String id;
  final String name;
  final String description;
  final String? categoryKey;
  final bool starter;
  final int usageCount;
  final TemplateBrief brief;
  const CampaignTemplate({required this.id, required this.name, this.description = '', this.categoryKey, this.starter = false, this.usageCount = 0, required this.brief});
  factory CampaignTemplate.fromJson(Json j) => CampaignTemplate(
    id: jStr(j, 'id'),
    name: jStr(j, 'name'),
    description: jStr(j, 'description'),
    categoryKey: jStrN(j, 'categoryKey'),
    starter: jBool(j, 'starter'),
    usageCount: jInt(j, 'usageCount'),
    brief: TemplateBrief.fromJson(_m(j['brief'])),
  );
}

class TemplatesPage {
  final List<CampaignTemplate> items;
  final List<String> categories;
  const TemplatesPage({this.items = const [], this.categories = const []});
  factory TemplatesPage.fromJson(Json j) => TemplatesPage(items: jList(j, 'items', CampaignTemplate.fromJson), categories: jStrList(j, 'categories'));
}

class RoiTotals {
  final int spendPaise;
  final int reach;
  final int impressions;
  final int engagement;
  final int posts;
  final int creators;
  final int? cpePaise;
  final int? cpmReachPaise;
  final double engagementRate;
  const RoiTotals({this.spendPaise = 0, this.reach = 0, this.impressions = 0, this.engagement = 0, this.posts = 0, this.creators = 0, this.cpePaise, this.cpmReachPaise, this.engagementRate = 0});
  factory RoiTotals.fromJson(Json j) => RoiTotals(
    spendPaise: jInt(j, 'spendPaise'),
    reach: jInt(j, 'reach'),
    impressions: jInt(j, 'impressions'),
    engagement: jInt(j, 'engagement'),
    posts: jInt(j, 'posts'),
    creators: jInt(j, 'creators'),
    cpePaise: jIntN(j, 'cpePaise'),
    cpmReachPaise: jIntN(j, 'cpmReachPaise'),
    engagementRate: jDouble(j, 'engagementRate'),
  );
}

class RoiPoint {
  final String date;
  final int reach;
  final int engagement;
  final int spendPaise;
  const RoiPoint({required this.date, this.reach = 0, this.engagement = 0, this.spendPaise = 0});
  factory RoiPoint.fromJson(Json j) => RoiPoint(date: jStr(j, 'date'), reach: jInt(j, 'reach'), engagement: jInt(j, 'engagement'), spendPaise: jInt(j, 'spendPaise'));
}

class RoiCreator {
  final String creatorId;
  final String name;
  final String? avatarUrl;
  final int posts;
  final int reach;
  final int engagement;
  final int? cpePaise;
  const RoiCreator({required this.creatorId, required this.name, this.avatarUrl, this.posts = 0, this.reach = 0, this.engagement = 0, this.cpePaise});
  factory RoiCreator.fromJson(Json j) => RoiCreator(creatorId: jStr(j, 'creatorId'), name: jStr(j, 'name'), avatarUrl: jStrN(j, 'avatarUrl'), posts: jInt(j, 'posts'), reach: jInt(j, 'reach'), engagement: jInt(j, 'engagement'), cpePaise: jIntN(j, 'cpePaise'));
}

class RoiContent {
  final String id;
  final String url;
  final String platform;
  final String creatorName;
  final int reach;
  final int engagement;
  final double engagementRate;
  const RoiContent({required this.id, required this.url, required this.platform, required this.creatorName, this.reach = 0, this.engagement = 0, this.engagementRate = 0});
  factory RoiContent.fromJson(Json j) => RoiContent(id: jStr(j, 'trackedPostId'), url: jStr(j, 'url'), platform: jStr(j, 'platform'), creatorName: jStr(j, 'creatorName'), reach: jInt(j, 'reach'), engagement: jInt(j, 'engagement'), engagementRate: jDouble(j, 'engagementRate'));
}

class RoiBenchmark {
  final String categoryKey;
  final int sampleBrands;
  final bool available;
  final double? engagementRate;
  final int? cpePaise;
  final int? cpmReachPaise;
  final double? deltaEngagementRate;
  final int? deltaCpePaise;
  const RoiBenchmark({this.categoryKey = '', this.sampleBrands = 0, this.available = false, this.engagementRate, this.cpePaise, this.cpmReachPaise, this.deltaEngagementRate, this.deltaCpePaise});
  factory RoiBenchmark.fromJson(Json j) {
    final d = _m(j['delta']);
    return RoiBenchmark(
      categoryKey: jStr(j, 'categoryKey'),
      sampleBrands: jInt(j, 'sampleBrands'),
      available: jBool(j, 'available'),
      engagementRate: jDoubleN(j, 'engagementRate'),
      cpePaise: jIntN(j, 'cpePaise'),
      cpmReachPaise: jIntN(j, 'cpmReachPaise'),
      deltaEngagementRate: jDoubleN(d, 'engagementRate'),
      deltaCpePaise: jIntN(d, 'cpePaise'),
    );
  }
}

class RoiCampaignRow {
  final String id;
  final String title;
  final String status;
  final RoiTotals totals;
  const RoiCampaignRow({required this.id, required this.title, required this.status, required this.totals});
  factory RoiCampaignRow.fromJson(Json j) => RoiCampaignRow(id: jStr(j, 'id'), title: jStr(j, 'title'), status: jStr(j, 'status'), totals: RoiTotals.fromJson(_m(j['totals'])));
}

class RoiReport {
  final String title;
  final RoiTotals totals;
  final List<RoiPoint> timeline;
  final List<RoiCampaignRow> campaigns;
  final List<RoiCreator> topCreators;
  final List<RoiContent> topContent;
  final RoiBenchmark benchmark;
  const RoiReport({this.title = '', this.totals = const RoiTotals(), this.timeline = const [], this.campaigns = const [], this.topCreators = const [], this.topContent = const [], this.benchmark = const RoiBenchmark()});
  factory RoiReport.fromJson(Json j) => RoiReport(
    title: jStr(_m(j['campaign']), 'title'),
    totals: RoiTotals.fromJson(_m(j['totals'])),
    timeline: jList(j, 'timeline', RoiPoint.fromJson),
    campaigns: jList(j, 'campaigns', RoiCampaignRow.fromJson),
    topCreators: jList(j, 'topCreators', RoiCreator.fromJson),
    topContent: jList(j, 'topContent', RoiContent.fromJson),
    benchmark: RoiBenchmark.fromJson(_m(j['benchmark'])),
  );
}

class AgencyBrand {
  final String brandId;
  final String name;
  final String? logoUrl;
  final String categoryKey;
  final String role;
  final bool active;
  final String? agencyName;
  final int activeCampaigns;
  final int spend30dPaise;
  final int reach30d;
  const AgencyBrand({required this.brandId, required this.name, this.logoUrl, this.categoryKey = '', this.role = '', this.active = false, this.agencyName, this.activeCampaigns = 0, this.spend30dPaise = 0, this.reach30d = 0});
  factory AgencyBrand.fromJson(Json j) {
    final s = _m(j['stats']);
    final a = j['agency'] is Map ? _m(j['agency']) : null;
    return AgencyBrand(
      brandId: jStr(j, 'brandId'),
      name: jStr(j, 'name'),
      logoUrl: jStrN(j, 'logoUrl'),
      categoryKey: jStr(j, 'categoryKey'),
      role: jStr(j, 'role'),
      active: jBool(j, 'active'),
      agencyName: a == null ? null : jStrN(a, 'agencyName'),
      activeCampaigns: jInt(s, 'activeCampaigns'),
      spend30dPaise: jInt(s, 'spend30dPaise'),
      reach30d: jInt(s, 'reach30d'),
    );
  }
}

class AgencyGrant {
  final String id;
  final String email;
  final String agencyName;
  final List<String> permissions;
  final String? name;
  final bool joined;
  const AgencyGrant({required this.id, required this.email, required this.agencyName, this.permissions = const [], this.name, this.joined = false});
  factory AgencyGrant.fromJson(Json j) => AgencyGrant(id: jStr(j, 'id'), email: jStr(j, 'email'), agencyName: jStr(j, 'agencyName'), permissions: jStrList(j, 'permissions'), name: jStrN(j, 'name'), joined: jBool(j, 'joined'));
}

class AgencyGrants {
  final List<AgencyGrant> items;
  final List<String> permissionOptions;
  const AgencyGrants({this.items = const [], this.permissionOptions = const []});
  factory AgencyGrants.fromJson(Json j) => AgencyGrants(items: jList(j, 'items', AgencyGrant.fromJson), permissionOptions: jStrList(j, 'permissionOptions'));
}
