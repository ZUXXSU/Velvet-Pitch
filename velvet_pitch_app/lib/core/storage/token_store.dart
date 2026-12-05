import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class TokenStore {
  TokenStore([FlutterSecureStorage? storage]) : _s = storage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _s;

  static const _kAccess = 'auth.accessToken';
  static const _kRefresh = 'auth.refreshToken';
  static const _kKind = 'auth.kind';

  String? _access;
  String? _refresh;
  String? _kind;
  bool _loaded = false;

  Future<void> _ensure() async {
    if (_loaded) return;
    try {
      _access = await _s.read(key: _kAccess);
      _refresh = await _s.read(key: _kRefresh);
      _kind = await _s.read(key: _kKind);
    } catch (_) {
      _access = _refresh = _kind = null;
    }
    _loaded = true;
  }

  Future<String?> get accessToken async {
    await _ensure();
    return _access;
  }

  Future<String?> get refreshToken async {
    await _ensure();
    return _refresh;
  }

  Future<String?> get kind async {
    await _ensure();
    return _kind;
  }

  Future<void> save({required String accessToken, required String refreshToken, String? kind}) async {
    _access = accessToken;
    _refresh = refreshToken;
    if (kind != null) _kind = kind;
    _loaded = true;
    try {
      await _s.write(key: _kAccess, value: accessToken);
      await _s.write(key: _kRefresh, value: refreshToken);
      if (kind != null) await _s.write(key: _kKind, value: kind);
    } catch (_) {}
  }

  Future<void> clear() async {
    _access = _refresh = _kind = null;
    _loaded = true;
    try {
      await _s.delete(key: _kAccess);
      await _s.delete(key: _kRefresh);
      await _s.delete(key: _kKind);
    } catch (_) {}
  }
}
