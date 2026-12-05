import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../config/env.dart';

abstract final class GoogleAuth {
  static Future<void>? _init;

  static bool get configured => Env.useMock || Env.googleServerClientId.isNotEmpty;

  static bool get _isIos => !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

  static Future<void> _ensureInitialized() => _init ??= GoogleSignIn.instance
      .initialize(
        clientId: _isIos && Env.googleIosClientId.isNotEmpty ? Env.googleIosClientId : null,
        serverClientId: Env.googleServerClientId,
      )
      .catchError((Object e) {
        _init = null;
        throw e;
      });

  static Future<String?> idToken() async {
    await _ensureInitialized();
    final GoogleSignInAccount account;
    try {
      account = await GoogleSignIn.instance.authenticate(scopeHint: const ['email', 'profile']);
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled || e.code == GoogleSignInExceptionCode.interrupted) return null;
      rethrow;
    }
    final token = account.authentication.idToken;
    if (token == null || token.isEmpty) throw StateError('Google did not return an ID token');
    return token;
  }

  static Future<void> signOut() async {
    if (_init == null) return;
    try {
      await GoogleSignIn.instance.signOut();
    } catch (_) {}
  }
}
