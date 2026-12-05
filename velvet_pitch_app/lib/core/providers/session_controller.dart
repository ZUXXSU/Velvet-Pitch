import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/google_auth.dart';
import '../config/env.dart';
import '../models/models.dart';
import '../network/api_exception.dart';
import '../repositories/repositories.dart';
import 'repository_providers.dart';

enum SessionStatus { unknown, signedOut, signedIn }

class SessionState {
  final SessionStatus status;
  final Me? me;
  final bool isNewUser;
  final AppSession? session;
  final String? activeRole;
  const SessionState._(this.status, this.me, this.isNewUser, [this.session, this.activeRole]);

  const SessionState.unknown() : this._(SessionStatus.unknown, null, false);
  const SessionState.signedOut() : this._(SessionStatus.signedOut, null, false);
  const SessionState.signedIn(Me me, {bool isNewUser = false, AppSession? session, String? activeRole})
    : this._(SessionStatus.signedIn, me, isNewUser, session, activeRole);

  bool get isSignedIn => status == SessionStatus.signedIn && me != null;
  String get role => activeRole ?? (me?.isBrand ?? false ? 'brand' : 'creator');
  bool get isCreator => isSignedIn && role == 'creator';
  bool get isBrand => isSignedIn && role == 'brand';
  bool get needsRoleChoice => isSignedIn && activeRole == null && (session?.needsChoice ?? false);
  bool get canSwitchRole => session?.needsChoice ?? false;

  String get home => needsRoleChoice ? '/choose' : (isBrand ? '/brand' : '/creator');

  SessionState withRole(String? r) => SessionState._(status, me, isNewUser, session, r);
}

String? roleFor(AppSession? s, Me me, String? stored) {
  if (s == null) return me.isBrand ? 'brand' : 'creator';
  if (!s.needsChoice) return s.hasBrand && !s.hasCreator ? 'brand' : 'creator';
  if (stored == 'creator' || stored == 'brand') return stored;
  return null;
}

class SessionController extends Notifier<SessionState> {
  @override
  SessionState build() {
    Future.microtask(restore);
    return const SessionState.unknown();
  }

  bool _restoring = false;

  Future<void> restore() async {
    if (_restoring) return;
    _restoring = true;
    final minSplash = Future<void>.delayed(const Duration(milliseconds: 1100));
    final tokens = ref.read(tokenStoreProvider);
    SessionState next = const SessionState.signedOut();
    try {
      final at = await tokens.accessToken;
      if (at != null && at.isNotEmpty) {
        final me = await ref.read(meRepositoryProvider).me();
        final session = await _session();
        next = SessionState.signedIn(me, session: session, activeRole: roleFor(session, me, await tokens.kind));
      }
    } on ApiException catch (e) {
      if (e.isUnauthorized) await tokens.clear();
    } catch (_) {}
    await minSplash;
    _restoring = false;
    state = next;
  }

  AuthRepository get _auth => ref.read(authRepositoryProvider);

  Future<OtpSent> sendOtp({required String channel, required String identifier, String purpose = 'login', String? roleHint}) =>
      _auth.sendOtp(channel: channel, identifier: identifier, purpose: purpose, roleHint: roleHint);

  Future<OtpSent> signupCreator(CreatorSignup body) => _auth.signupCreator(body);
  Future<OtpSent> signupBrand(BrandSignup body) => _auth.signupBrand(body);

  Future<Me> verifyOtp({required String otpId, required String code}) async => _complete(await _auth.verifyOtp(otpId: otpId, code: code));

  Future<String?> loginWithPassword({required String email, required String password}) async {
    final res = await _auth.login(email: email, password: password);
    if (res.mfaRequired) return res.mfaToken;
    await _complete(res.tokens!);
    return null;
  }

  Future<InviteAcceptResult> acceptInvite({required String token, String? name, String? phone}) =>
      _auth.acceptInvite(token: token, name: name, phone: phone);

  Future<String?> setPasswordWithToken({required String token, required String password}) async {
    final res = await _auth.setPassword(token: token, password: password);
    if (res.mfaRequired) return res.mfaToken;
    await _complete(res.tokens!);
    return null;
  }

  Future<Me> verifyMfa({required String mfaToken, required String code}) async =>
      _complete(await _auth.verifyMfa(mfaToken: mfaToken, code: code));

  Future<Me?> signInWithGoogle({String roleHint = 'creator'}) async {
    final idToken = Env.useMock ? '$roleHint-mock-google' : await GoogleAuth.idToken();
    if (idToken == null) return null;
    final res = await _auth.google(idToken);
    if (res.mfaRequired) throw MfaRequiredException(res.mfaToken!);
    return _complete(res.tokens!);
  }

  Future<void> forgotPassword(String email) => _auth.forgotPassword(email);

  Future<AppSession?> _session() async {
    try {
      return await ref.read(sessionRepositoryProvider).session();
    } on ApiException catch (e) {
      if (e.isUnauthorized) rethrow;
      return null;
    } catch (_) {
      return null;
    }
  }

  Future<Me> _complete(AuthTokens t, {String? role}) async {
    final tokens = ref.read(tokenStoreProvider);
    await tokens.save(accessToken: t.accessToken, refreshToken: t.refreshToken, kind: role);
    final session = await _session();
    final active = role ?? roleFor(session, t.user, null);
    if (role == null && active != null) await tokens.save(accessToken: t.accessToken, refreshToken: t.refreshToken, kind: active);
    state = SessionState.signedIn(t.user, isNewUser: t.isNewUser, session: session, activeRole: active);
    return t.user;
  }

  Future<void> chooseRole(String role, {String? brandId}) async {
    if (!state.isSignedIn) return;
    final current = state.session?.activeBrand;
    if (role == 'brand' && brandId != null && brandId != current?.brandId) {
      await _complete(await ref.read(sessionRepositoryProvider).switchBrand(brandId), role: 'brand');
      return;
    }
    final at = await ref.read(tokenStoreProvider).accessToken;
    final rt = await ref.read(tokenStoreProvider).refreshToken;
    if (at != null && rt != null) await ref.read(tokenStoreProvider).save(accessToken: at, refreshToken: rt, kind: role);
    state = state.withRole(role);
  }

  void clearRole() {
    if (state.canSwitchRole) state = state.withRole(null);
  }

  Future<void> refreshMe() async {
    if (!state.isSignedIn) return;
    try {
      final me = await ref.read(meRepositoryProvider).me();
      final session = await _session() ?? state.session;
      state = SessionState.signedIn(
        me,
        isNewUser: state.isNewUser,
        session: session,
        activeRole: state.activeRole ?? roleFor(session, me, null),
      );
    } catch (_) {}
  }

  Future<void> logout() async {
    try {
      await ref.read(authRepositoryProvider).logout();
    } catch (_) {}
    await GoogleAuth.signOut();
    await ref.read(tokenStoreProvider).clear();
    state = const SessionState.signedOut();
  }

  void expired() {
    if (state.status != SessionStatus.signedOut) state = const SessionState.signedOut();
  }
}

final sessionProvider = NotifierProvider<SessionController, SessionState>(SessionController.new);

final currentUserIdProvider = Provider<String?>((ref) => ref.watch(sessionProvider.select((s) => s.me?.id)));

class MfaRequiredException implements Exception {
  const MfaRequiredException(this.mfaToken);
  final String mfaToken;
}
