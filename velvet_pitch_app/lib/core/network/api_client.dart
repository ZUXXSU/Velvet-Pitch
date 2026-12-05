import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../config/env.dart';
import '../storage/token_store.dart';
import 'api_exception.dart';
import 'auth_interceptor.dart';
import 'offline.dart';

class ApiClient {
  ApiClient({required TokenStore tokens, String? baseUrl, void Function()? onSessionExpired, HttpClientAdapter? adapter})
    : dio = Dio(_options(baseUrl ?? Env.apiBaseUrl)),
      _uploadDio = Dio(BaseOptions(connectTimeout: const Duration(seconds: 20), sendTimeout: const Duration(minutes: 5))) {
    final refreshDio = Dio(_options(baseUrl ?? Env.apiBaseUrl));
    if (adapter != null) {
      dio.httpClientAdapter = adapter;
      refreshDio.httpClientAdapter = adapter;
    }
    dio.interceptors.add(AuthInterceptor(tokens: tokens, dio: dio, refreshDio: refreshDio, onSessionExpired: onSessionExpired));
    dio.interceptors.add(OfflineInterceptor(dio));
    if (kDebugMode) {
      dio.interceptors.add(LogInterceptor(requestBody: false, responseBody: false, logPrint: (o) => debugPrint('[api] $o')));
    }
  }

  final Dio dio;

  final Dio _uploadDio;

  static BaseOptions _options(String baseUrl) => BaseOptions(
    baseUrl: baseUrl,
    connectTimeout: const Duration(seconds: 15),
    receiveTimeout: const Duration(seconds: 30),
    contentType: Headers.jsonContentType,
    responseType: ResponseType.json,
    headers: {'Accept': 'application/json', 'Accept-Language': 'en-IN'},
  );

  Options _opts({bool auth = true}) => Options(extra: {if (!auth) AuthInterceptor.skipAuthKey: true});

  Future<T> _wrap<T>(Future<Response<dynamic>> Function() call) async {
    try {
      final res = await call();
      return res.data as T;
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<dynamic> get(String path, {Map<String, dynamic>? query, bool auth = true}) => _wrap(
    () => dio.get<dynamic>(
      path,
      queryParameters: _clean(query),
      options: _opts(auth: auth),
    ),
  );

  Future<dynamic> post(String path, {Object? body, Map<String, dynamic>? query, bool auth = true}) => _wrap(
    () => dio.post<dynamic>(
      path,
      data: body ?? const {},
      queryParameters: _clean(query),
      options: _opts(auth: auth),
    ),
  );

  Future<dynamic> put(String path, {Object? body, bool auth = true}) => _wrap(
    () => dio.put<dynamic>(
      path,
      data: body ?? const {},
      options: _opts(auth: auth),
    ),
  );

  Future<dynamic> patch(String path, {Object? body}) => _wrap(() => dio.patch<dynamic>(path, data: body ?? const {}));

  Future<dynamic> delete(String path, {Object? body}) => _wrap(() => dio.delete<dynamic>(path, data: body));

  Future<Map<String, dynamic>> getJson(String path, {Map<String, dynamic>? query}) async =>
      Map<String, dynamic>.from((await get(path, query: query)) as Map? ?? const {});

  Future<Map<String, dynamic>> postJson(String path, {Object? body, bool auth = true}) async =>
      Map<String, dynamic>.from((await post(path, body: body, auth: auth)) as Map? ?? const {});

  Future<void> uploadBytes({
    required String url,
    required String method,
    required Map<String, String> headers,
    required List<int> bytes,
    void Function(int sent, int total)? onProgress,
  }) async {
    try {
      await _uploadDio.request<dynamic>(
        url,
        data: Stream.fromIterable([bytes]),
        options: Options(
          method: method,
          headers: {...headers, Headers.contentLengthHeader: bytes.length},
          responseType: ResponseType.plain,
        ),
        onSendProgress: onProgress,
      );
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  static Map<String, dynamic>? _clean(Map<String, dynamic>? q) => q == null
      ? null
      : {
          for (final e in q.entries)
            if (e.value != null && e.value != '') e.key: e.value,
        };
}
