import '../core/models/json.dart';

class AudienceFlag {
  final String key;
  final String label;
  final String severity;
  const AudienceFlag({required this.key, required this.label, required this.severity});

  factory AudienceFlag.fromJson(Json j) => AudienceFlag(key: jStr(j, 'key'), label: jStr(j, 'label'), severity: jStr(j, 'severity', 'low'));
}

class AudienceQuality {
  final String creatorId;
  final int score;
  final String band;
  final List<AudienceFlag> flags;
  final DateTime? computedAt;
  const AudienceQuality({required this.creatorId, required this.score, required this.band, this.flags = const [], this.computedAt});

  factory AudienceQuality.fromJson(Json j) => AudienceQuality(
    creatorId: jStr(j, 'creatorId'),
    score: jInt(j, 'score'),
    band: jStr(j, 'band', 'medium'),
    flags: jList(j, 'flags', AudienceFlag.fromJson),
    computedAt: jDate(j, 'computedAt'),
  );
}

class EscrowDispute {
  final String id;
  final String raisedBy;
  final String reason;
  final String? details;
  final String status;
  final String? resolution;
  final String? note;
  final DateTime? createdAt;
  const EscrowDispute({required this.id, required this.raisedBy, required this.reason, this.details, required this.status, this.resolution, this.note, this.createdAt});

  factory EscrowDispute.fromJson(Json j) => EscrowDispute(
    id: jStr(j, 'id'),
    raisedBy: jStr(j, 'raisedBy'),
    reason: jStr(j, 'reason'),
    details: jStrN(j, 'details'),
    status: jStr(j, 'status'),
    resolution: jStrN(j, 'resolution'),
    note: jStrN(j, 'note'),
    createdAt: jDate(j, 'createdAt'),
  );
}

class EscrowEvent {
  final String kind;
  final String label;
  final String? actorType;
  final String? note;
  final int? amountPaise;
  final DateTime? at;
  const EscrowEvent({required this.kind, required this.label, this.actorType, this.note, this.amountPaise, this.at});

  factory EscrowEvent.fromJson(Json j) => EscrowEvent(
    kind: jStr(j, 'kind'),
    label: jStr(j, 'label'),
    actorType: jStrN(j, 'actorType'),
    note: jStrN(j, 'note'),
    amountPaise: jIntN(j, 'amountPaise'),
    at: jDate(j, 'at'),
  );
}

class Escrow {
  final String id;
  final String applicationId;
  final String campaignId;
  final String campaignTitle;
  final String creatorName;
  final String? creatorAvatarUrl;
  final String brandName;
  final String? brandLogoUrl;
  final int amountPaise;
  final int releasedPaise;
  final int refundedPaise;
  final String status;
  final DateTime? fundedAt;
  final DateTime? autoReleaseAt;
  final DateTime? releasedAt;
  final EscrowDispute? dispute;
  final List<EscrowEvent> timeline;
  const Escrow({
    required this.id,
    required this.applicationId,
    required this.campaignId,
    required this.campaignTitle,
    required this.creatorName,
    this.creatorAvatarUrl,
    required this.brandName,
    this.brandLogoUrl,
    required this.amountPaise,
    this.releasedPaise = 0,
    this.refundedPaise = 0,
    required this.status,
    this.fundedAt,
    this.autoReleaseAt,
    this.releasedAt,
    this.dispute,
    this.timeline = const [],
  });

  bool get openDispute => dispute != null && dispute!.status == 'open';

  factory Escrow.fromJson(Json j) => Escrow(
    id: jStr(j, 'id'),
    applicationId: jStr(j, 'applicationId'),
    campaignId: jStr(j, 'campaignId'),
    campaignTitle: jStr(j, 'campaignTitle'),
    creatorName: jStr(j, 'creatorName'),
    creatorAvatarUrl: jStrN(j, 'creatorAvatarUrl'),
    brandName: jStr(j, 'brandName'),
    brandLogoUrl: jStrN(j, 'brandLogoUrl'),
    amountPaise: jInt(j, 'amountPaise'),
    releasedPaise: jInt(j, 'releasedPaise'),
    refundedPaise: jInt(j, 'refundedPaise'),
    status: jStr(j, 'status'),
    fundedAt: jDate(j, 'fundedAt'),
    autoReleaseAt: jDate(j, 'autoReleaseAt'),
    releasedAt: jDate(j, 'releasedAt'),
    dispute: jObj(j, 'dispute') == null ? null : EscrowDispute.fromJson(jObj(j, 'dispute')!),
    timeline: jList(j, 'timeline', EscrowEvent.fromJson),
  );
}

class EscrowFundResult {
  final Escrow escrow;
  final Json checkout;
  const EscrowFundResult({required this.escrow, required this.checkout});

  String get orderId => jStr(checkout, 'orderId');
}

class CampaignProtection {
  final bool protected;
  final int funded;
  final int total;
  const CampaignProtection({required this.protected, required this.funded, required this.total});

  factory CampaignProtection.fromJson(Json j) => CampaignProtection(protected: jBool(j, 'protected'), funded: jInt(j, 'funded'), total: jInt(j, 'total'));
}

class GstinCheck {
  final bool valid;
  final bool checksumOk;
  final String? stateCode;
  final String? reason;
  const GstinCheck({required this.valid, required this.checksumOk, this.stateCode, this.reason});

  factory GstinCheck.fromJson(Json j) =>
      GstinCheck(valid: jBool(j, 'valid'), checksumOk: jBool(j, 'checksumOk'), stateCode: jStrN(j, 'stateCode'), reason: jStrN(j, 'reason'));
}

class BrandDocument {
  final String type;
  final String key;
  final String name;
  const BrandDocument({required this.type, required this.key, required this.name});

  factory BrandDocument.fromJson(Json j) => BrandDocument(type: jStr(j, 'type'), key: jStr(j, 'key'), name: jStr(j, 'name'));
  Json toJson() => {'type': type, 'key': key, 'name': name};
}

class BrandVerification {
  final String id;
  final String gstin;
  final String? cin;
  final String status;
  final String? reason;
  final List<BrandDocument> documents;
  final DateTime? createdAt;
  const BrandVerification({required this.id, required this.gstin, this.cin, required this.status, this.reason, this.documents = const [], this.createdAt});

  factory BrandVerification.fromJson(Json j) => BrandVerification(
    id: jStr(j, 'id'),
    gstin: jStr(j, 'gstin'),
    cin: jStrN(j, 'cin'),
    status: jStr(j, 'status'),
    reason: jStrN(j, 'reason'),
    documents: jList(j, 'documents', BrandDocument.fromJson),
    createdAt: jDate(j, 'createdAt'),
  );
}

class BrandVerificationStatus {
  final BrandVerification? latest;
  final bool verified;
  const BrandVerificationStatus({this.latest, required this.verified});

  factory BrandVerificationStatus.fromJson(Json j) =>
      BrandVerificationStatus(latest: jObj(j, 'latest') == null ? null : BrandVerification.fromJson(jObj(j, 'latest')!), verified: jBool(j, 'verified'));
}
