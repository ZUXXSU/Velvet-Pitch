import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_exception.dart';

class OfflineState {
  OfflineState._();
  static final online = ValueNotifier<bool>(true);
  static final queued = ValueNotifier<int>(0);
}

class OfflineInterceptor extends Interceptor {
  OfflineInterceptor(this._dio);

  final Dio _dio;
  Timer? _probe;
  bool _flushing = false;

  static const _cachePrefix = 'offline.cache.';
  static const _outboxKey = 'offline.outbox';
  static const _replayKey = 'offline.replay';
  static const queuedCode = 'QUEUED';

  static final _cacheable = [
    RegExp(r'^/feed$'),
    RegExp(r'^/posts/feed$'),
    RegExp(r'^/posts$'),
    RegExp(r'^/me$'),
    RegExp(r'^/me/session$'),
    RegExp(r'^/creator/profile$'),
    RegExp(r'^/(creator|brand)/applications$'),
    RegExp(r'^/(creator|brand)/conversations$'),
    RegExp(r'^/(creator|brand)/conversations/[^/]+(/messages)?$'),
  ];

  static final _queueable = [
    ('PUT', RegExp(r'^/posts/[^/]+/reaction$')),
    ('DELETE', RegExp(r'^/posts/[^/]+/reaction$')),
    ('POST', RegExp(r'^/posts/[^/]+/comments$')),
    ('POST', RegExp(r'^/(creator|brand)/conversations/[^/]+/messages$')),
  ];

  static String _path(RequestOptions o) {
    final p = o.path.startsWith('http') ? Uri.parse(o.path).path.replaceFirst(RegExp(r'^/v1'), '') : o.path;
    return p.startsWith('/') ? p : '/$p';
  }

  static String _key(RequestOptions o) {
    final q = o.queryParameters.entries.where((e) => e.value != null).map((e) => '${e.key}=${e.value}').toList()..sort();
    return '$_cachePrefix${_path(o)}?${q.join('&')}';
  }

  static bool _isConnection(DioException e) =>
      e.type == DioExceptionType.connectionError || e.type == DioExceptionType.connectionTimeout || (e.type == DioExceptionType.unknown && e.response == null);

  void _setOnline(bool v) {
    if (OfflineState.online.value == v) return;
    OfflineState.online.value = v;
    if (v) {
      _probe?.cancel();
      _probe = null;
      unawaited(flush());
    } else {
      _probe ??= Timer.periodic(const Duration(seconds: 15), (_) => _ping());
    }
  }

  Future<void> _ping() async {
    try {
      await _dio.get<dynamic>('/me/session', options: Options(extra: {_replayKey: true}, validateStatus: (_) => true));
      _setOnline(true);
    } catch (_) {}
  }

  @override
  void onResponse(Response<dynamic> response, ResponseInterceptorHandler handler) {
    _setOnline(true);
    final o = response.requestOptions;
    final p = _path(o);
    if (o.method == 'GET' && (response.statusCode ?? 0) < 300 && _cacheable.any((r) => r.hasMatch(p))) {
      unawaited(_store(_key(o), response.data));
    }
    handler.next(response);
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    if (!_isConnection(err) || err.requestOptions.extra[_replayKey] == true) return handler.next(err);
    _setOnline(false);
    final o = err.requestOptions;
    final p = _path(o);
    if (o.method == 'GET') {
      final cached = await _read(_key(o));
      if (cached != null) {
        return handler.resolve(Response<dynamic>(requestOptions: o, data: cached, statusCode: 200, headers: Headers.fromMap({'x-offline-cache': ['1']})));
      }
      return handler.next(err);
    }
    if (_queueable.any((q) => q.$1 == o.method && q.$2.hasMatch(p))) {
      await _enqueue({'method': o.method, 'path': p, 'data': o.data, 'query': o.queryParameters});
      return handler.reject(
        DioException(
          requestOptions: o,
          type: DioExceptionType.unknown,
          error: const ApiException(code: queuedCode, message: "You're offline. This will send when you're back online."),
        ),
      );
    }
    handler.next(err);
  }

  Future<void> _store(String key, dynamic data) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(key, jsonEncode(data));
    } catch (_) {}
  }

  Future<dynamic> _read(String key) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(key);
      return raw == null ? null : jsonDecode(raw);
    } catch (_) {
      return null;
    }
  }

  Future<List<Map<String, dynamic>>> _outbox(SharedPreferences prefs) async {
    final raw = prefs.getString(_outboxKey);
    if (raw == null) return [];
    try {
      return (jsonDecode(raw) as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> _enqueue(Map<String, dynamic> item) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final list = await _outbox(prefs);
      list.add(item);
      final trimmed = list.length > 100 ? list.sublist(list.length - 100) : list;
      await prefs.setString(_outboxKey, jsonEncode(trimmed));
      OfflineState.queued.value = trimmed.length;
    } catch (_) {}
  }

  Future<void> flush() async {
    if (_flushing) return;
    _flushing = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final list = await _outbox(prefs);
      while (list.isNotEmpty) {
        final item = list.first;
        try {
          await _dio.request<dynamic>(
            item['path'] as String,
            data: item['data'],
            queryParameters: item['query'] is Map ? Map<String, dynamic>.from(item['query'] as Map) : null,
            options: Options(method: item['method'] as String, extra: {_replayKey: true}),
          );
        } on DioException catch (e) {
          if (_isConnection(e)) break;
        }
        list.removeAt(0);
        await prefs.setString(_outboxKey, jsonEncode(list));
        OfflineState.queued.value = list.length;
      }
    } catch (_) {
    } finally {
      _flushing = false;
    }
  }
}
