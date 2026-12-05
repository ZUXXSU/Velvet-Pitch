import 'package:dio/dio.dart';

import '../storage/token_store.dart';

class AuthInterceptor extends QueuedInterceptor {
  AuthInterceptor({required this.tokens, required this.dio, required this.refreshDio, this.onSessionExpired});

  final TokenStore tokens;

  final Dio dio;

  final Dio refreshDio;

  final void Function()? onSessionExpired;

  static const skipAuthKey = 'skipAuth';
  static const _retriedKey = 'authRetried';

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    if (options.extra[skipAuthKey] != true) {
      final at = await tokens.accessToken;
      if (at != null && at.isNotEmpty) options.headers['Authorization'] = 'Bearer $at';
    }
    handler.next(options);
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final req = err.requestOptions;
    final is401 = err.response?.statusCode == 401;
    if (!is401 || req.extra[skipAuthKey] == true || req.extra[_retriedKey] == true) {
      return handler.next(err);
    }

    final sentWith = (req.headers['Authorization'] as String?)?.replaceFirst('Bearer ', '');
    final current = await tokens.accessToken;

    if (current != null && current.isNotEmpty && current != sentWith) {
      return _retry(req, current, handler, err);
    }

    final rt = await tokens.refreshToken;
    if (rt == null || rt.isEmpty) {
      await tokens.clear();
      onSessionExpired?.call();
      return handler.next(err);
    }

    try {
      final res = await refreshDio.post<Map<String, dynamic>>('/auth/refresh', data: {'refreshToken': rt});
      final data = res.data ?? const {};
      final newAccess = data['accessToken']?.toString();
      final newRefresh = data['refreshToken']?.toString() ?? rt;
      if (newAccess == null || newAccess.isEmpty) throw StateError('No accessToken in refresh response');
      final user = data['user'];
      await tokens.save(accessToken: newAccess, refreshToken: newRefresh, kind: user is Map ? user['kind']?.toString() : null);
      return _retry(req, newAccess, handler, err);
    } catch (_) {
      await tokens.clear();
      onSessionExpired?.call();
      return handler.next(err);
    }
  }

  Future<void> _retry(RequestOptions req, String token, ErrorInterceptorHandler handler, DioException original) async {
    try {
      final opts = req.copyWith(headers: {...req.headers, 'Authorization': 'Bearer $token'}, extra: {...req.extra, _retriedKey: true});
      final res = await refreshDio.fetch<dynamic>(opts);
      handler.resolve(res);
    } on DioException catch (e) {
      handler.next(e);
    } catch (_) {
      handler.next(original);
    }
  }
}
