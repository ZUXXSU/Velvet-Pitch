import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/splash/velvet_splash.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/router/app_router.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

import 'support/harness.dart';

class _BootApp extends ConsumerWidget {
  const _BootApp({required this.brightness});
  final Brightness brightness;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp.router(theme: velvetTheme(brightness), routerConfig: ref.watch(routerProvider));
  }
}

Future<void> _boot(WidgetTester tester, {Map<String, String> stored = const {}, Brightness brightness = Brightness.light}) async {
  tester.view.physicalSize = const Size(1170, 3600);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  FlutterSecureStorage.setMockInitialValues(stored);
  mockImageCachePlugins();
  await tester.runAsync(() => MockDb.I.ready);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [useMockProvider.overrideWithValue(true), tokenStoreProvider.overrideWithValue(TokenStore())],
      child: _BootApp(brightness: brightness),
    ),
  );
}

Future<void> _settle(WidgetTester tester, {int steps = 40}) async {
  for (var i = 0; i < steps; i++) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
    await tester.pump(const Duration(milliseconds: 150));
  }
}

void main() {
  testWidgets('app boots in mock mode: splash then unified sign in', (tester) async {
    await _boot(tester);
    expect(find.byType(VelvetSplashAnimation), findsOneWidget);
    await _settle(tester);
    expect(find.byKey(const ValueKey('signin-submit')), findsOneWidget);
    expect(find.text('Create account'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('sign in renders in dark mode', (tester) async {
    await _boot(tester, brightness: Brightness.dark);
    await _settle(tester);
    expect(find.byKey(const ValueKey('signin-submit')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('create account opens the role cards and the creator card opens creator sign up', (tester) async {
    await _boot(tester);
    await _settle(tester);
    await tester.tap(find.text('Create account'));
    await _settle(tester, steps: 12);
    expect(find.text("I'm a creator"), findsOneWidget);
    await tester.tap(find.text("I'm a creator"));
    await _settle(tester, steps: 12);
    expect(find.text("I'm a creator"), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the brand card opens brand sign up', (tester) async {
    await _boot(tester);
    await _settle(tester);
    await tester.tap(find.text('Create account'));
    await _settle(tester, steps: 12);
    await tester.ensureVisible(find.text("I'm a brand"));
    await tester.pump();
    await tester.tap(find.text("I'm a brand"));
    await _settle(tester, steps: 12);
    expect(find.text("I'm a brand"), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a stored creator session skips sign in', (tester) async {
    await _boot(tester, stored: {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'});
    await _settle(tester);
    expect(find.text("I'm a creator"), findsNothing);
    expect(find.text("I'm a brand"), findsNothing);
    expect(find.byType(FloatingPillNav), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a stored brand session lands on the brand shell', (tester) async {
    await _boot(tester, stored: {'auth.accessToken': 'mock-access-brand_member', 'auth.refreshToken': 'mock-refresh-brand_member'});
    await _settle(tester);
    expect(find.text("I'm a creator"), findsNothing);
    expect(find.byType(FloatingPillNav), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  test('mock mode is opt-in: defaults to the real API', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    expect(container.read(useMockProvider), isFalse);
  });
}
