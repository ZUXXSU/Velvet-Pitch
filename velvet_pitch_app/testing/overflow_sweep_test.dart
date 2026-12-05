@Tags(['overflow'])
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';
import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_pages_repositories.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_store_repository.dart';
import 'package:velvet_pitch_app/core/router/app_router.dart';
import 'package:velvet_pitch_app/core/router/routes.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';
import 'package:velvet_pitch_app/shared/auth/otp_args.dart';
import 'package:velvet_pitch_app/shared/settings/app_settings.dart';
import 'package:velvet_pitch_app/shared/settings/app_settings_scope.dart';

import '../test/support/harness.dart';

const _widths = [320.0, 360.0, 390.0, 430.0];
const _scales = [1.0, 1.3];
const _creator = {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'};
const _brand = {'auth.accessToken': 'mock-access-brand_member', 'auth.refreshToken': 'mock-refresh-brand_member'};

typedef _Stop = ({String path, Object? extra});

class _SweepApp extends ConsumerWidget {
  const _SweepApp({required this.settings, required this.brightness, required this.scale});

  final AppSettings settings;
  final Brightness brightness;
  final double scale;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AppSettingsScope(
      settings: settings,
      child: MaterialApp.router(
        theme: velvetTheme(Brightness.light),
        darkTheme: velvetTheme(Brightness.dark),
        themeMode: brightness == Brightness.dark ? ThemeMode.dark : ThemeMode.light,
        routerConfig: ref.watch(routerProvider),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(scale)),
          child: child!,
        ),
      ),
    );
  }
}

List<_Stop> _guestStops() => [
  (path: '/', extra: null),
  (path: '/signup', extra: null),
  (path: '/creator/signup', extra: null),
  (path: '/brand/signup', extra: null),
  (path: '/brand/invite?token=abc', extra: null),
  (path: '/settings/appearance', extra: null),
  (path: '/pricing', extra: null),
  (path: '/legal/terms', extra: null),
  (path: '/legal/privacy', extra: null),
  (
    path: '/otp',
    extra: const OtpArgs(
      sent: OtpSent(otpId: 'o', maskedTarget: 'm***@gmail.com', channel: 'email', resendAfterSec: 30, expiresInSec: 300),
      identifier: 'me@gmail.com',
      roleHint: 'creator',
    ),
  ),
];

List<_Stop> _creatorStops() {
  final db = MockDb.I;
  final campaign = db.campaigns.keys.first;
  final app = db.applications.values.firstWhere((a) => a.creator?.id == db.creatorId, orElse: () => db.applications.values.first).id;
  final items = db.portfolio[db.creatorId] ?? const <PortfolioItem>[];
  return [
    for (var t = 0; t < 5; t++) (path: '/creator?tab=$t', extra: null),
    (path: '/creator/campaigns/$campaign', extra: null),
    (path: '/creator/applications/$app', extra: null),
    (path: '/creator/applications/$app/submit', extra: null),
    (path: '/creator/applications/$app/tracking', extra: null),
    for (final p in ['credits', 'payouts', 'kyc', 'hashtags', 'profile/edit', 'socials', 'invoices', 'rate-card', 'portfolio', 'settings'])
      (path: '/creator/$p', extra: null),
    if (items.isNotEmpty) (path: '/creator/portfolio/item', extra: items.first),
    (path: '/search', extra: null),
    (path: '/search?q=beauty', extra: null),
    (path: '/pages/velvet-collective', extra: null),
    (path: '/settings/appearance', extra: null),
    (path: '/notifications', extra: null),
    (path: '/account-status', extra: null),
    (path: '/plans', extra: null),
    (path: '/gems', extra: null),
    (path: '/wallet', extra: null),
    (path: '/rewards', extra: null),
    (path: '/referrals', extra: null),
    (path: '/boosts', extra: null),
    (path: '/boosts/new?kind=campaign_boost&targetId=$campaign&name=Glow', extra: null),
    for (final p in ['/store', '/store/credits', '/store/subscription', '/store/orders', '/leaderboard'])
      (path: p, extra: null),
    if (db.creators.isNotEmpty) (path: Routes.creatorPublic(db.creators.values.first.handle), extra: null),
  ];
}

List<_Stop> _brandStops() {
  final db = MockDb.I;
  final campaign = db.campaigns.values.firstWhere((c) => c.brand.id == db.brandId, orElse: () => db.campaigns.values.first).id;
  final app = db.applications.values.firstWhere((a) => a.campaign.id == campaign, orElse: () => db.applications.values.first).id;
  final page = MockPagesStore.I.pages.isEmpty ? null : MockPagesStore.I.pages.values.first.id;
  return [
    for (var t = 0; t < 4; t++) (path: '/brand?tab=$t', extra: null),
    (path: '/brand/campaigns/new', extra: null),
    (path: '/brand/campaigns/$campaign', extra: null),
    (path: '/brand/applications/$app', extra: null),
    for (final p in ['team', 'team/invite', 'billing', 'settings', 'pages', 'pages/new', 'pages/requests'])
      (path: '/brand/$p', extra: null),
    if (page != null) (path: '/brand/pages/$page', extra: null),
    (path: '/plans', extra: null),
    (path: '/gems', extra: null),
    (path: '/wallet', extra: null),
    (path: '/boosts', extra: null),
    (path: '/store', extra: null),
  ];
}

String _where(FlutterErrorDetails d) {
  final text = d.toString();
  final m = RegExp(r'file://[^ )\n]*/lib/([^ )\n]+)').firstMatch(text);
  return m?.group(1) ?? d.library ?? '?';
}

Future<void> _settle(WidgetTester tester, {int steps = 14}) async {
  for (var i = 0; i < steps; i++) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 15)));
    await tester.pump(const Duration(milliseconds: 150));
  }
}

Future<void> _sweep(
  WidgetTester tester, {
  required Map<String, String> stored,
  required List<_Stop> Function() stops,
  required double width,
  required Brightness brightness,
  required double scale,
}) async {
  tester.view.physicalSize = Size(width * 3, 2532);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  FlutterSecureStorage.setMockInitialValues(stored);
  mockImageCachePlugins();
  MockPagesStore.I.reset();
  MockStoreState.I.reset();
  await tester.runAsync(() => MockDb.I.ready);
  SharedPreferencesAsyncPlatform.instance = InMemorySharedPreferencesAsync.empty();
  final settings = (await tester.runAsync(AppSettings.load))!;
  final container = ProviderContainer(
    overrides: [useMockProvider.overrideWithValue(true), tokenStoreProvider.overrideWithValue(TokenStore())],
  );
  addTearDown(container.dispose);

  final errors = <String>[];
  var current = 'boot';
  final original = FlutterError.onError;
  FlutterError.onError = (d) {
    if (!d.exceptionAsString().contains('overflowed')) {
      original?.call(d);
      return;
    }
    errors.add('$current -> ${d.exceptionAsString().split('\n').first} @ ${_where(d)}');
  };
  try {
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: _SweepApp(settings: settings, brightness: brightness, scale: scale),
      ),
    );
    await _settle(tester, steps: 40);
    for (final stop in stops()) {
      current = stop.path;
      container.read(routerProvider).go(stop.path, extra: stop.extra);
      await _settle(tester);
      final ex = tester.takeException();
      if (ex != null && '$ex'.contains('overflowed')) errors.add('$current -> $ex');
    }
    await tester.pumpWidget(const SizedBox());
    await _settle(tester, steps: 2);
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 300)));
    tester.takeException();
  } finally {
    FlutterError.onError = original;
  }
  expect(errors.toSet().toList(), isEmpty);
}

void main() {
  setUp(() => GoogleFonts.config.allowRuntimeFetching = false);
  TestWidgetsFlutterBinding.ensureInitialized();

  final sessions = <String, (Map<String, String>, List<_Stop> Function())>{
    'guest': (const {}, _guestStops),
    'creator': (_creator, _creatorStops),
    'brand': (_brand, _brandStops),
  };

  for (final s in sessions.entries) {
    for (final w in _widths) {
      for (final b in Brightness.values) {
        for (final scale in _scales) {
          testWidgets('${s.key} ${w.toInt()} ${b.name} x$scale', (tester) async {
            await _sweep(tester, stored: s.value.$1, stops: s.value.$2, width: w, brightness: b, scale: scale);
          });
        }
      }
    }
  }
}
