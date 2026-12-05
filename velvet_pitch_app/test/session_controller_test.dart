import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/network/api_exception.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/repositories/repositories.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';

class _FakeAuth implements AuthRepository {
  _FakeAuth({this.mfa = false});
  final bool mfa;
  int logoutCalls = 0;

  static const me = Me(id: 'u_9', kind: 'brand_member', name: 'Brand Owner', brandId: 'b_1', brandRole: 'owner');

  @override
  Future<LoginResult> login({required String email, required String password}) async => mfa
      ? const LoginResult(mfaToken: 'mfa-1')
      : const LoginResult(
          tokens: AuthTokens(accessToken: 'a1', refreshToken: 'r1', expiresIn: 900, user: me),
        );

  @override
  Future<AuthTokens> verifyMfa({required String mfaToken, required String code}) async =>
      const AuthTokens(accessToken: 'a2', refreshToken: 'r2', expiresIn: 900, user: me);

  @override
  Future<void> logout() async => logoutCalls++;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<SessionState> _settle(ProviderContainer c) async {
  final done = Completer<SessionState>();
  c.listen<SessionState>(sessionProvider, (_, next) {
    if (next.status != SessionStatus.unknown && !done.isCompleted) done.complete(next);
  }, fireImmediately: true);
  return done.future.timeout(const Duration(seconds: 10));
}

ProviderContainer _container({Map<String, String> stored = const {}, List<dynamic> overrides = const []}) {
  FlutterSecureStorage.setMockInitialValues(stored);
  final c = ProviderContainer(
    overrides: [useMockProvider.overrideWithValue(true), tokenStoreProvider.overrideWithValue(TokenStore()), ...overrides.cast()],
  );
  addTearDown(c.dispose);
  return c;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('starts unknown, settles to signedOut without tokens', () async {
    final c = _container();
    expect(c.read(sessionProvider).status, SessionStatus.unknown);
    final s = await _settle(c);
    expect(s.status, SessionStatus.signedOut);
    expect(s.isSignedIn, isFalse);
  });

  test('restores a creator session from a stored access token', () async {
    final c = _container(stored: {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'});
    final s = await _settle(c);
    expect(s.isSignedIn, isTrue);
    expect(s.isCreator, isTrue);
    expect(s.home, '/creator');
    expect(c.read(currentUserIdProvider), s.me!.id);
  });

  test('restores a brand session and routes home to /brand', () async {
    final c = _container(stored: {'auth.accessToken': 'mock-access-brand_member'});
    final s = await _settle(c);
    expect(s.isBrand, isTrue);
    expect(s.home, '/brand');
  });

  test('restore with a rejected token clears storage and signs out', () async {
    final c = _container(
      stored: {'auth.accessToken': 'stale', 'auth.refreshToken': 'stale-r'},
      overrides: [meRepositoryProvider.overrideWithValue(_Unauthorized())],
    );
    final s = await _settle(c);
    expect(s.status, SessionStatus.signedOut);
    final tokens = c.read(tokenStoreProvider);
    expect(await tokens.accessToken, isNull);
    expect(await tokens.refreshToken, isNull);
  });

  test('verifyOtp signs in, persists tokens and flags new users', () async {
    final c = _container();
    await _settle(c);
    final ctrl = c.read(sessionProvider.notifier);
    final otp = await ctrl.sendOtp(channel: 'whatsapp', identifier: '9876543210', purpose: 'signup', roleHint: 'creator');
    expect(otp.maskedTarget, contains('••'));
    final me = await ctrl.verifyOtp(otpId: otp.otpId, code: '123456');
    expect(me.isCreator, isTrue);
    final s = c.read(sessionProvider);
    expect(s.isSignedIn, isTrue);
    expect(s.isNewUser, isTrue);
    final tokens = c.read(tokenStoreProvider);
    expect(await tokens.accessToken, 'mock-access-creator');
    expect(await tokens.refreshToken, 'mock-refresh-creator');
    expect(await tokens.kind, 'creator');
  });

  test('verifyOtp rejects a bad code and stays signed out', () async {
    final c = _container();
    await _settle(c);
    final ctrl = c.read(sessionProvider.notifier);
    await expectLater(
      ctrl.verifyOtp(otpId: 'o', code: '000000'),
      throwsA(isA<ApiException>().having((e) => e.code, 'code', 'OTP_INVALID')),
    );
    expect(c.read(sessionProvider).isSignedIn, isFalse);
  });

  test('password login signs a brand member in', () async {
    final c = _container();
    await _settle(c);
    final mfa = await c.read(sessionProvider.notifier).loginWithPassword(email: 'a@b.in', password: 'secret123');
    expect(mfa, isNull);
    expect(c.read(sessionProvider).isBrand, isTrue);
  });

  test('password login with a short password fails', () async {
    final c = _container();
    await _settle(c);
    await expectLater(
      c.read(sessionProvider.notifier).loginWithPassword(email: 'a@b.in', password: '123'),
      throwsA(isA<ApiException>().having((e) => e.status, 'status', 401)),
    );
  });

  test('MFA challenge returns the token, then verifyMfa completes sign-in', () async {
    final c = _container(overrides: [authRepositoryProvider.overrideWithValue(_FakeAuth(mfa: true))]);
    await _settle(c);
    final ctrl = c.read(sessionProvider.notifier);
    final token = await ctrl.loginWithPassword(email: 'a@b.in', password: 'secret123');
    expect(token, 'mfa-1');
    expect(c.read(sessionProvider).isSignedIn, isFalse);
    await ctrl.verifyMfa(mfaToken: token!, code: '123456');
    expect(c.read(sessionProvider).isSignedIn, isTrue);
    expect(await c.read(tokenStoreProvider).accessToken, 'a2');
  });

  test('logout clears tokens, calls the API and signs out', () async {
    final auth = _FakeAuth();
    final c = _container(overrides: [authRepositoryProvider.overrideWithValue(auth)]);
    await _settle(c);
    final ctrl = c.read(sessionProvider.notifier);
    await ctrl.loginWithPassword(email: 'a@b.in', password: 'secret123');
    expect(c.read(sessionProvider).isSignedIn, isTrue);
    await ctrl.logout();
    expect(auth.logoutCalls, 1);
    expect(c.read(sessionProvider).status, SessionStatus.signedOut);
    expect(await c.read(tokenStoreProvider).accessToken, isNull);
  });

  test('expired() drops a signed-in session', () async {
    final c = _container();
    await _settle(c);
    final ctrl = c.read(sessionProvider.notifier);
    await ctrl.loginWithPassword(email: 'a@b.in', password: 'secret123');
    ctrl.expired();
    expect(c.read(sessionProvider).status, SessionStatus.signedOut);
  });
}

class _Unauthorized implements MeRepository {
  @override
  Future<Me> me() async => throw const ApiException(status: 401, code: ApiException.unauthorized, message: 'no');

  @override
  Future<void> registerDevice({required String token, required String platform}) async {}
}
