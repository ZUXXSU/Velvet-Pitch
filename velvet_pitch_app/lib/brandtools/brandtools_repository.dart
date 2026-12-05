import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/models/models.dart';
import '../core/network/api_client.dart';
import '../core/network/api_exception.dart';
import '../core/providers/repository_providers.dart';
import '../core/repositories/creator_tools_repository.dart' show ExportFile;
import 'brandtools_models.dart';

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

abstract interface class BrandToolsRepository {
  Future<TemplatesPage> templates(String scope, {String? category});
  Future<void> saveTemplate(String campaignId, String name, {String? description});
  Future<void> deleteTemplate(String id);
  Future<String> useTemplate(String id);
  Future<String> duplicate(String campaignId);
  Future<RoiReport> brandRoi(String range);
  Future<RoiReport> campaignRoi(String id);
  Future<ExportFile> exportRoi(String format, {String? campaignId, String range = '30d'});
  Future<List<AgencyBrand>> myBrands();
  Future<AgencyGrants> grants();
  Future<void> inviteAgency({required String email, required String agencyName, required String role, required List<String> permissions});
  Future<void> patchGrant(String id, List<String> permissions);
  Future<void> revokeGrant(String id);
}

class HttpBrandToolsRepository implements BrandToolsRepository {
  HttpBrandToolsRepository(this._api);
  final ApiClient _api;
  String _e(String v) => Uri.encodeComponent(v);

  @override
  Future<TemplatesPage> templates(String scope, {String? category}) async => TemplatesPage.fromJson(_o(await _api.get('/brand/templates', query: {'scope': scope, 'category': ?category})));

  @override
  Future<void> saveTemplate(String campaignId, String name, {String? description}) async => _api.post('/brand/templates', body: {'campaignId': campaignId, 'name': name, 'description': ?description});

  @override
  Future<void> deleteTemplate(String id) async => _api.delete('/brand/templates/${_e(id)}');

  @override
  Future<String> useTemplate(String id) async => jStr(_o(await _api.post('/brand/templates/${_e(id)}/use')), 'campaignId');

  @override
  Future<String> duplicate(String campaignId) async => jStr(_o(await _api.post('/brand/campaigns/${_e(campaignId)}/duplicate')), 'campaignId');

  @override
  Future<RoiReport> brandRoi(String range) async => RoiReport.fromJson(_o(await _api.get('/brand/roi', query: {'range': range})));

  @override
  Future<RoiReport> campaignRoi(String id) async => RoiReport.fromJson(_o(await _api.get('/brand/roi/campaigns/${_e(id)}')));

  @override
  Future<ExportFile> exportRoi(String format, {String? campaignId, String range = '30d'}) async {
    try {
      final r = await _api.dio.post<List<int>>('/brand/roi/export', data: {'format': format, 'campaignId': ?campaignId, 'range': range}, options: Options(responseType: ResponseType.bytes));
      return ExportFile(bytes: Uint8List.fromList(r.data ?? const []), name: 'velvet-roi.$format', mime: format == 'pdf' ? 'application/pdf' : 'text/csv');
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  @override
  Future<List<AgencyBrand>> myBrands() async => jList(_o(await _api.get('/brand/agency/brands')), 'items', AgencyBrand.fromJson);

  @override
  Future<AgencyGrants> grants() async => AgencyGrants.fromJson(_o(await _api.get('/brand/agency/grants')));

  @override
  Future<void> inviteAgency({required String email, required String agencyName, required String role, required List<String> permissions}) async =>
      _api.post('/brand/agency/invites', body: {'email': email, 'agencyName': agencyName, 'role': role, 'permissions': permissions});

  @override
  Future<void> patchGrant(String id, List<String> permissions) async => _api.patch('/brand/agency/grants/${_e(id)}', body: {'permissions': permissions});

  @override
  Future<void> revokeGrant(String id) async => _api.delete('/brand/agency/grants/${_e(id)}');
}

class MockBrandToolsRepository implements BrandToolsRepository {
  final List<CampaignTemplate> _mine = [];
  final List<AgencyGrant> _grants = [const AgencyGrant(id: 'g1', email: 'riya@glow.agency', agencyName: 'Glow Agency', permissions: ['brand.read', 'campaign.read', 'report.read'], name: 'Riya Kapoor', joined: true)];
  static const _starters = [
    CampaignTemplate(id: 's1', name: 'Product launch reels', description: 'Get-ready-with-me reels for a new launch.', categoryKey: 'beauty', starter: true, usageCount: 12, brief: TemplateBrief(title: 'Launch GRWM reels', type: 'paid', contentType: 'reel', budgetPaise: 1500000, slots: 10, deliverables: [TemplateDeliverable(label: '1 Instagram reel')])),
    CampaignTemplate(id: 's2', name: 'Unboxing and review', description: 'Long-form review for a gadget.', categoryKey: 'tech', starter: true, usageCount: 4, brief: TemplateBrief(title: 'Unboxing', type: 'paid', contentType: 'video', budgetPaise: 3000000, slots: 5)),
  ];

  @override
  Future<TemplatesPage> templates(String scope, {String? category}) async {
    final list = scope == 'starter' ? _starters.where((t) => category == null || t.categoryKey == category).toList() : List.of(_mine);
    return TemplatesPage(items: list, categories: const ['beauty', 'tech']);
  }

  @override
  Future<void> saveTemplate(String campaignId, String name, {String? description}) async =>
      _mine.add(CampaignTemplate(id: 'm${_mine.length + 1}', name: name, description: description ?? '', brief: const TemplateBrief(title: 'Saved campaign', type: 'paid', contentType: 'reel', slots: 5)));

  @override
  Future<void> deleteTemplate(String id) async => _mine.removeWhere((t) => t.id == id);

  @override
  Future<String> useTemplate(String id) async => 'c1';

  @override
  Future<String> duplicate(String campaignId) async => campaignId;

  RoiReport get _report => RoiReport(
    title: 'Glow Serum Launch',
    totals: const RoiTotals(spendPaise: 4200000, reach: 820000, impressions: 1100000, engagement: 64000, posts: 18, creators: 9, cpePaise: 66, cpmReachPaise: 5122, engagementRate: 7.8),
    timeline: [for (var i = 0; i < 14; i++) RoiPoint(date: '2026-11-${(i + 10).toString().padLeft(2, '0')}', reach: 30000 + i * 4000, engagement: 2000 + i * 300)],
    campaigns: const [RoiCampaignRow(id: 'c1', title: 'Glow Serum Launch', status: 'live', totals: RoiTotals(spendPaise: 4200000, reach: 820000, engagement: 64000, cpePaise: 66))],
    topCreators: const [RoiCreator(creatorId: 'cr1', name: 'Aisha Kapoor', posts: 3, reach: 210000, engagement: 18000, cpePaise: 42)],
    topContent: const [RoiContent(id: 'p1', url: 'https://instagram.com/p/x', platform: 'instagram', creatorName: 'Aisha Kapoor', reach: 120000, engagement: 11000, engagementRate: 9.2)],
    benchmark: const RoiBenchmark(categoryKey: 'beauty', sampleBrands: 6, available: true, engagementRate: 5.9, cpePaise: 81, cpmReachPaise: 6100, deltaEngagementRate: 1.9, deltaCpePaise: -15),
  );

  @override
  Future<RoiReport> brandRoi(String range) async => _report;

  @override
  Future<RoiReport> campaignRoi(String id) async => _report;

  @override
  Future<ExportFile> exportRoi(String format, {String? campaignId, String range = '30d'}) async =>
      ExportFile(bytes: Uint8List.fromList(utf8.encode('Campaign,Spend\nGlow Serum Launch,42000\n')), name: 'velvet-roi.csv', mime: 'text/csv');

  @override
  Future<List<AgencyBrand>> myBrands() async => const [
    AgencyBrand(brandId: 'b1', name: 'Kaya Cosmetics', categoryKey: 'beauty', role: 'campaign_manager', active: true, agencyName: 'Glow Agency', activeCampaigns: 4, spend30dPaise: 4200000, reach30d: 820000),
    AgencyBrand(brandId: 'b2', name: 'Zephyr Tech', categoryKey: 'tech', role: 'campaign_manager', agencyName: 'Glow Agency', activeCampaigns: 2, spend30dPaise: 1800000, reach30d: 310000),
  ];

  @override
  Future<AgencyGrants> grants() async => AgencyGrants(items: List.of(_grants), permissionOptions: const ['brand.read', 'campaign.read', 'campaign.create', 'campaign.update', 'campaign.publish', 'application.read', 'application.decide', 'creator.read', 'report.read']);

  @override
  Future<void> inviteAgency({required String email, required String agencyName, required String role, required List<String> permissions}) async =>
      _grants.add(AgencyGrant(id: 'g${_grants.length + 1}', email: email, agencyName: agencyName, permissions: permissions));

  @override
  Future<void> patchGrant(String id, List<String> permissions) async {
    final i = _grants.indexWhere((g) => g.id == id);
    if (i >= 0) _grants[i] = AgencyGrant(id: id, email: _grants[i].email, agencyName: _grants[i].agencyName, permissions: permissions, name: _grants[i].name, joined: _grants[i].joined);
  }

  @override
  Future<void> revokeGrant(String id) async => _grants.removeWhere((g) => g.id == id);
}

final brandToolsRepositoryProvider = Provider<BrandToolsRepository>(
  (ref) => ref.watch(useMockProvider) ? MockBrandToolsRepository() : HttpBrandToolsRepository(ref.watch(apiClientProvider)),
);
