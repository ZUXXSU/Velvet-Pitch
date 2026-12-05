import 'package:flutter/foundation.dart';

abstract final class Env {
  static const String appEnv = String.fromEnvironment('APP_ENV', defaultValue: 'dev');

  static const String _apiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://localhost:8090');

  static String get apiBaseUrl => _withV1(_platformHost(_apiBaseUrl));

  static const String _webBaseUrl = String.fromEnvironment('WEB_BASE_URL', defaultValue: 'http://localhost:8090');

  static String get webBaseUrl => _strip(_platformHost(_webBaseUrl));

  static const bool _keepLocalhost = bool.fromEnvironment('API_KEEP_LOCALHOST', defaultValue: false);

  static const bool useMock = bool.fromEnvironment('USE_MOCK', defaultValue: false);

  static const String sentryDsn = String.fromEnvironment('SENTRY_DSN', defaultValue: '');

  static const String googleServerClientId = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID', defaultValue: '');

  static const String googleIosClientId = String.fromEnvironment('GOOGLE_IOS_CLIENT_ID', defaultValue: '');

  static bool get isProd => appEnv == 'prod';

  static const String deepLinkScheme = 'velvetpitch';
  static const String appLinkHost = 'app.velvetpitch.in';

  static String _platformHost(String url) {
    if (_keepLocalhost || kIsWeb || defaultTargetPlatform != TargetPlatform.android) return url;
    final uri = Uri.tryParse(url);
    if (uri == null || !(uri.host == 'localhost' || uri.host == '127.0.0.1')) return url;
    return uri.replace(host: '10.0.2.2').toString();
  }

  static String _strip(String url) => url.endsWith('/') ? url.substring(0, url.length - 1) : url;

  static String _withV1(String url) {
    final u = _strip(url);
    return u.endsWith('/v1') ? u : '$u/v1';
  }
}
