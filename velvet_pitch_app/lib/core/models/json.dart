library;

typedef Json = Map<String, dynamic>;

num? _num(Object? v) => v is num ? v : (v is String ? num.tryParse(v) : null);

String jStr(Json j, String k, [String d = '']) => j[k]?.toString() ?? d;
String? jStrN(Json j, String k) {
  final v = j[k];
  if (v == null) return null;
  final s = v.toString();
  return s.isEmpty ? null : s;
}

int jInt(Json j, String k, [int d = 0]) => _num(j[k])?.round() ?? d;
int? jIntN(Json j, String k) => _num(j[k])?.round();
double jDouble(Json j, String k, [double d = 0]) => _num(j[k])?.toDouble() ?? d;
double? jDoubleN(Json j, String k) => _num(j[k])?.toDouble();
bool jBool(Json j, String k, [bool d = false]) {
  final v = j[k];
  if (v is bool) return v;
  if (v is String) return v == 'true';
  if (v is num) return v != 0;
  return d;
}

DateTime? jDate(Json j, String k) {
  final v = j[k];
  if (v == null) return null;
  return DateTime.tryParse(v.toString());
}

Json? jObj(Json j, String k) {
  final v = j[k];
  return v is Map ? Map<String, dynamic>.from(v) : null;
}

List<String> jStrList(Json j, String k) {
  final v = j[k];
  if (v is List) return v.where((e) => e != null).map((e) => e.toString()).toList();
  return const [];
}

List<T> jList<T>(Json j, String k, T Function(Json) f) {
  final v = j[k];
  if (v is List) return v.whereType<Map>().map((e) => f(Map<String, dynamic>.from(e))).toList();
  return <T>[];
}

String? tsOut(DateTime? d) => d?.toUtc().toIso8601String();

String? dayOut(DateTime? d) =>
    d == null ? null : '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

Json compact(Json j) => {
  for (final e in j.entries)
    if (e.value != null) e.key: e.value,
};
