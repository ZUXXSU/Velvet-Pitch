import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/core/network/api_client.dart';
import 'package:velvet_pitch_app/core/network/api_exception.dart';
import 'package:velvet_pitch_app/core/network/auth_interceptor.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';

import 'support/fake_adapter.dart';

Map<String, dynamic> _refreshOk({String access = 'at2', String refresh = 'rt2'}) => {
  'accessToken': access,
  'refreshToken': refresh,
  'user': {'kind': 'creator'},
};

Future<TokenStore> _store({String? access, String? refresh}) async {
  FlutterSecureStorage.setMockInitialValues({
    if (access != null) 'auth.accessToken': access,
    if (refresh != null) 'auth.refreshToken': refresh,
  });
  return TokenStore();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('ApiException.fromDio', () {
    DioException err(DioExceptionType type, {Response<dynamic>? res}) => DioException(
      requestOptions: RequestOptions(path: '/x'),
      type: type,
      response: res,
    );

    Response<dynamic> res(int status, [dynamic data]) => Response<dynamic>(
      requestOptions: RequestOptions(path: '/x'),
      statusCode: status,
      data: data,
    );

    test('timeouts map to TIMEOUT', () {
      for (final t in [DioExceptionType.connectionTimeout, DioExceptionType.sendTimeout, DioExceptionType.receiveTimeout]) {
        final e = ApiException.fromDio(err(t));
        expect(e.code, ApiException.timeout);
        expect(e.isNetwork, isTrue);
      }
    });

    test('connection error maps to NETWORK', () {
      final e = ApiException.fromDio(err(DioExceptionType.connectionError));
      expect(e.code, ApiException.network);
      expect(e.isNetwork, isTrue);
    });

    test('cancel maps to CANCELLED', () {
      expect(ApiException.fromDio(err(DioExceptionType.cancel)).code, 'CANCELLED');
    });

    test('server error envelope is preserved', () {
      final e = ApiException.fromDio(
        err(
          DioExceptionType.badResponse,
          res: res(402, {
            'error': {
              'code': 'INSUFFICIENT_CREDITS',
              'message': 'Need 40 credits',
              'details': {'needed': 40},
            },
          }),
        ),
      );
      expect(e.status, 402);
      expect(e.code, ApiException.insufficientCredits);
      expect(e.message, 'Need 40 credits');
      expect(e.details['needed'], 40);
    });

    test('status-only responses get default codes', () {
      expect(ApiException.fromDio(err(DioExceptionType.badResponse, res: res(401))).code, ApiException.unauthorized);
      expect(ApiException.fromDio(err(DioExceptionType.badResponse, res: res(401))).isUnauthorized, isTrue);
      expect(ApiException.fromDio(err(DioExceptionType.badResponse, res: res(404))).code, 'NOT_FOUND');
      expect(ApiException.fromDio(err(DioExceptionType.badResponse, res: res(422))).code, 'VALIDATION_FAILED');
      expect(ApiException.fromDio(err(DioExceptionType.badResponse, res: res(429))).code, 'RATE_LIMITED');
      expect(ApiException.fromDio(err(DioExceptionType.badResponse, res: res(503))).code, 'SERVER_ERROR');
    });

    test('ApiException.from wraps arbitrary errors', () {
      final e = ApiException.from(StateError('boom'));
      expect(e.code, ApiException.unknown);
      expect(e.message, contains('boom'));
      const existing = ApiException(code: 'X', message: 'm');
      expect(identical(ApiException.from(existing), existing), isTrue);
    });
  });

  group('ApiClient error mapping', () {
    test('success returns decoded body', () async {
      final adapter = FakeAdapter((_) => jsonBody(200, {'ok': true}));
      final api = ApiClient(tokens: await _store(), baseUrl: 'http://x/v1', adapter: adapter);
      expect(await api.getJson('/ping'), {'ok': true});
    });

    test('error envelope surfaces as ApiException', () async {
      final adapter = FakeAdapter(
        (_) => jsonBody(409, {
          'error': {'code': ApiException.alreadyApplied, 'message': 'Already applied'},
        }),
      );
      final api = ApiClient(tokens: await _store(), baseUrl: 'http://x/v1', adapter: adapter);
      await expectLater(
        api.post('/applications', body: {'a': 1}),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', ApiException.alreadyApplied).having((e) => e.status, 'status', 409)),
      );
    });

    test('null query values are stripped', () async {
      final adapter = FakeAdapter((_) => jsonBody(200, {}));
      final api = ApiClient(tokens: await _store(), baseUrl: 'http://x/v1', adapter: adapter);
      await api.get('/c', query: {'q': 'x', 'tier': null, 'city': ''});
      expect(adapter.requests.single.queryParameters, {'q': 'x'});
    });

    test('auth: false requests carry no Authorization header', () async {
      final adapter = FakeAdapter((_) => jsonBody(200, {}));
      final api = ApiClient(
        tokens: await _store(access: 'at', refresh: 'rt'),
        baseUrl: 'http://x/v1',
        adapter: adapter,
      );
      await api.post('/auth/login', auth: false);
      await api.get('/me');
      expect(adapter.requests[0].headers['Authorization'], isNull);
      expect(adapter.requests[1].headers['Authorization'], 'Bearer at');
    });
  });

  group('refresh on 401', () {
    test('refreshes once, saves tokens and retries the request', () async {
      final tokens = await _store(access: 'at1', refresh: 'rt1');
      final adapter = FakeAdapter((o) {
        if (o.path == '/auth/refresh') return jsonBody(200, _refreshOk());
        if (o.headers['Authorization'] == 'Bearer at2') return jsonBody(200, {'id': 'u1'});
        return jsonBody(401, {
          'error': {'code': 'UNAUTHORIZED', 'message': 'expired'},
        });
      });
      var expired = 0;
      final api = ApiClient(tokens: tokens, baseUrl: 'http://x/v1', adapter: adapter, onSessionExpired: () => expired++);

      expect(await api.getJson('/me'), {'id': 'u1'});
      expect(adapter.count('/auth/refresh'), 1);
      expect(adapter.count('/me'), 2);
      expect(await tokens.accessToken, 'at2');
      expect(await tokens.refreshToken, 'rt2');
      expect(await tokens.kind, 'creator');
      expect(expired, 0);
    });

    test('concurrent 401s share a single refresh call', () async {
      final tokens = await _store(access: 'at1', refresh: 'rt1');
      final adapter = FakeAdapter((o) {
        if (o.path == '/auth/refresh') return jsonBody(200, _refreshOk());
        if (o.headers['Authorization'] == 'Bearer at2') return jsonBody(200, {'path': o.path});
        return jsonBody(401, {
          'error': {'code': 'UNAUTHORIZED', 'message': 'expired'},
        });
      });
      final api = ApiClient(tokens: tokens, baseUrl: 'http://x/v1', adapter: adapter);

      final results = await Future.wait([api.getJson('/a'), api.getJson('/b'), api.getJson('/c')]);
      expect(results.map((r) => r['path']), ['/a', '/b', '/c']);
      expect(adapter.count('/auth/refresh'), 1);
    });

    test('failed refresh clears tokens, signals expiry and surfaces unauthorized', () async {
      final tokens = await _store(access: 'at1', refresh: 'rt1');
      final adapter = FakeAdapter((o) {
        if (o.path == '/auth/refresh') {
          return jsonBody(401, {
            'error': {'code': 'UNAUTHORIZED', 'message': 'bad refresh'},
          });
        }
        return jsonBody(401, {
          'error': {'code': 'UNAUTHORIZED', 'message': 'expired'},
        });
      });
      var expired = 0;
      final api = ApiClient(tokens: tokens, baseUrl: 'http://x/v1', adapter: adapter, onSessionExpired: () => expired++);

      await expectLater(api.get('/me'), throwsA(isA<ApiException>().having((e) => e.isUnauthorized, 'isUnauthorized', isTrue)));
      expect(expired, 1);
      expect(await tokens.accessToken, isNull);
      expect(await tokens.refreshToken, isNull);
    });

    test('missing refresh token expires the session without calling refresh', () async {
      final tokens = await _store(access: 'at1');
      final adapter = FakeAdapter(
        (_) => jsonBody(401, {
          'error': {'code': 'UNAUTHORIZED', 'message': 'expired'},
        }),
      );
      var expired = 0;
      final api = ApiClient(tokens: tokens, baseUrl: 'http://x/v1', adapter: adapter, onSessionExpired: () => expired++);

      await expectLater(api.get('/me'), throwsA(isA<ApiException>()));
      expect(adapter.count('/auth/refresh'), 0);
      expect(expired, 1);
    });

    test('a request that still 401s after refresh is not retried forever', () async {
      final tokens = await _store(access: 'at1', refresh: 'rt1');
      final adapter = FakeAdapter((o) {
        if (o.path == '/auth/refresh') return jsonBody(200, _refreshOk());
        return jsonBody(401, {
          'error': {'code': 'UNAUTHORIZED', 'message': 'still no'},
        });
      });
      final api = ApiClient(tokens: tokens, baseUrl: 'http://x/v1', adapter: adapter);

      await expectLater(api.get('/me'), throwsA(isA<ApiException>().having((e) => e.status, 'status', 401)));
      expect(adapter.count('/me'), 2);
      expect(adapter.count('/auth/refresh'), 1);
    });

    test('skipAuth requests never trigger a refresh', () async {
      final tokens = await _store(access: 'at1', refresh: 'rt1');
      final adapter = FakeAdapter(
        (_) => jsonBody(401, {
          'error': {'code': 'INVALID_CREDENTIALS', 'message': 'no'},
        }),
      );
      final api = ApiClient(tokens: tokens, baseUrl: 'http://x/v1', adapter: adapter);

      await expectLater(
        api.post('/auth/login', auth: false),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'INVALID_CREDENTIALS')),
      );
      expect(adapter.count('/auth/refresh'), 0);
      expect(AuthInterceptor.skipAuthKey, 'skipAuth');
    });

    test('a token rotated by another request is reused without refreshing', () async {
      final tokens = await _store(access: 'at1', refresh: 'rt1');
      final gate = Completer<void>();
      final adapter = FakeAdapter((o) {
        if (o.path == '/auth/refresh') return jsonBody(200, _refreshOk());
        if (o.headers['Authorization'] == 'Bearer at2') return jsonBody(200, {'ok': true});
        return jsonBody(401, {
          'error': {'code': 'UNAUTHORIZED', 'message': 'expired'},
        });
      });
      final api = ApiClient(tokens: tokens, baseUrl: 'http://x/v1', adapter: adapter);
      await tokens.save(accessToken: 'at2', refreshToken: 'rt2');
      gate.complete();
      await gate.future;

      expect(await api.getJson('/me'), {'ok': true});
      expect(adapter.count('/auth/refresh'), 0);
    });
  });
}
