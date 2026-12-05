import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../config/env.dart';

class ErrorReporter {
  ErrorReporter._();

  static final _dio = Dio(BaseOptions(baseUrl: Env.apiBaseUrl, connectTimeout: const Duration(seconds: 10), contentType: Headers.jsonContentType));
  static final _sent = <DateTime>[];
  static final _recent = <String>{};
  static const release = String.fromEnvironment('APP_RELEASE', defaultValue: '0.1.0');
  static String? currentRoute;

  static final _scrubbers = <RegExp, String>{
    RegExp(r'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}'): '[jwt]',
    RegExp(r'bearer\s+[A-Za-z0-9._~+/=-]+', caseSensitive: false): 'Bearer [token]',
    RegExp(r'[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', caseSensitive: false): '[email]',
    RegExp(r'(?:\+?\d[\s-]?){10,14}'): '[phone]',
  };

  static String scrub(String s) => _scrubbers.entries.fold(s, (acc, e) => acc.replaceAll(e.key, e.value));

  static String _clip(String s, int max) => s.length > max ? s.substring(0, max) : s;

  static void install() {
    final previous = FlutterError.onError;
    FlutterError.onError = (details) {
      previous?.call(details);
      report(details.exception, details.stack, context: {'library': details.library ?? ''});
    };
    final prevPlatform = PlatformDispatcher.instance.onError;
    PlatformDispatcher.instance.onError = (error, stack) {
      report(error, stack);
      return prevPlatform?.call(error, stack) ?? true;
    };
  }

  static void runGuarded(void Function() body) {
    runZonedGuarded(body, (error, stack) => report(error, stack, context: {'source': 'zone'}));
  }

  static Future<void> report(Object error, StackTrace? stack, {Map<String, Object?> context = const {}}) async {
    if (Env.useMock) return;
    final message = scrub(error.toString());
    final head = message.length > 200 ? message.substring(0, 200) : message;
    final now = DateTime.now();
    _sent.removeWhere((t) => now.difference(t) > const Duration(minutes: 1));
    if (_sent.length >= 10 || _recent.contains(head)) return;
    _sent.add(now);
    _recent.add(head);
    if (_recent.length > 50) _recent.remove(_recent.first);
    try {
      await _dio.post<dynamic>(
        '/telemetry/errors',
        data: {
          'platform': 'flutter',
          'message': _clip(message, 2000),
          if (stack != null) 'stack': _clip(scrub(stack.toString()), 16000),
          if (currentRoute != null) 'url': currentRoute,
          'release': release,
          'context': {...context, 'os': defaultTargetPlatform.name, 'env': Env.appEnv},
        },
      );
    } catch (_) {}
  }
}
