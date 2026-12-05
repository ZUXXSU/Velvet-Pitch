@Tags(['figma'])
library;

import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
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
import 'figma_fake_data.dart';

const _creator = {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'};
const _brand = {'auth.accessToken': 'mock-access-brand_member', 'auth.refreshToken': 'mock-refresh-brand_member'};
const _outDir = '/Volumes/KRYPTIX/test2/Horus Collab/.local/figma/mobile';
const _flutterFonts = '/Users/hy8rid/Development/flutter/bin/cache/artifacts/material_fonts';
const _dpr = 3.0;
const _creatorTabs = ['Discover', 'Applied', 'Tools', 'Dashboard', 'Profile'];
const _brandTabs = ['Campaigns', 'Applicants', 'Reports', 'Brand'];

typedef _Stop = ({String path, Object? extra});

const _postsTab = 'figma-posts-tab';
const _pagePostsTab = 'figma-page-posts-tab';

final _index = <Map<String, String>>[];
final _newIndex = <Map<String, String>>[];
final _onlyNew = Platform.environment.containsKey('FIGMA_ONLY_NEW') || const bool.hasEnvironment('FIGMA_ONLY_NEW');
final _skips = <String>[];

class _ShotApp extends ConsumerWidget {
  const _ShotApp({required this.settings});

  final AppSettings settings;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AppSettingsScope(
      settings: settings,
      child: MaterialApp.router(
        debugShowCheckedModeBanner: false,
        theme: _withEmoji(velvetTheme(Brightness.light)),
        darkTheme: _withEmoji(velvetTheme(Brightness.dark)),
        themeMode: ThemeMode.light,
        routerConfig: ref.watch(routerProvider),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(textScaler: TextScaler.noScaling),
          child: child!,
        ),
      ),
    );
  }
}

const _fallback = ['Roboto', 'AppleSymbols', 'AppleColorEmoji'];

ThemeData _withEmoji(ThemeData t) => t.copyWith(
  textTheme: t.textTheme.apply(fontFamilyFallback: _fallback),
  primaryTextTheme: t.primaryTextTheme.apply(fontFamilyFallback: _fallback),
);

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

List<_Stop> _sharedStops() {
  final db = MockDb.I;
  final app = db.applications.values.firstWhere((a) => a.creator?.id == db.creatorId, orElse: () => db.applications.values.first).id;
  return [
    for (final p in [
      '/messages',
      '/messages/${db.campaigns.keys.first}',
      '/escrow',
      '/escrow/$app',
      '/saved',
      '/following',
      '/trending',
      '/showcase',
      '/find-creators',
      '/sponsored',
      '/saved-searches',
      '/saved-searches/ss_1',
      '/trust/verify',
      '/posts/post_1',
      '/referrals/leaderboard',
      '/my-reports',
      '/settings/notifications',
    ])
      (path: p, extra: null),
    if (figmaPostsCreator() != null) (path: Routes.creatorPublic(figmaPostsCreator()!.handle), extra: _postsTab),
    (path: '/pages/kaya-cosmetics', extra: _pagePostsTab),
  ];
}

List<_Stop> _creatorNewStops() {
  final db = MockDb.I;
  final app = db.applications.values.firstWhere((a) => a.creator?.id == db.creatorId, orElse: () => db.applications.values.first).id;
  return [
    for (final p in ['calendar', 'earnings', 'media-kit', 'link-in-bio']) (path: '/creator/$p', extra: null),
    (path: Routes.drafts(app), extra: null),
  ];
}

List<_Stop> _brandNewStops() {
  final db = MockDb.I;
  final campaign = db.campaigns.values.firstWhere((c) => c.brand.id == db.brandId, orElse: () => db.campaigns.values.first).id;
  return [
    (path: Routes.campaignRoi(campaign), extra: null),
    for (final p in ['templates', 'agency', 'agency/access']) (path: '/brand/$p', extra: null),
    (path: Routes.campaignBoard(campaign), extra: null),
  ];
}

Future<void> _loadFonts() async {
  final families = <String, List<Future<ByteData>>>{};
  void add(String family, String path) =>
      families.putIfAbsent(family, () => []).add(File(path).readAsBytes().then((b) => ByteData.sublistView(b)));
  final manifest = jsonDecode(await rootBundle.loadString('FontManifest.json')) as List<dynamic>;
  for (final family in manifest.cast<Map<String, dynamic>>()) {
    for (final font in (family['fonts'] as List<dynamic>).cast<Map<String, dynamic>>()) {
      families.putIfAbsent(family['family'] as String, () => []).add(rootBundle.load(font['asset'] as String));
    }
  }
  for (final f in Directory(_flutterFonts).listSync().whereType<File>()) {
    if (f.uri.pathSegments.last.startsWith('Roboto')) add('Roboto', f.path);
  }
  for (final f in Directory('assets/google_fonts').listSync().whereType<File>()) {
    final name = f.uri.pathSegments.last;
    if (!name.endsWith('.ttf')) continue;
    add(name.split('-').first, f.path);
  }
  add('AppleColorEmoji', '/System/Library/Fonts/Apple Color Emoji.ttc');
  add('AppleSymbols', '/System/Library/Fonts/Apple Symbols.ttf');
  for (final e in families.entries) {
    final loader = FontLoader(e.key);
    for (final b in e.value) {
      loader.addFont(b);
    }
    await loader.load();
  }
}

String _section(String session, String path) {
  if (session != 'guest') return session;
  if (RegExp(r'^/(signup|otp|creator/signup|brand/signup|brand/invite)').hasMatch(path)) return 'auth';
  if (RegExp(r'^/(c/|posts|pages|legal)').hasMatch(path)) return 'public';
  return 'universal';
}

String _slug(String path) {
  final s = path.replaceAll(RegExp(r'[^A-Za-z0-9]+'), '-').replaceAll(RegExp(r'^-+|-+$'), '');
  return s.isEmpty ? 'root' : s;
}

String _title(String path) {
  final tab = RegExp(r'^/(creator|brand)\?tab=(\d)$').firstMatch(path);
  if (tab != null) {
    final names = tab.group(1) == 'creator' ? _creatorTabs : _brandTabs;
    return '${tab.group(1)![0].toUpperCase()}${tab.group(1)!.substring(1)} · ${names[int.parse(tab.group(2)!)]}';
  }
  final clean = path.split('?').first;
  if (clean == '/') return 'Home';
  return clean.split('/').where((p) => p.isNotEmpty).map((p) => p.isEmpty ? p : p[0].toUpperCase() + p.substring(1)).join(' / ');
}

void _visitAll(WidgetTester tester, bool Function(Element e) f) {
  var done = false;
  void visit(Element e) {
    if (done) return;
    if (f(e)) {
      done = true;
      return;
    }
    e.visitChildren(visit);
  }

  tester.binding.rootElement?.visitChildren(visit);
}

bool _scrollTo(WidgetTester tester, String text) {
  var found = false;
  _visitAll(tester, (e) {
    final w = e.widget;
    if (w is! Text || w.data != text) return false;
    final box = e.findRenderObject();
    final scrollable = Scrollable.maybeOf(e);
    if (box is! RenderBox || !box.attached || scrollable == null) return false;
    final dy = box.localToGlobal(Offset.zero).dy;
    final pos = scrollable.position;
    pos.jumpTo((pos.pixels + dy - 140).clamp(pos.minScrollExtent, pos.maxScrollExtent));
    found = true;
    return true;
  });
  return found;
}

Future<void> _scrollUntil(WidgetTester tester, String text) async {
  for (var i = 0; i < 10 && !_scrollTo(tester, text); i++) {
    _visitAll(tester, (e) {
      if (e is! StatefulElement || e.state is! ScrollableState) return false;
      final pos = (e.state as ScrollableState).position;
      if (pos.axis != Axis.vertical) return false;
      pos.jumpTo((pos.pixels + 500).clamp(pos.minScrollExtent, pos.maxScrollExtent));
      return true;
    });
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _settle(WidgetTester tester, {int steps = 14}) async {
  for (var i = 0; i < steps; i++) {
    await tester.runAsync(() async {
      await Future<void>.delayed(const Duration(milliseconds: 15));
      await GoogleFonts.pendingFonts();
    });
    await tester.pump(const Duration(milliseconds: 150));
  }
  try {
    await tester.pumpAndSettle(const Duration(milliseconds: 100), EnginePhase.sendSemanticsUpdate, const Duration(seconds: 3));
  } catch (_) {
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }
  await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 60)));
  await tester.pump(const Duration(milliseconds: 50));
}

Future<bool> _capture(WidgetTester tester, String file) async {
  final layer = tester.binding.renderViews.first.debugLayer! as OffsetLayer;
  final size = tester.view.physicalSize;
  final ok = await tester.runAsync(() async {
    final image = await layer.toImage(Offset.zero & size);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final raw = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
    image.dispose();
    if (bytes == null || raw == null) return false;
    final px = raw.buffer.asUint32List();
    final first = px.first;
    var distinct = false;
    for (var i = 0; i < px.length; i += 997) {
      if (px[i] != first) {
        distinct = true;
        break;
      }
    }
    await File('$_outDir/$file').writeAsBytes(bytes.buffer.asUint8List());
    return distinct;
  });
  return ok ?? false;
}

Future<void> _shoot(
  WidgetTester tester, {
  required String session,
  required Map<String, String> stored,
  required List<_Stop> Function() stops,
  String? sectionOverride,
  bool isNew = false,
}) async {
  tester.view.physicalSize = const Size(390 * _dpr, 844 * _dpr);
  tester.view.devicePixelRatio = _dpr;
  addTearDown(tester.view.reset);
  await tester.runAsync(_loadFonts);
  FlutterSecureStorage.setMockInitialValues(stored);
  mockImageCachePlugins();
  MockPagesStore.I.reset();
  MockStoreState.I.reset();
  await tester.runAsync(() => MockDb.I.ready);
  await tester.runAsync(seedFigmaSessionData);
  if (sectionOverride == 'shared') await tester.runAsync(seedFigmaFakeData);
  SharedPreferencesAsyncPlatform.instance = InMemorySharedPreferencesAsync.empty();
  final settings = (await tester.runAsync(AppSettings.load))!;
  final container = ProviderContainer(
    overrides: [
      useMockProvider.overrideWithValue(true),
      tokenStoreProvider.overrideWithValue(TokenStore()),
      if (session == 'guest') catalogProvider.overrideWith((ref) => figmaGuestCatalog(ref.watch(storeRepositoryProvider).catalog(channel: 'web'))),
    ],
  );
  addTearDown(container.dispose);
  final original = FlutterError.onError;
  FlutterError.onError = (d) {};
  try {
    await tester.pumpWidget(UncontrolledProviderScope(container: container, child: _ShotApp(settings: settings)));
    await _settle(tester, steps: 40);
    for (final stop in stops()) {
      final section = sectionOverride ?? _section(session, stop.path);
      final postsTab = stop.extra == _postsTab;
      final pagePosts = stop.extra == _pagePostsTab;
      final file = postsTab
          ? '${section}__posts.png'
          : pagePosts
          ? '${section}__brand-page-posts.png'
          : '${section}__${_slug(stop.path)}.png';
      try {
        container.read(routerProvider).go(stop.path, extra: postsTab || pagePosts ? null : stop.extra);
        await _settle(tester);
        if (postsTab) {
          await _scrollUntil(tester, 'Posts');
          await _settle(tester);
          _scrollTo(tester, 'Posts');
          await _settle(tester);
          await _settle(tester);
        }
        if (pagePosts) {
          await _scrollUntil(tester, 'Posts');
          await _settle(tester);
          await tester.tap(find.text('Posts').first, warnIfMissed: false);
          await _settle(tester);
          await _settle(tester);
        }
        tester.takeException();
        final ok = await _capture(tester, file);
        if (!ok) {
          _skips.add('$session ${stop.path}: blank');
          continue;
        }
        final entry = {'file': file, 'section': section, 'route': stop.path, 'title': _title(stop.path)};
        (isNew ? _newIndex : _index).add(entry);
      } catch (e) {
        _skips.add('$session ${stop.path}: ${'$e'.split('\n').first}');
        tester.takeException();
      }
    }
    await tester.pumpWidget(const SizedBox());
    await _settle(tester, steps: 2);
    await tester.pump(const Duration(minutes: 5));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 300)));
    tester.takeException();
  } finally {
    FlutterError.onError = original;
  }
}

void main() {
  setUp(() => GoogleFonts.config.allowRuntimeFetching = false);
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() => Directory(_outDir).createSync(recursive: true));
  tearDownAll(() {
    if (!_onlyNew) File('$_outDir/index.json').writeAsStringSync(const JsonEncoder.withIndent('  ').convert(_index));
    File('$_outDir/index_new.json').writeAsStringSync(const JsonEncoder.withIndent('  ').convert(_newIndex));
    stdout.writeln('FIGMA shots=${_index.length} new=${_newIndex.length} skips=${_skips.length}');
    for (final s in _skips) {
      stdout.writeln('FIGMA skip $s');
    }
  });

  final sessions = <String, (Map<String, String>, List<_Stop> Function())>{
    'guest': (const {}, _guestStops),
    'creator': (_creator, _creatorStops),
    'brand': (_brand, _brandStops),
  };

  final newSessions = <String, (String, Map<String, String>, List<_Stop> Function(), String?)>{
    'shared': ('creator', _creator, _sharedStops, 'shared'),
    'creator-new': ('creator', _creator, _creatorNewStops, null),
    'brand-new': ('brand', _brand, _brandNewStops, null),
  };

  for (final s in newSessions.entries) {
    testWidgets('figma ${s.key}', (tester) async {
      await _shoot(tester, session: s.value.$1, stored: s.value.$2, stops: s.value.$3, sectionOverride: s.value.$4, isNew: true);
    }, timeout: const Timeout(Duration(minutes: 15)));
  }

  if (_onlyNew) return;
  for (final s in sessions.entries) {
    testWidgets('figma ${s.key}', (tester) async {
      await _shoot(tester, session: s.key, stored: s.value.$1, stops: s.value.$2);
    }, timeout: const Timeout(Duration(minutes: 15)));
  }
}
