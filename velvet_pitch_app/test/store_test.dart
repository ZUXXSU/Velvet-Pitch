import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/network/api_exception.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/purchases/purchase_service.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_pages_repositories.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_store_repository.dart';
import 'package:velvet_pitch_app/core/repositories/repositories.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';
import 'package:velvet_pitch_app/shared/store/boost_screens.dart';
import 'package:velvet_pitch_app/shared/store/growth_screens.dart';
import 'package:velvet_pitch_app/shared/store/shop_screens.dart';
import 'package:velvet_pitch_app/shared/store/store_widgets.dart';
import 'package:velvet_pitch_app/shared/widgets/feed_card.dart';

import 'support/harness.dart';

const _creator = {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'};
const _brand = {'auth.accessToken': 'mock-access-brand_member', 'auth.refreshToken': 'mock-refresh-brand_member'};

class _RecordingRepo implements StoreRepository {
  final calls = <String>[];

  @override
  Future<StoreOrder> verifyApple({required String productId, String? signedTransaction, String? receiptData}) async {
    calls.add('apple:$productId:$signedTransaction');
    return StoreOrder(id: 'o1', itemId: productId, channel: 'ios_iap');
  }

  @override
  Future<StoreOrder> verifyGoogle({required String productId, required String purchaseToken, required String kind}) async {
    calls.add('google:$productId:$purchaseToken:$kind');
    return StoreOrder(id: 'o2', itemId: productId, channel: 'android_play');
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _pump(WidgetTester tester, Widget screen, {Map<String, String> stored = _creator, Size size = const Size(390, 900)}) async {
  tester.view.physicalSize = size * 3;
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  FlutterSecureStorage.setMockInitialValues(stored);
  mockImageCachePlugins();
  await tester.runAsync(() => MockDb.I.ready);
  final router = GoRouter(
    routes: [
      GoRoute(path: '/', builder: (c, s) => screen),
      GoRoute(path: '/:a', builder: (c, s) => Scaffold(body: Text('route:${s.uri.path}'))),
      GoRoute(path: '/:a/:b', builder: (c, s) => Scaffold(body: Text('route:${s.uri.path}'))),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        useMockProvider.overrideWithValue(true),
        tokenStoreProvider.overrideWithValue(TokenStore()),
        purchaseChannelProvider.overrideWithValue('ios_iap'),
      ],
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

Future<void> _tapLovely(WidgetTester tester) async {
  expect(find.byKey(const ValueKey('celebration')), findsOneWidget);
  await tester.tap(find.text('Lovely'));
  await _settle(tester, steps: 6);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    MockStoreState.I.reset();
    MockPagesStore.I.reset();
  });

  group('§19 models', () {
    test('catalog, plans and periods', () {
      final c = StoreCatalog.fromJson({
        'channel': 'ios_iap',
        'packs': [
          {
            'id': 'p',
            'name': 'Glow',
            'gems': 500,
            'bonusGems': 50,
            'pricePaise': 44900,
            'listPricePaise': 49900,
            'sale': {'label': 'Diwali', 'endsAt': DateTime.now().add(const Duration(days: 1)).toIso8601String()},
            'extras': {
              'boosts': [
                {'kind': 'campaign_boost', 'days': 3},
              ],
            },
            'appleProductId': 'vp.gems.500',
          },
        ],
        'plans': [
          {
            'id': 'pl',
            'key': 'creator_plus',
            'name': 'Plus',
            'trialDays': 7,
            'entitlements': {'aiBriefWriter': true, 'monthlyCredits': -1},
            'prices': [
              {'id': 'y', 'period': 'yearly', 'pricePaise': 191040, 'listPricePaise': 238800, 'discountPct': 20},
            ],
          },
        ],
        'boosts': [
          {'kind': 'campaign_boost', 'name': 'Sponsored', 'durations': [1, 3], 'pricing': 'auction', 'gemsPerDay': 40, 'minBidGemsPerDay': 30},
        ],
      });
      expect(c.packs.single.onSale, isTrue);
      expect(c.packs.single.isBundle, isTrue);
      expect(c.packs.single.totalGems, 550);
      expect(c.plans.single.priceFor('yearly')!.perMonthPaise, 15920);
      expect(c.boosts.single.isAuction, isTrue);
      expect(periodMonths('half_yearly'), 6);
      expect(kPeriods.last, 'yearly');
    });

    test('entitlements, paywall, feed sponsorship and growth', () {
      final e = Entitlements.fromJson({
        'plan': {'key': 'brand_growth', 'name': 'Growth', 'rank': 1},
        'entitlements': {'pageCount': 3, 'branchPages': 0, 'aiBriefWriter': true, 'teamSeats': -1},
        'usage': {'pageCount': 2},
      });
      expect(e.allows('aiBriefWriter'), isTrue);
      expect(e.allows('branchPages'), isFalse);
      expect(e.allows('teamSeats'), isTrue);
      expect(e.limit('pageCount'), 3);
      final p = Paywall.fromJson({
        'feature': 'branchPages',
        'label': 'Branch pages',
        'locked': true,
        'requiredPlan': {'key': 'brand_scale', 'name': 'Scale', 'cheapestPricePaise': 559900, 'period': 'yearly'},
        'plans': [
          {'key': 'brand_growth', 'name': 'Growth', 'value': 0},
        ],
        'cta': 'upgrade',
      });
      expect(p.requiredPlanName, 'Scale');
      expect(paywallFromError(const ApiException(status: 402, code: 'ENTITLEMENT_REQUIRED', message: 'x', details: {'feature': 'f'}))?.feature, 'f');
      expect(paywallFromError(const ApiException(status: 400, code: 'X', message: 'x')), isNull);
      final f = FeedItem.fromJson({
        'id': 'c',
        'title': 't',
        'brand': {'id': 'b', 'name': 'B'},
        'sponsored': true,
        'boostId': 'bo',
        'urgent': true,
      });
      expect(f.sponsored && f.urgent, isTrue);
      expect(f.copyWith(saved: true).boostId, 'bo');
      expect(StreakStatus.fromJson({'current': 3, 'nextMilestone': 7}).nextMilestone, 7);
      expect(const Achievement(key: 'k', title: 't', progress: 1, target: 1).claimable, isTrue);
      expect(Boost.fromJson({'id': 'b', 'kind': 'page_boost', 'status': 'queued', 'target': {'type': 'page', 'name': 'P'}}).isRunning, isTrue);
    });
  });

  group('PurchaseService', () {
    test('routes receipts to the right store verification endpoint', () async {
      final repo = _RecordingRepo();
      const item = PurchaseItem(appleProductId: 'vp.a', googleProductId: 'vp_g', name: 'x');
      await MockPurchaseService(repo, 'ios_iap').buy(item);
      await MockPurchaseService(repo, 'android_play').buy(const PurchaseItem(googleProductId: 'vp_g', subscription: true, name: 's'));
      expect(repo.calls.first, startsWith('apple:vp.a:mock-jws'));
      expect(repo.calls.last, contains(':subscription'));
      expect(storeChannelFor(TargetPlatform.iOS), 'ios_iap');
      expect(storeChannelFor(TargetPlatform.android), 'android_play');
      expect(storeChannelFor(TargetPlatform.linux), 'web');
    });

    test('never falls back to web checkout on unsupported platforms', () async {
      final s = UnsupportedPurchaseService();
      expect(s.available, isFalse);
      await expectLater(
        s.buy(const PurchaseItem(appleProductId: 'a', name: 'x')),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'USE_STORE_BILLING')),
      );
      await expectLater(
        MockPurchaseService(_RecordingRepo(), 'ios_iap').buy(const PurchaseItem(googleProductId: 'only_g', name: 'x')),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'NOT_IN_STORE')),
      );
    });
  });

  group('mock store repository', () {
    test('IAP verification credits gems and bonus, ledger records it', () async {
      final repo = MockStoreRepository(TokenStore());
      final before = (await repo.wallet()).total;
      final order = await repo.verifyApple(productId: 'vp.gems.550');
      expect(order.isPaid, isTrue);
      expect(order.channel, 'ios_iap');
      final w = await repo.wallet();
      expect(w.total, before + 605);
      expect((await repo.ledger()).data.first.label, contains('bonus'));
      await expectLater(repo.verifyGoogle(productId: 'nope', purchaseToken: 't', kind: 'product'), throwsA(isA<ApiException>()));
    });

    test('subscriptions via store, cancel and resume', () async {
      FlutterSecureStorage.setMockInitialValues(_creator);
      final repo = MockStoreRepository(TokenStore());
      await repo.verifyApple(productId: 'vp.creator_pro.yearly');
      final e = await repo.entitlements();
      expect(e.planKey, 'creator_pro');
      expect(e.subscription!.status, 'trialing');
      expect((await repo.cancelSubscription()).cancelAtPeriodEnd, isTrue);
      expect((await repo.resumeSubscription()).cancelAtPeriodEnd, isFalse);
    });

    test('boosts debit gems, auctions queue, cancel refunds; insufficient gems', () async {
      final repo = MockStoreRepository(TokenStore());
      final b = await repo.createBoost(const BoostDraft(kind: 'page_boost', targetId: 'p', days: 3));
      expect(b.gemsPaid, 75);
      expect((await repo.wallet()).total, 85);
      await repo.createBoost(const BoostDraft(kind: 'campaign_boost', targetId: 'c1', days: 1, pricing: 'auction', bidGemsPerDay: 30, category: 'beauty'));
      await repo.verifyApple(productId: 'vp.gems.1200');
      await repo.createBoost(const BoostDraft(kind: 'campaign_boost', targetId: 'c2', days: 1, pricing: 'auction', bidGemsPerDay: 30, category: 'beauty'));
      final queued = await repo.createBoost(const BoostDraft(kind: 'campaign_boost', targetId: 'c3', days: 1, pricing: 'auction', bidGemsPerDay: 30, category: 'beauty'));
      expect(queued.status, 'queued');
      final canceled = await repo.cancelBoost(b.id);
      expect(canceled.gemsRefunded, greaterThan(0));
      expect((await repo.boostAnalytics(b.id)).daily, hasLength(7));
      MockStoreState.I.paid = 0;
      MockStoreState.I.promo = 0;
      await expectLater(
        repo.createBoost(const BoostDraft(kind: 'push_blast', targetId: 'c')),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'INSUFFICIENT_GEMS')),
      );
    });

    test('streaks, missions, referrals, coupons, leaderboard', () async {
      FlutterSecureStorage.setMockInitialValues(_creator);
      final repo = MockStoreRepository(TokenStore());
      final s = await repo.checkIn();
      expect(s.current, 5);
      expect(s.todayReward, 2);
      expect((await repo.checkIn()).todayReward, 0);
      final claimable = (await repo.achievements()).firstWhere((a) => a.claimable);
      expect(await repo.claimAchievement(claimable.key), claimable.rewardGems);
      await expectLater(repo.claimAchievement(claimable.key), throwsA(isA<ApiException>()));
      await expectLater(repo.redeemReferral('GLOW7K2'), throwsA(isA<ApiException>().having((e) => e.code, 'code', 'SELF_REFERRAL')));
      await repo.redeemReferral('ROSE99');
      await expectLater(repo.redeemReferral('ROSE99'), throwsA(isA<ApiException>().having((e) => e.code, 'code', 'ALREADY_REDEEMED')));
      expect((await repo.validateCoupon('velvet20', itemType: 'gem_pack', itemId: 'pk_m')).discountPaise, 8980);
      expect((await repo.validateCoupon('nope', itemType: 'gem_pack', itemId: 'pk_m')).valid, isFalse);
      final board = await repo.leaderboard();
      expect(board.first.rank, 1);
      expect((await repo.paywall('aiBriefWriter')).locked, isTrue);
    });
  });

  group('§19 screens', () {
    testWidgets('plans: yearly is default best value, period toggle and trial purchase', (tester) async {
      await _pump(tester, const PlansScreen());
      await _settle(tester);
      expect(find.text('Best value'), findsOneWidget);
      expect(find.text('Save 20%'), findsWidgets);
      await tester.tap(find.byKey(const ValueKey('period-monthly')));
      await _settle(tester, steps: 4);
      expect(find.text('Save 20%'), findsNothing);
      await tester.ensureVisible(find.byKey(const ValueKey('subscribe-creator_plus')));
      await _settle(tester, steps: 4);
      await tester.tap(find.byKey(const ValueKey('subscribe-creator_plus')));
      await _settle(tester, steps: 10);
      expect(find.text('Welcome to Plus Monthly'), findsOneWidget);
      await _tapLovely(tester);
      expect(find.textContaining('Apple ID'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('gem shop buys a pack through the store and checks a coupon', (tester) async {
      await _pump(tester, const GemShopScreen());
      await _settle(tester);
      expect(find.text('Festive sale'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('buy-pk_s')));
      await _settle(tester, steps: 10);
      expect(find.text('Gems added'), findsOneWidget);
      await _tapLovely(tester);
      expect(MockStoreState.I.paid, 220);
      await tester.scrollUntilVisible(find.byKey(const ValueKey('coupon-input')), 200, scrollable: find.byType(Scrollable).first);
      await tester.enterText(find.descendant(of: find.byKey(const ValueKey('coupon-input')), matching: find.byType(TextField)), 'NOPE');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await _settle(tester, steps: 8);
      expect(find.textContaining('not valid'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('wallet shows balance split and history', (tester) async {
      await _pump(tester, const WalletScreen());
      await _settle(tester);
      expect(find.text('Purchased'), findsWidgets);
      expect(find.text('Referral reward'), findsOneWidget);
      expect(find.textContaining('bonus gems expire'), findsOneWidget);
    });

    testWidgets('boost builder launches a page boost and celebrates', (tester) async {
      await _pump(tester, const BoostBuilderScreen(kind: 'page_boost', targetId: 'pg_1', targetName: 'Rose House'), stored: _brand);
      await _settle(tester);
      expect(find.text('Boosting Rose House'), findsOneWidget);
      await tester.tap(find.text('3 days'));
      await _settle(tester, steps: 4);
      await tester.scrollUntilVisible(find.byKey(const ValueKey('boost-submit')), 200, scrollable: find.byType(Scrollable).first);
      await tester.tap(find.byKey(const ValueKey('boost-submit')));
      await _settle(tester, steps: 10);
      expect(find.text('Boost is live'), findsOneWidget);
      expect(MockStoreState.I.boosts.single.kind, 'page_boost');
    });

    testWidgets('boost builder offers top-up when gems run short', (tester) async {
      MockStoreState.I.paid = 0;
      MockStoreState.I.promo = 0;
      await _pump(tester, const BoostBuilderScreen(kind: 'campaign_boost', targetId: 'c1'), stored: _brand);
      await _settle(tester);
      expect(find.byKey(const ValueKey('bid-slider')), findsOneWidget);
      await tester.scrollUntilVisible(find.byKey(const ValueKey('boost-submit')), 200, scrollable: find.byType(Scrollable).first);
      await tester.tap(find.byKey(const ValueKey('boost-submit')));
      await _settle(tester, steps: 10);
      expect(find.text('Not enough gems'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('topup')));
      await _settle(tester, steps: 6);
      expect(find.text('route:/gems'), findsOneWidget);
    });

    testWidgets('my boosts list and analytics with stop', (tester) async {
      final repo = MockStoreRepository(TokenStore());
      final b = (await tester.runAsync(() => repo.createBoost(const BoostDraft(kind: 'page_boost', targetId: 'p', days: 3))))!;
      await _pump(tester, const BoostsScreen(), stored: _brand);
      await _settle(tester);
      expect(find.byKey(ValueKey('boost-${b.id}')), findsOneWidget);
      await _pump(tester, BoostAnalyticsScreen(boostId: b.id), stored: _brand);
      await _settle(tester);
      expect(find.text('Impressions'), findsOneWidget);
      await tester.scrollUntilVisible(find.byKey(const ValueKey('cancel-boost')), 200, scrollable: find.byType(Scrollable).first);
      await tester.tap(find.byKey(const ValueKey('cancel-boost')));
      await _settle(tester, steps: 10);
      expect(MockStoreState.I.boosts.single.status, 'canceled');
    });

    testWidgets('rewards: check-in celebrates, claim mission, leaderboard', (tester) async {
      await _pump(tester, const RewardsScreen());
      await _settle(tester);
      await tester.tap(find.byKey(const ValueKey('check-in')));
      await _settle(tester, steps: 10);
      expect(find.text('Day 5 streak!'), findsOneWidget);
      await _tapLovely(tester);
      final claim = find.byKey(const ValueKey('claim-complete_profile'));
      await tester.scrollUntilVisible(claim, 200, scrollable: find.byType(Scrollable).first);
      await tester.tap(claim);
      await _settle(tester, steps: 10);
      expect(find.text('Mission complete'), findsOneWidget);
      await _tapLovely(tester);
      await tester.scrollUntilVisible(find.text('Leaderboard'), -200, scrollable: find.byType(Scrollable).first);
      await tester.tap(find.text('Leaderboard'));
      await _settle(tester, steps: 10);
      expect(find.byKey(const ValueKey('rank-1')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('referral shows code and redeems a friend code', (tester) async {
      await _pump(tester, const ReferralScreen());
      await _settle(tester);
      expect(find.byKey(const ValueKey('share-referral')), findsOneWidget);
      await tester.enterText(find.descendant(of: find.byKey(const ValueKey('redeem-input')), matching: find.byType(TextField)), 'ROSE99');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await _settle(tester, steps: 10);
      expect(find.byKey(const ValueKey('redeemed')), findsOneWidget);
    });

    testWidgets('locked feature paywall sheet routes to plans', (tester) async {
      await _pump(
        tester,
        Builder(
          builder: (context) => Scaffold(
            body: Center(child: TextButton(onPressed: () => showPaywall(context, feature: 'aiBriefWriter'), child: const Text('open'))),
          ),
        ),
      );
      await _settle(tester, steps: 6);
      await tester.tap(find.text('open'));
      await _settle(tester, steps: 10);
      expect(find.text('AI brief writer is a premium perk'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('paywall-cta')));
      await _settle(tester, steps: 6);
      expect(find.text('route:/plans'), findsOneWidget);
    });

    testWidgets('perks grid and gem balance pill', (tester) async {
      await _pump(tester, const Scaffold(body: Column(children: [GemBalancePill(), PerksGrid()])));
      await _settle(tester);
      expect(find.byKey(const ValueKey('perk-Plans')), findsOneWidget);
      expect(find.byKey(const ValueKey('perk-Spotlight')), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('gem-balance')));
      await _settle(tester, steps: 6);
      expect(find.text('route:/gems'), findsOneWidget);
    });

    testWidgets('sponsored feed card shows label and urgent badge', (tester) async {
      final item = FeedItem.fromJson({
        'id': 'c9',
        'title': 'Glow serum launch',
        'brand': {'id': 'b', 'name': 'Rose'},
        'sponsored': true,
        'boostId': 'bo_1',
        'urgent': true,
        'label': 'Sponsored',
      });
      var taps = 0;
      await _pump(tester, Scaffold(body: SingleChildScrollView(child: FeedPostCard(item: item, onTap: () => taps++))));
      await _settle(tester, steps: 12);
      expect(find.byKey(const ValueKey('sponsored-c9')), findsOneWidget);
      expect(find.textContaining('Sponsored'), findsOneWidget);
      expect(find.text('Urgent'), findsOneWidget);
      await tester.tap(find.text('Glow serum launch'));
      await tester.pump(const Duration(milliseconds: 300));
      expect(taps, 1);
    });
  });
}
