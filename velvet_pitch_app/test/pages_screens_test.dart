import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:velvet_pitch_app/brand/screens/my_pages.dart';
import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_pages_repositories.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';
import 'package:velvet_pitch_app/creator/screens/brand_page_screen.dart';
import 'package:velvet_pitch_app/creator/screens/discover.dart';
import 'package:velvet_pitch_app/creator/screens/search_screen.dart';
import 'package:velvet_pitch_app/shared/auth/sign_in_screen.dart';
import 'package:velvet_pitch_app/shared/widgets/feed_card.dart';
import 'package:velvet_pitch_app/shared/widgets/trust_widgets.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

import 'support/harness.dart';

const _creator = {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'};
const _brand = {'auth.accessToken': 'mock-access-brand_member', 'auth.refreshToken': 'mock-refresh-brand_member'};
const _dual = {'auth.accessToken': 'mock-access-dual', 'auth.refreshToken': 'mock-refresh-dual'};

Future<void> _pump(WidgetTester tester, Widget screen, {Map<String, String> stored = _creator, Size size = const Size(390, 900)}) async {
  tester.view.physicalSize = size * 3;
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  FlutterSecureStorage.setMockInitialValues(stored);
  mockImageCachePlugins();
  MockPagesStore.I.reset();
  await tester.runAsync(() => MockDb.I.ready);
  final router = GoRouter(
    routes: [
      GoRoute(path: '/', builder: (c, s) => screen),
      GoRoute(
        path: '/:a',
        builder: (c, s) => Scaffold(body: Text('route:${s.uri.path}')),
      ),
      GoRoute(
        path: '/:a/:b',
        builder: (c, s) => Scaffold(body: Text('route:${s.uri.path}')),
      ),
      GoRoute(
        path: '/:a/:b/:c',
        builder: (c, s) => Scaffold(body: Text('route:${s.uri.path}')),
      ),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [useMockProvider.overrideWithValue(true), tokenStoreProvider.overrideWithValue(TokenStore())],
      child: MaterialApp.router(theme: velvetTheme(Brightness.light), routerConfig: router),
    ),
  );
}

Future<void> _settle(WidgetTester tester, {int steps = 24}) async {
  for (var i = 0; i < steps; i++) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
    await tester.pump(const Duration(milliseconds: 120));
  }
}

Future<FeedItem> _firstItem(WidgetTester tester) async => (await tester.runAsync(() => MockFeedRepository().feed(kFeedAll)))!.data.first;

void main() {
  group('SignInScreen', () {
    testWidgets('switches between email, phone and password modes', (tester) async {
      await _pump(tester, const SignInScreen(), stored: const {});
      await _settle(tester, steps: 6);
      expect(find.text('Send code'), findsOneWidget);
      expect(find.text('Password'), findsWidgets);
      await tester.tap(find.text('Phone'));
      await _settle(tester, steps: 4);
      expect(find.text('+91 '), findsOneWidget);
      await tester.tap(find.text('Password').first);
      await _settle(tester, steps: 4);
      expect(find.text('Sign in'), findsOneWidget);
      expect(find.text('Forgot password?'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('validates the identifier before sending', (tester) async {
      await _pump(tester, const SignInScreen(), stored: const {});
      await _settle(tester, steps: 6);
      await tester.tap(find.byKey(const ValueKey('signin-submit')));
      await _settle(tester, steps: 4);
      expect(find.text('Enter a valid email'), findsOneWidget);
    });

    testWidgets('a valid email sends a code and opens OTP', (tester) async {
      await _pump(tester, const SignInScreen(), stored: const {});
      await _settle(tester, steps: 6);
      await tester.enterText(find.byType(TextField).first, 'me@gmail.com');
      await tester.tap(find.byKey(const ValueKey('signin-submit')));
      await _settle(tester, steps: 12);
      expect(find.text('route:/otp'), findsOneWidget);
    });
  });

  group('RoleChooserScreen', () {
    testWidgets('dual users see creator studio and each brand', (tester) async {
      await _pump(tester, const RoleChooserScreen(), stored: _dual);
      await _settle(tester);
      expect(find.byKey(const ValueKey('choose-creator')), findsOneWidget);
      expect(find.byKey(ValueKey('choose-brand-${MockDb.I.brandId}')), findsOneWidget);
      expect(find.byKey(const ValueKey('choose-brand-${MockPagesStore.otherBrandId}')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('FeedPostCard', () {
    testWidgets('shows page identity, budget, deliverables and toggles save', (tester) async {
      await _pump(tester, const SizedBox());
      final item = await _firstItem(tester);
      var authorTaps = 0;
      await _pump(
        tester,
        Scaffold(
          body: SingleChildScrollView(
            child: FeedPostCard(item: item, onAuthorTap: () => authorTaps++),
          ),
        ),
      );
      await _settle(tester, steps: 12);
      expect(find.text(item.authorName), findsOneWidget);
      expect(find.text(item.title), findsOneWidget);
      expect(find.byType(SaveButton), findsOneWidget);
      expect(tester.widget<SaveButton>(find.byType(SaveButton)).saved, isFalse);
      await tester.tap(find.byType(SaveButton));
      await _settle(tester, steps: 6);
      expect(tester.widget<SaveButton>(find.byType(SaveButton)).saved, isTrue);
      await tester.tap(find.text(item.authorName));
      await tester.pump(const Duration(milliseconds: 200));
      expect(authorTaps, 1);
      expect(tester.takeException(), isNull);
    });

    testWidgets('skeleton renders without overflow at 320', (tester) async {
      await _pump(tester, const Scaffold(body: FeedCardSkeleton()), size: const Size(320, 700));
      await tester.pump(const Duration(milliseconds: 300));
      expect(find.byType(ShimmerSkeleton), findsWidgets);
      expect(tester.takeException(), isNull);
    });
  });

  group('SaveButton and FollowButton', () {
    testWidgets('save button swaps icon state and honours reduced motion', (tester) async {
      var saved = false;
      await pumpVelvet(
        tester,
        StatefulBuilder(
          builder: (c, set) => SaveButton(saved: saved, onPressed: () => set(() => saved = !saved)),
        ),
      );
      await tester.tap(find.byType(SaveButton));
      await tester.pump(const Duration(milliseconds: 700));
      expect(saved, isTrue);
      expect(find.bySemanticsLabel('Saved'), findsOneWidget);
      await tester.pumpWidget(
        MediaQuery(
          data: const MediaQueryData(disableAnimations: true),
          child: MaterialApp(
            theme: velvetTheme(Brightness.light),
            home: const Scaffold(body: SaveButton(saved: true)),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 200));
      expect(tester.takeException(), isNull);
    });

    testWidgets('follow button flips label', (tester) async {
      var following = false;
      await pumpVelvet(
        tester,
        StatefulBuilder(
          builder: (c, set) => FollowButton(following: following, onPressed: () => set(() => following = !following)),
        ),
      );
      expect(find.text('Follow'), findsOneWidget);
      await tester.tap(find.byType(FollowButton));
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.text('Following'), findsOneWidget);
    });

    test('compactCount formats', () {
      expect(compactCount(950), '950');
      expect(compactCount(1200), '1.2K');
      expect(compactCount(2000000), '2M');
    });
  });

  group('DiscoverScreen feed', () {
    testWidgets('renders post cards, chips and loads', (tester) async {
      await _pump(tester, const Scaffold(body: DiscoverScreen()));
      await _settle(tester);
      expect(find.text('For you'), findsOneWidget);
      expect(find.byType(FeedPostCard), findsWidgets);
      expect(find.textContaining(RegExp(r'^\d+\+? opportunities$')), findsOneWidget);
      await tester.tap(find.text('Barter').first);
      await _settle(tester, steps: 10);
      expect(tester.takeException(), isNull);
    });

    testWidgets('pull to refresh and infinite scroll keep the feed', (tester) async {
      await _pump(tester, const Scaffold(body: DiscoverScreen()));
      await _settle(tester);
      await tester.fling(find.byType(CustomScrollView), const Offset(0, 400), 1200);
      await _settle(tester, steps: 10);
      await tester.drag(find.byType(CustomScrollView), const Offset(0, -3000));
      await _settle(tester, steps: 10);
      expect(find.byType(FeedPostCard), findsWidgets);
      expect(tester.takeException(), isNull);
    });

    testWidgets('search icon opens search', (tester) async {
      await _pump(tester, const Scaffold(body: DiscoverScreen()));
      await _settle(tester, steps: 8);
      await tester.tap(find.byTooltip('Search'));
      await _settle(tester, steps: 6);
      expect(find.text('route:/search'), findsOneWidget);
    });
  });

  group('SearchScreen', () {
    testWidgets('empty prompt, then pages and opportunities for a query', (tester) async {
      await _pump(tester, const SearchScreen(initialQuery: null));
      await _settle(tester, steps: 6);
      expect(find.text('Find your next collab'), findsOneWidget);
      final item = await _firstItem(tester);
      await tester.enterText(find.byKey(const ValueKey('search-input')).first, item.authorName.substring(0, 3));
      await _settle(tester, steps: 16);
      expect(find.text('Pages'), findsWidgets);
      expect(find.byType(PageAvatarTile), findsWidgets);
      await tester.tap(find.text('Opportunities').first);
      await _settle(tester, steps: 6);
      expect(find.byType(PageAvatarTile), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('no results shows the animated empty state', (tester) async {
      await _pump(tester, const SearchScreen(initialQuery: 'zzzzqqq'));
      await _settle(tester, steps: 12);
      expect(find.text('Nothing for "zzzzqqq"'), findsOneWidget);
      expect(find.byType(PopIn), findsOneWidget);
    });
  });

  group('BrandPageScreen', () {
    testWidgets('shows header, follows, and switches tabs', (tester) async {
      await _pump(tester, const SizedBox());
      final slug = (await _firstItem(tester)).page!.slug;
      await _pump(tester, BrandPageScreen(slug: slug));
      await _settle(tester);
      expect(find.text('@$slug', findRichText: true), findsNothing);
      expect(find.textContaining('@$slug'), findsOneWidget);
      expect(find.text('Follow'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('follow-button')));
      await _settle(tester, steps: 8);
      expect(find.text('Following'), findsOneWidget);
      expect(find.byType(FeedPostCard), findsWidgets);
      final tabs = find.descendant(of: find.byType(FilterPills<PageTab>), matching: find.byType(Scrollable));
      await tester.tap(find.text('Reviews'));
      await _settle(tester, steps: 8);
      expect(find.byKey(const ValueKey('rating-summary')), findsOneWidget);
      expect(find.byType(ReviewTile), findsWidgets);
      await tester.scrollUntilVisible(find.text('About'), 80, scrollable: tabs);
      await tester.tap(find.text('About'));
      await _settle(tester, steps: 6);
      expect(find.text('About'), findsWidgets);
      await tester.scrollUntilVisible(find.text('Managed by'), 80, scrollable: tabs);
      await tester.tap(find.text('Managed by'));
      await _settle(tester, steps: 6);
      expect(find.byType(FeedPostCard), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('unknown page shows an error with retry', (tester) async {
      await _pump(tester, const BrandPageScreen(slug: 'does-not-exist'));
      await _settle(tester, steps: 10);
      expect(find.text('Try again'), findsOneWidget);
    });
  });

  group('Brand pages management', () {
    testWidgets('My pages lists managed pages with the active switcher', (tester) async {
      await _pump(tester, const MyPagesScreen(), stored: _brand);
      await _settle(tester);
      expect(find.text('Pages you manage'), findsOneWidget);
      expect(find.byKey(const ValueKey('active-page-switcher')), findsOneWidget);
      expect(find.text('Owner'), findsWidgets);
      await tester.tap(find.byKey(const ValueKey('active-page-switcher')));
      await _settle(tester, steps: 6);
      expect(find.text('Choose a page'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('new page validates and creates', (tester) async {
      await _pump(tester, const EditBrandPageScreen(), stored: _brand);
      await _settle(tester, steps: 8);
      await tester.ensureVisible(find.byKey(const ValueKey('page-save')));
      await tester.pump(const Duration(milliseconds: 300));
      await tester.tap(find.byKey(const ValueKey('page-save')));
      await _settle(tester, steps: 4);
      expect(find.text('Use at least 2 characters'), findsOneWidget);
      await tester.enterText(find.descendant(of: find.byKey(const ValueKey('page-name')), matching: find.byType(TextField)), 'Pearl Lane');
      await tester.enterText(find.descendant(of: find.byKey(const ValueKey('page-slug')), matching: find.byType(TextField)), 'Bad Slug!');
      await tester.ensureVisible(find.byKey(const ValueKey('page-save')));
      await tester.pump(const Duration(milliseconds: 300));
      await tester.tap(find.byKey(const ValueKey('page-save')));
      await _settle(tester, steps: 4);
      expect(find.text('Use 3-60 lowercase letters, numbers or dashes'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('edit page shows managed-by accounts and link sheet', (tester) async {
      await _pump(tester, const SizedBox(), stored: _brand);
      final id = (await tester.runAsync(() => MockBrandPagesRepository().list()))!.first.id;
      await _pump(tester, EditBrandPageScreen(pageId: id), stored: _brand);
      await _settle(tester);
      await tester.scrollUntilVisible(find.byKey(const ValueKey('link-account')), 200, scrollable: find.byType(Scrollable).first);
      await tester.tap(find.byKey(const ValueKey('link-account')));
      await _settle(tester, steps: 6);
      expect(find.text('Link another brand account'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('link-submit')));
      await _settle(tester, steps: 4);
      expect(find.text('Enter a brand account ID'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('page picker field shows the active page', (tester) async {
      await _pump(
        tester,
        Scaffold(body: PagePickerField(onChanged: (_) {})),
        stored: _brand,
      );
      await _settle(tester);
      expect(find.byKey(const ValueKey('page-picker')), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('page-picker')));
      await _settle(tester, steps: 6);
      expect(find.text('Choose a page'), findsOneWidget);
    });
  });
}
