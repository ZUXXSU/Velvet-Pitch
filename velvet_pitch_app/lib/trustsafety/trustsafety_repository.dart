import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/models/models.dart';
import '../core/network/api_client.dart';
import '../core/providers/repository_providers.dart';
import 'trustsafety_models.dart';

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

abstract interface class TrustSafetyRepository {
  Future<AudienceQuality> audienceQuality(String creatorId);
  Future<AudienceQuality> myAudienceQuality();
  Future<List<Escrow>> escrows(String side, {String? campaignId});
  Future<Escrow> escrow(String side, String id);
  Future<EscrowFundResult> fund(String applicationId, {int? amountPaise, required String idempotencyKey});
  Future<Escrow> verify(String id, {required String orderId});
  Future<Escrow> release(String id);
  Future<Escrow> dispute(String side, String id, {required String reason, String? details});
  Future<CampaignProtection> protection(String campaignId);
  Future<BrandVerificationStatus> verification();
  Future<BrandVerification> submitVerification({required String gstin, String? cin, String? legalName, required List<BrandDocument> documents});
  Future<GstinCheck> checkGstin(String gstin);
}

class HttpTrustSafetyRepository implements TrustSafetyRepository {
  HttpTrustSafetyRepository(this._api);
  final ApiClient _api;

  String _e(String side, String id) => '/$side/escrow/${Uri.encodeComponent(id)}';

  @override
  Future<AudienceQuality> audienceQuality(String creatorId) async =>
      AudienceQuality.fromJson(_o(await _api.get('/brand/creators/${Uri.encodeComponent(creatorId)}/audience-quality')));

  @override
  Future<AudienceQuality> myAudienceQuality() async => AudienceQuality.fromJson(_o(await _api.get('/creator/audience-quality')));

  @override
  Future<List<Escrow>> escrows(String side, {String? campaignId}) async =>
      jList(_o(await _api.get('/$side/escrow', query: compact({'campaignId': campaignId}))), 'data', Escrow.fromJson);

  @override
  Future<Escrow> escrow(String side, String id) async => Escrow.fromJson(_o(await _api.get(_e(side, id))));

  @override
  Future<EscrowFundResult> fund(String applicationId, {int? amountPaise, required String idempotencyKey}) async {
    final j = _o(
      await _api.post(
        '/brand/applications/${Uri.encodeComponent(applicationId)}/escrow/fund',
        body: compact({'amountPaise': amountPaise, 'idempotencyKey': idempotencyKey}),
      ),
    );
    return EscrowFundResult(escrow: Escrow.fromJson(_o(j['escrow'])), checkout: _o(j['checkout']));
  }

  @override
  Future<Escrow> verify(String id, {required String orderId}) async =>
      Escrow.fromJson(_o(await _api.post('${_e('brand', id)}/verify', body: {'orderId': orderId})));

  @override
  Future<Escrow> release(String id) async => Escrow.fromJson(_o(await _api.post('${_e('brand', id)}/release')));

  @override
  Future<Escrow> dispute(String side, String id, {required String reason, String? details}) async =>
      Escrow.fromJson(_o(await _api.post('${_e(side, id)}/dispute', body: compact({'reason': reason, 'details': details}))));

  @override
  Future<CampaignProtection> protection(String campaignId) async =>
      CampaignProtection.fromJson(_o(await _api.get('/brand/campaigns/${Uri.encodeComponent(campaignId)}/protection')));

  @override
  Future<BrandVerificationStatus> verification() async => BrandVerificationStatus.fromJson(_o(await _api.get('/brand/trust-verification')));

  @override
  Future<BrandVerification> submitVerification({required String gstin, String? cin, String? legalName, required List<BrandDocument> documents}) async =>
      BrandVerification.fromJson(
        _o(
          await _api.post(
            '/brand/trust-verification',
            body: compact({'gstin': gstin, 'cin': cin, 'legalName': legalName, 'documents': [for (final d in documents) d.toJson()]}),
          ),
        ),
      );

  @override
  Future<GstinCheck> checkGstin(String gstin) async => GstinCheck.fromJson(_o(await _api.post('/brand/trust-verification/check-gstin', body: {'gstin': gstin})));
}

class MockTrustSafetyRepository implements TrustSafetyRepository {
  final Map<String, Escrow> _holds = {
    'e1': Escrow(
      id: 'e1',
      applicationId: 'a3',
      campaignId: 'cmp1',
      campaignTitle: 'Glow Serum Launch',
      creatorName: 'Aanya Kapoor',
      brandName: 'Glow Studio',
      amountPaise: 1500000,
      status: 'funded',
      fundedAt: DateTime.now().subtract(const Duration(days: 2)),
      autoReleaseAt: DateTime.now().add(const Duration(days: 5)),
      timeline: [
        EscrowEvent(kind: 'created', label: 'Escrow created', actorType: 'brand', at: DateTime.now().subtract(const Duration(days: 2, hours: 1))),
        EscrowEvent(kind: 'funded', label: 'Funded', actorType: 'brand', amountPaise: 1500000, at: DateTime.now().subtract(const Duration(days: 2))),
      ],
    ),
    'e2': const Escrow(
      id: 'e2',
      applicationId: 'a2',
      campaignId: 'cmp1',
      campaignTitle: 'Glow Serum Launch',
      creatorName: 'Rohan Mehta',
      brandName: 'Glow Studio',
      amountPaise: 800000,
      status: 'awaiting_funding',
    ),
  };
  BrandVerification? _latest;

  Escrow _with(Escrow e, {required String status, EscrowEvent? event, EscrowDispute? dispute, int? releasedPaise}) => Escrow(
    id: e.id,
    applicationId: e.applicationId,
    campaignId: e.campaignId,
    campaignTitle: e.campaignTitle,
    creatorName: e.creatorName,
    brandName: e.brandName,
    amountPaise: e.amountPaise,
    releasedPaise: releasedPaise ?? e.releasedPaise,
    status: status,
    fundedAt: e.fundedAt ?? (status == 'funded' ? DateTime.now() : null),
    autoReleaseAt: e.autoReleaseAt,
    releasedAt: status == 'released' ? DateTime.now() : e.releasedAt,
    dispute: dispute ?? e.dispute,
    timeline: [...e.timeline, ?event],
  );

  @override
  Future<AudienceQuality> audienceQuality(String creatorId) async => AudienceQuality(
    creatorId: creatorId,
    score: 82,
    band: 'high',
    flags: const [AudienceFlag(key: 'low_comment_ratio', label: 'Comments are low relative to likes', severity: 'low')],
    computedAt: DateTime.now().subtract(const Duration(hours: 6)),
  );

  @override
  Future<AudienceQuality> myAudienceQuality() => audienceQuality('me');

  @override
  Future<List<Escrow>> escrows(String side, {String? campaignId}) async =>
      _holds.values.where((e) => campaignId == null || e.campaignId == campaignId).toList();

  @override
  Future<Escrow> escrow(String side, String id) async => _holds[id] ?? _holds.values.first;

  @override
  Future<EscrowFundResult> fund(String applicationId, {int? amountPaise, required String idempotencyKey}) async {
    final e = _holds.values.firstWhere((h) => h.applicationId == applicationId, orElse: () => _holds['e2']!);
    return EscrowFundResult(escrow: e, checkout: {'orderId': 'order_mock_${e.id}', 'amountPaise': e.amountPaise, 'provider': 'mock'});
  }

  @override
  Future<Escrow> verify(String id, {required String orderId}) async {
    final e = _holds[id]!;
    return _holds[id] = _with(e, status: 'funded', event: EscrowEvent(kind: 'funded', label: 'Funded', actorType: 'brand', amountPaise: e.amountPaise, at: DateTime.now()));
  }

  @override
  Future<Escrow> release(String id) async {
    final e = _holds[id]!;
    return _holds[id] = _with(
      e,
      status: 'released',
      releasedPaise: e.amountPaise,
      event: EscrowEvent(kind: 'released', label: 'Released to creator', actorType: 'brand', amountPaise: e.amountPaise, at: DateTime.now()),
    );
  }

  @override
  Future<Escrow> dispute(String side, String id, {required String reason, String? details}) async {
    final e = _holds[id]!;
    return _holds[id] = _with(
      e,
      status: 'disputed',
      dispute: EscrowDispute(id: 'd1', raisedBy: side, reason: reason, details: details, status: 'open', createdAt: DateTime.now()),
      event: EscrowEvent(kind: 'disputed', label: 'Dispute raised', actorType: side, note: reason, at: DateTime.now()),
    );
  }

  @override
  Future<CampaignProtection> protection(String campaignId) async => const CampaignProtection(protected: true, funded: 1, total: 2);

  @override
  Future<BrandVerificationStatus> verification() async => BrandVerificationStatus(latest: _latest, verified: _latest?.status == 'auto_approved');

  @override
  Future<BrandVerification> submitVerification({required String gstin, String? cin, String? legalName, required List<BrandDocument> documents}) async =>
      _latest = BrandVerification(id: 'v1', gstin: gstin, cin: cin, status: 'pending', documents: documents, createdAt: DateTime.now());

  @override
  Future<GstinCheck> checkGstin(String gstin) async {
    final ok = RegExp(r'^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$').hasMatch(gstin);
    return GstinCheck(valid: ok, checksumOk: ok, stateCode: gstin.length >= 2 ? gstin.substring(0, 2) : null, reason: ok ? null : 'GSTIN format looks off');
  }
}

final trustSafetyRepositoryProvider = Provider<TrustSafetyRepository>(
  (ref) => ref.watch(useMockProvider) ? MockTrustSafetyRepository() : HttpTrustSafetyRepository(ref.watch(apiClientProvider)),
);
