import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../providers/providers.dart';
import '../router/app_router.dart';

final scaffoldMessengerKey = GlobalKey<ScaffoldMessengerState>();

@pragma('vm:entry-point')
Future<void> firebaseBackgroundHandler(RemoteMessage message) async {
  try {
    await Firebase.initializeApp();
  } catch (_) {}
}

enum PushPermission { authorized, denied, undetermined, unavailable }

class PushService {
  PushService(this._ref);
  final Ref _ref;

  static const _channel = MethodChannel('velvet/push');
  static const _declinedKey = 'push.softPromptDeclinedAt';
  static const _cooldown = Duration(days: 30);

  bool _firebase = false;
  bool _native = false;
  bool _prompting = false;
  String? _registeredFor;
  String? _nativeToken;
  final List<StreamSubscription<dynamic>> _subs = [];

  bool get available => _firebase || _native;

  static Future<bool> initFirebase() async {
    if (kIsWeb) return false;
    try {
      if (Firebase.apps.isEmpty) await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(firebaseBackgroundHandler);
      return true;
    } catch (e) {
      debugPrint('[push] Firebase not configured: $e');
      return false;
    }
  }

  Future<void> start() async {
    _firebase = Firebase.apps.isNotEmpty;
    if (_firebase) {
      final fm = FirebaseMessaging.instance;
      try {
        await fm.setForegroundNotificationPresentationOptions(alert: true, badge: true, sound: true);
      } catch (_) {}
      _subs.add(FirebaseMessaging.onMessage.listen(_onForeground));
      _subs.add(FirebaseMessaging.onMessageOpenedApp.listen((m) => _openLink(m.data['deepLink']?.toString())));
      _subs.add(fm.onRegistered.listen((t) => _register('fcm', t, force: true)));
      try {
        final initial = await fm.getInitialMessage();
        if (initial != null) _openLink(initial.data['deepLink']?.toString());
      } catch (_) {}
      return;
    }
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.iOS) return;
    _channel.setMethodCallHandler(_onNative);
    try {
      final initial = await _channel.invokeMethod<dynamic>('initialTap');
      _native = true;
      if (initial is Map) _openLink(initial['deepLink']?.toString());
    } catch (e) {
      debugPrint('[push] native APNs channel unavailable: $e');
    }
  }

  Future<dynamic> _onNative(MethodCall call) async {
    switch (call.method) {
      case 'onToken':
        final t = call.arguments?.toString();
        if (t != null && t.isNotEmpty) {
          _nativeToken = t;
          await _register('apns', t, force: true);
        }
      case 'onTap':
        final a = call.arguments;
        if (a is Map) _openLink(a['deepLink']?.toString());
      case 'onForeground':
        final a = call.arguments;
        if (a is Map) _showBanner(a['title']?.toString(), a['body']?.toString(), a['deepLink']?.toString());
    }
    return null;
  }

  void onSession(SessionState next) {
    if (next.isSignedIn && _registeredFor != next.me!.id) unawaited(_registerIfAuthorized());
    if (!next.isSignedIn) _registeredFor = null;
  }

  Future<PushPermission> permission() async {
    try {
      if (_firebase) {
        final s = await FirebaseMessaging.instance.getNotificationSettings();
        return switch (s.authorizationStatus) {
          AuthorizationStatus.authorized || AuthorizationStatus.provisional => PushPermission.authorized,
          AuthorizationStatus.denied => PushPermission.denied,
          _ => PushPermission.undetermined,
        };
      }
      if (_native) {
        final s = await _channel.invokeMethod<String>('status');
        return switch (s) {
          'authorized' => PushPermission.authorized,
          'denied' => PushPermission.denied,
          _ => PushPermission.undetermined,
        };
      }
    } catch (_) {}
    return PushPermission.unavailable;
  }

  Future<void> _registerIfAuthorized() async {
    if (await permission() != PushPermission.authorized) return;
    await _requestAndRegister();
  }

  Future<bool> _requestAndRegister() async {
    try {
      if (_firebase) {
        final s = await FirebaseMessaging.instance.requestPermission();
        if (s.authorizationStatus == AuthorizationStatus.denied) return false;
        await FirebaseMessaging.instance.register();
        return true;
      }
      if (_native) {
        final ok = await _channel.invokeMethod<bool>('request') ?? false;
        if (ok && _nativeToken != null) await _register('apns', _nativeToken!, force: true);
        return ok;
      }
    } catch (e) {
      debugPrint('[push] permission/registration failed: $e');
    }
    return false;
  }

  Future<void> maybePromptAfterAction(BuildContext context) async {
    if (!available || _prompting) return;
    final status = await permission();
    if (status == PushPermission.authorized) {
      await _registerIfAuthorized();
      return;
    }
    if (status != PushPermission.undetermined) return;
    final prefs = await SharedPreferences.getInstance();
    final declined = prefs.getInt(_declinedKey);
    if (declined != null && DateTime.now().difference(DateTime.fromMillisecondsSinceEpoch(declined)) < _cooldown) return;
    if (!context.mounted) return;
    _prompting = true;
    try {
      final allow = await showModalBottomSheet<bool>(
        context: context,
        backgroundColor: Colors.transparent,
        isScrollControlled: true,
        builder: (_) => const _SoftPromptSheet(),
      );
      if (allow == true) {
        await _requestAndRegister();
      } else {
        await prefs.setInt(_declinedKey, DateTime.now().millisecondsSinceEpoch);
      }
    } finally {
      _prompting = false;
    }
  }

  Future<void> _register(String provider, String token, {bool force = false}) async {
    final s = _ref.read(sessionProvider);
    if (!s.isSignedIn) return;
    if (!force && _registeredFor == s.me!.id) return;
    final platform = switch (defaultTargetPlatform) {
      TargetPlatform.iOS => 'ios',
      TargetPlatform.android => 'android',
      _ => 'web',
    };
    try {
      await _ref.read(growthPushRepositoryProvider).registerDevice(provider: provider, platform: platform, token: token);
      _registeredFor = s.me!.id;
      _ref.invalidate(pushDevicesProvider);
    } catch (e) {
      debugPrint('[push] POST push/devices failed: $e');
    }
  }

  void _onForeground(RemoteMessage m) {
    final n = m.notification;
    _showBanner(n?.title ?? m.data['title']?.toString(), n?.body ?? m.data['body']?.toString(), m.data['deepLink']?.toString());
  }

  void _showBanner(String? title, String? body, String? link) {
    _ref.invalidate(notificationsProvider);
    if (title == null && body == null) return;
    scaffoldMessengerKey.currentState?.showSnackBar(
      SnackBar(
        content: Text([title, body].whereType<String>().join(' — ')),
        duration: const Duration(seconds: 5),
        action: link == null ? null : SnackBarAction(label: 'View', onPressed: () => _openLink(link)),
      ),
    );
  }

  void _openLink(String? link) {
    _ref.invalidate(notificationsProvider);
    if (link == null || link.isEmpty) return;
    final uri = Uri.tryParse(link);
    if (uri == null) return;
    final path = uri.path.isEmpty ? '/' : uri.path;
    final target = uri.hasQuery ? '$path?${uri.query}' : path;
    _ref.read(routerProvider).push(target);
  }

  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
  }
}

class _SoftPromptSheet extends StatelessWidget {
  const _SoftPromptSheet();

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return SafeArea(
      child: StaggerIn(
        child: GlassCard(
          key: const ValueKey('push-soft-prompt'),
          margin: const EdgeInsets.all(16),
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Icon(LucideIcons.bellRing, size: 40, color: b.primary),
              const SizedBox(height: 12),
              Text('Never miss a reply', style: tt.titleLarge, textAlign: TextAlign.center),
              const SizedBox(height: 6),
              Text(
                'Get notified when brands shortlist you, message you or pay out. You can fine-tune categories and quiet hours anytime.',
                style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 16),
              PillButton(label: 'Turn on notifications', trailingIcon: LucideIcons.bell, onPressed: () => Navigator.of(context).pop(true)),
              const SizedBox(height: 8),
              TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Not now')),
            ],
          ),
        ),
      ),
    );
  }
}

final pushServiceProvider = Provider<PushService>((ref) {
  final s = PushService(ref);
  ref.onDispose(s.dispose);
  return s;
});
