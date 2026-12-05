import 'json.dart';

class Job {
  final String id;
  final String status;
  final String? resultUrl;
  final String? error;
  const Job({required this.id, required this.status, this.resultUrl, this.error});
  bool get isDone => status == 'done';
  bool get isFailed => status == 'failed';
  bool get isFinished => isDone || isFailed;
  factory Job.fromJson(Json j) =>
      Job(id: jStr(j, 'id'), status: jStr(j, 'status', 'queued'), resultUrl: jStrN(j, 'resultUrl'), error: jStrN(j, 'error'));
  Json toJson() => compact({'id': id, 'status': status, 'resultUrl': resultUrl, 'error': error});
}

class PresignedUpload {
  final String uploadUrl;
  final String method;
  final Map<String, String> headers;
  final String key;
  final DateTime? expiresAt;
  const PresignedUpload({required this.uploadUrl, this.method = 'PUT', this.headers = const {}, required this.key, this.expiresAt});
  factory PresignedUpload.fromJson(Json j) => PresignedUpload(
    uploadUrl: jStr(j, 'uploadUrl'),
    method: jStr(j, 'method', 'PUT'),
    headers: (jObj(j, 'headers') ?? const {}).map((k, v) => MapEntry(k, v.toString())),
    key: jStr(j, 'key'),
    expiresAt: jDate(j, 'expiresAt'),
  );
  Json toJson() => compact({'uploadUrl': uploadUrl, 'method': method, 'headers': headers, 'key': key, 'expiresAt': tsOut(expiresAt)});
}

class GrievanceOfficer {
  final String name;
  final String email;
  final String? address;
  const GrievanceOfficer({required this.name, required this.email, this.address});
  factory GrievanceOfficer.fromJson(Json j) =>
      GrievanceOfficer(name: jStr(j, 'name'), email: jStr(j, 'email'), address: jStrN(j, 'address'));
  Json toJson() => compact({'name': name, 'email': email, 'address': address});
}

class PrivacyNotice {
  final String id;
  final String version;
  final String locale;
  final String? title;
  final String noticeUrl;
  final GrievanceOfficer grievanceOfficer;
  const PrivacyNotice({
    required this.id,
    required this.version,
    this.locale = 'en',
    this.title,
    required this.noticeUrl,
    required this.grievanceOfficer,
  });
  factory PrivacyNotice.fromJson(Json j) => PrivacyNotice(
    id: jStr(j, 'id'),
    version: jStr(j, 'version'),
    locale: jStr(j, 'locale', 'en'),
    title: jStrN(j, 'title'),
    noticeUrl: jStr(j, 'noticeUrl'),
    grievanceOfficer: GrievanceOfficer.fromJson(jObj(j, 'grievanceOfficer') ?? const {}),
  );
  Json toJson() => compact({
    'id': id,
    'version': version,
    'locale': locale,
    'title': title,
    'noticeUrl': noticeUrl,
    'grievanceOfficer': grievanceOfficer.toJson(),
  });
}

class Paged<T> {
  final List<T> data;
  final int page;
  final int pageSize;
  final int total;
  const Paged({required this.data, this.page = 1, this.pageSize = 20, this.total = 0});
  bool get hasMore => page * pageSize < total;
  factory Paged.fromJson(Json j, T Function(Json) f) {
    final meta = jObj(j, 'meta') ?? const {};
    final data = jList(j, 'data', f);
    return Paged(data: data, page: jInt(meta, 'page', 1), pageSize: jInt(meta, 'pageSize', 20), total: jInt(meta, 'total', data.length));
  }
}

abstract final class UploadPurpose {
  static const avatar = 'avatar';
  static const brandLogo = 'brand_logo';
  static const campaignCover = 'campaign_cover';
  static const portfolioCover = 'portfolio_cover';
  static const kycDocument = 'kyc_document';
  static const contentProof = 'content_proof';
  static const story = 'story';
}
