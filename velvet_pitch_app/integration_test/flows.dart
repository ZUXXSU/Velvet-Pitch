import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_pages_repositories.dart';
import 'package:velvet_pitch_app/core/router/app_router.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';
import 'package:velvet_pitch_app/creator/screens/brand_page_screen.dart';
import 'package:velvet_pitch_app/shared/auth/sign_in_screen.dart';
import 'package:velvet_pitch_app/shared/theme/theme_catalog.dart';
import 'package:velvet_pitch_app/shared/widgets/feed_card.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

class FlowApp extends ConsumerWidget {
  const FlowApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final spec = ThemeCatalog.of(ThemeCatalog.defaultId);
    return MaterialApp.router(
      theme: ThemeData(useMaterial3: true, colorScheme: spec.scheme(Brightness.light), extensions: [spec.tokens(Brightness.light)]),
      routerConfig: ref.watch(routerProvider),
    );
  }
}

void _mockPlugins() {
  final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  final dir = Directory.systemTemp.createTempSync('velvet_flow_');
  messenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), (call) async => dir.path);
  messenger.setMockMethodCallHandler(const MethodChannel('com.tekartik.sqflite'), (call) async {
    switch (call.method) {
      case 'getDatabasesPath':
        return dir.path;
      case 'openDatabase':
      case 'insert':
        return 1;
      case 'query':
        return {'columns': <String>[], 'rows': <List<Object?>>[]};
      case 'update':
      case 'delete':
        return 0;
      default:
        return null;
    }
  });
}

Future<void> bootFlowApp(WidgetTester tester, {Map<String, String> stored = const {}}) async {
  tester.view.physicalSize = const Size(1170, 2532);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  FlutterSecureStorage.setMockInitialValues(stored);
  _mockPlugins();
  MockPagesStore.I.reset();
  await tester.runAsync(() => MockDb.I.ready);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [useMockProvider.overrideWithValue(true), tokenStoreProvider.overrideWithValue(TokenStore())],
      child: const FlowApp(),
    ),
  );
}

Future<void> settleFlow(WidgetTester tester, {int steps = 30}) async {
  for (var i = 0; i < steps; i++) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
    await tester.pump(const Duration(milliseconds: 150));
  }
}

Future<void> signInWithOtp(WidgetTester tester, String email) async {
  await settleFlow(tester, steps: 40);
  expect(find.byType(SignInScreen), findsOneWidget);
  await tester.enterText(find.byType(TextField).first, email);
  await tester.tap(find.byKey(const ValueKey('signin-submit')));
  await settleFlow(tester, steps: 12);
  await tester.enterText(find.byType(TextField).last, '123456');
  await settleFlow(tester, steps: 20);
}

Future<void> loginBifurcationFlow(WidgetTester tester) async {
  await bootFlowApp(tester);
  await signInWithOtp(tester, 'dual@velvet.in');
  expect(find.byType(RoleChooserScreen), findsOneWidget);
  expect(find.byKey(const ValueKey('choose-creator')), findsOneWidget);
  await tester.tap(find.byKey(ValueKey('choose-brand-${MockDb.I.brandId}')));
  await settleFlow(tester, steps: 20);
  expect(find.byType(FloatingPillNav), findsOneWidget);
  expect(find.text('Campaigns'), findsWidgets);
  expect(tester.takeException(), isNull);
}

Future<void> creatorOnlyLoginFlow(WidgetTester tester) async {
  await bootFlowApp(tester);
  await signInWithOtp(tester, 'me@gmail.com');
  expect(find.byType(RoleChooserScreen), findsNothing);
  expect(find.byType(FloatingPillNav), findsOneWidget);
  expect(find.byType(FeedPostCard), findsWidgets);
  expect(tester.takeException(), isNull);
}

Future<void> feedToPageFlow(WidgetTester tester) async {
  await bootFlowApp(tester, stored: const {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'});
  await settleFlow(tester, steps: 40);
  final card = find.byType(FeedPostCard).first;
  expect(card, findsOneWidget);
  final item = tester.widget<FeedPostCard>(card).item;
  await tester.tap(find.descendant(of: card, matching: find.text(item.authorName)));
  await settleFlow(tester, steps: 20);
  expect(find.byType(BrandPageScreen), findsOneWidget);
  expect(find.text('Follow'), findsOneWidget);
  await tester.tap(find.byKey(const ValueKey('follow-button')));
  await settleFlow(tester, steps: 10);
  expect(find.text('Following'), findsOneWidget);
  final pageCard = find.byType(FeedPostCard).first;
  await tester.ensureVisible(pageCard);
  await tester.pump(const Duration(milliseconds: 300));
  await tester.tap(find.descendant(of: pageCard, matching: find.text(tester.widget<FeedPostCard>(pageCard).item.title)));
  await settleFlow(tester, steps: 20);
  expect(find.byType(BrandPageScreen), findsNothing);
  expect(tester.takeException(), isNull);
}
