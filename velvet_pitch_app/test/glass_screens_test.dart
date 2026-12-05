import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/router/app_router.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

import 'support/harness.dart';

class _App extends ConsumerWidget {
  const _App({required this.brightness});
  final Brightness brightness;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = velvetTheme(brightness);
    return MaterialApp.router(theme: theme, routerConfig: ref.watch(routerProvider));
  }
}

Future<void> _boot(WidgetTester tester, double width, Brightness brightness, Map<String, String> stored) async {
  tester.view.physicalSize = Size(width * 3, 844 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  FlutterSecureStorage.setMockInitialValues(stored);
  mockImageCachePlugins();
  await tester.runAsync(() => MockDb.I.ready);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [useMockProvider.overrideWithValue(true), tokenStoreProvider.overrideWithValue(TokenStore())],
      child: _App(brightness: brightness),
    ),
  );
}

Future<void> _settle(WidgetTester tester, {int steps = 30}) async {
  for (var i = 0; i < steps; i++) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
    await tester.pump(const Duration(milliseconds: 150));
  }
}

int _blurLayers(WidgetTester tester) => find.byType(BackdropFilter).hitTestable().evaluate().length;

Future<void> _visitTabs(WidgetTester tester, String role, double width, Brightness brightness) async {
  final nav = find.byType(FloatingPillNav);
  expect(nav, findsOneWidget);
  final items = tester.widget<FloatingPillNav>(nav).items;
  for (var i = 0; i < items.length; i++) {
    await tester.tap(find.descendant(of: nav, matching: find.byIcon(items[i].icon)));
    await _settle(tester, steps: 12);
    final label = '$role/${items[i].label} @${width.toInt()} ${brightness.name}';
    final ex = tester.takeException();
    expect(ex, isNull, reason: '$label ${ex is FlutterError ? ex.toStringDeep() : ''}');
    expect(_blurLayers(tester), lessThanOrEqualTo(VelvetGlass.maxBlurLayersPerScreen), reason: label);
  }
}

void main() {
  const creator = {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'};
  const brand = {'auth.accessToken': 'mock-access-brand_member', 'auth.refreshToken': 'mock-refresh-brand_member'};

  for (final width in [320.0, 360.0, 390.0]) {
    for (final brightness in Brightness.values) {
      testWidgets('creator tabs: no overflow, ≤6 blur layers @${width.toInt()} ${brightness.name}', (tester) async {
        await _boot(tester, width, brightness, creator);
        await _settle(tester);
        await _visitTabs(tester, 'creator', width, brightness);
      });

      testWidgets('brand tabs: no overflow, ≤6 blur layers @${width.toInt()} ${brightness.name}', (tester) async {
        await _boot(tester, width, brightness, brand);
        await _settle(tester);
        await _visitTabs(tester, 'brand', width, brightness);
      });

      testWidgets('sign in: no overflow @${width.toInt()} ${brightness.name}', (tester) async {
        await _boot(tester, width, brightness, const {});
        await _settle(tester, steps: 40);
        expect(find.byKey(const ValueKey('signin-submit')), findsOneWidget);
        expect(tester.takeException(), isNull);
        expect(_blurLayers(tester), lessThanOrEqualTo(VelvetGlass.maxBlurLayersPerScreen));
      });
    }
  }
}
