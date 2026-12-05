import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:velvet_pitch_app/brand/screens/my_pages.dart';
import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/network/api_exception.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_pages_repositories.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_trust_repository.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';
import 'package:velvet_pitch_app/creator/screens/brand_page_screen.dart';
import 'package:velvet_pitch_app/shared/account_status_screen.dart';
import 'package:velvet_pitch_app/shared/widgets/page_avatar.dart';
import 'package:velvet_pitch_app/shared/widgets/trust_widgets.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

import 'support/harness.dart';

const _creator = {'auth.accessToken': 'mock-access-creator', 'auth.refreshToken': 'mock-refresh-creator'};
const _brand = {'auth.accessToken': 'mock-access-brand_member', 'auth.refreshToken': 'mock-refresh-brand_member'};

EnforcementAction _suspension({bool appealed = false}) => EnforcementAction(
  id: 'en_1',
  targetType: 'creator',
  targetId: 'c_1',
  targetName: 'Your account',
  action: 'suspend',
  reason: 'Multiple reports of undisclosed paid posts.',
  appeal: appealed ? const Appeal(text: 'I disclosed every post with the paid tag.') : null,
  createdAt: DateTime(2026, 11, 20),
);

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

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    MockPagesStore.I.reset();
    MockTrustStore.I.reset();
  });

  group('§18 models', () {
    test('PageSummary carries kind, tier, rating and avatar fallback', () {
      final p = PageSummary.fromJson({
        'id': 'p',
        'slug': 's',
        'name': 'Rose House',
        'kind': 'branch',
        'parentPageId': 'm',
        'tier': 'trusted',
        'rating': {'average': 4.6, 'count': 12},
        'avatarFallback': {'initials': 'RH', 'seed': 212},
      });
      expect(p.isBranch, isTrue);
      expect(p.tier, 'trusted');
      expect(p.rating!.hasRatings, isTrue);
      expect(p.avatarFallback!.seed, 212);
      expect(PageSummary.fromJson(p.toJson()).avatarFallback!.initials, 'RH');
      final page = BrandPage.fromJson({
        'id': 'm',
        'slug': 'm',
        'name': 'M',
        'kind': 'master',
        'branchesCount': 3,
        'status': 'suspended',
        'parent': {'id': 'x', 'slug': 'x', 'name': 'X'},
      });
      expect(page.isMaster, isTrue);
      expect(page.branchesCount, 3);
      expect(page.isRestricted, isTrue);
      expect(page.parent!.slug, 'x');
    });

    test('ReviewState understands sealed counterpart reviews', () {
      final sealed = ReviewState.fromJson({
        'eligible': true,
        'mine': {'id': 'r1', 'direction': 'creator_to_brand', 'overall': 4.67, 'revealed': false, 'scores': {'communication': 5}},
        'theirs': {'submitted': true},
      });
      expect(sealed.waiting, isTrue);
      expect(sealed.theirsSubmitted, isTrue);
      expect(sealed.theirs, isNull);
      final open = ReviewState.fromJson({
        'eligible': true,
        'mine': {'id': 'r1', 'revealed': true},
        'theirs': {'id': 'r2', 'revealed': true, 'overall': 4, 'reply': {'text': 'Thanks', 'at': '2026-11-01T00:00:00Z'}},
      });
      expect(open.waiting, isFalse);
      expect(open.theirs!.replyText, 'Thanks');
    });

    test('EnforcementAction, VerificationProgress and BranchRequest parse', () {
      final e = EnforcementAction.fromJson({
        'id': 'e',
        'targetType': 'page',
        'targetId': 'p',
        'action': 'terminate',
        'reason': 'Fraud',
        'status': 'applied',
        'appealable': true,
      });
      expect(e.isActive && e.isTermination && e.canAppeal, isTrue);
      expect(e.restrictsAccount, isFalse);
      final v = VerificationProgress.fromJson({
        'subjectType': 'brand',
        'currentTier': 'verified',
        'nextTier': 'trusted',
        'pendingCandidate': {'id': 'c', 'tier': 'trusted'},
        'tiers': [
          {
            'tier': 'trusted',
            'eligible': false,
            'criteria': [
              {'key': 'completedCampaigns', 'label': 'Completed', 'required': 5, 'actual': 2, 'met': false},
              {'key': 'kyc', 'label': 'KYC', 'required': true, 'actual': true, 'met': true},
            ],
          },
        ],
      });
      expect(v.next!.metCount, 1);
      expect(v.next!.criteria.first.progress, closeTo(0.4, 0.001));
      expect(v.pendingTier, 'trusted');
      final r = BranchRequest.fromJson({
        'id': 'b',
        'page': {'id': 'p', 'slug': 'p', 'name': 'P'},
        'master': {'id': 'm', 'slug': 'm', 'name': 'M', 'kind': 'master'},
        'requestedByBrand': {'id': 'x', 'name': 'X'},
        'status': 'pending',
      });
      expect(r.isPending, isTrue);
      expect(r.master.isMaster, isTrue);
      expect(tierLabel('top_brand'), 'Top brand');
    });
  });

  group('mock trust repository', () {
    test('double-blind review flow and guards', () async {
      final repo = MockTrustRepository();
      final state = await repo.reviewState('app_04', side: 'creator');
      expect(state.eligible, isTrue);
      final r = await repo.submitReview('app_04', side: 'creator', scores: {'paymentTimeliness': 5, 'communication': 4, 'briefClarity': 4});
      expect(r.overall, 4.33);
      expect(r.revealed, isFalse);
      expect((await repo.reviewState('app_04', side: 'creator')).waiting, isTrue);
      await expectLater(
        repo.submitReview('app_04', side: 'creator', scores: {'paymentTimeliness': 5, 'communication': 4, 'briefClarity': 4}),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'ALREADY_REVIEWED')),
      );
      final notDone = MockDb.I.applications.values.firstWhere((a) => a.status != 'completed').id;
      await expectLater(
        repo.submitReview(notDone, side: 'creator', scores: {'paymentTimeliness': 5, 'communication': 4, 'briefClarity': 4}),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'NOT_COMPLETED')),
      );
      expect((await repo.reply('rv_x', 'Thanks')).replyText, 'Thanks');
      await expectLater(repo.reply('rv_x', 'Again'), throwsA(isA<ApiException>().having((e) => e.code, 'code', 'REPLY_EXISTS')));
    });

    test('reports, branches, appeals and reserved names', () async {
      final repo = MockTrustRepository();
      final receipt = await repo.report(targetType: 'page', targetId: 'p1', reason: 'fraud');
      expect(receipt.dueAt!.difference(DateTime.now()).inHours, inInclusiveRange(23, 24));
      await expectLater(
        repo.report(targetType: 'page', targetId: 'p1', reason: 'spam'),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'ALREADY_REPORTED')),
      );
      final branches = await repo.branches('velvet-collective');
      expect(branches.data, isNotEmpty);
      final mine = (await MockBrandPagesRepository().list()).firstWhere((p) => p.kind == 'independent');
      final req = await repo.requestBranch(mine.id, masterPageId: MockPagesStore.masterId);
      expect(req.isPending, isTrue);
      expect((await repo.branchRequests()).single.id, req.id);
      await expectLater(
        repo.requestBranch(mine.id, masterPageId: MockPagesStore.masterId),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'REQUEST_PENDING')),
      );
      await expectLater(
        repo.requestBranch(mine.id, masterPageId: mine.id),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'NOT_A_MASTER')),
      );
      MockTrustStore.I.enforcement.add(_suspension());
      final appealed = await repo.appeal('en_1', 'I disclosed every post with the paid tag.');
      expect(appealed.appeal!.status, 'open');
      await expectLater(repo.appeal('en_1', 'again and again and again'), throwsA(isA<ApiException>().having((e) => e.code, 'code', 'APPEAL_EXISTS')));
      await expectLater(
        MockBrandPagesRepository().create(const PageDraft(name: 'velvet  COLLECTIVE', categoryKey: 'beauty')),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'NAME_RESERVED')),
      );
      expect((await repo.verification(side: 'brand')).nextTier, 'trusted');
      expect((await repo.evaluate(side: 'creator')).currentTier, 'rising');
    });
  });

  group('monogram avatar', () {
    test('initials and stable hue', () {
      expect(pageInitials('Velvet Collective'), 'VC');
      expect(pageInitials('glow'), 'GL');
      expect(pageInitials('  '), '✦');
      expect(monogramGradient('page-1'), monogramGradient('page-1'));
      expect(monogramGradient('page-1').last, isNot(monogramGradient('page-2').last));
      expect(monogramGradient('x', hue360: 10), monogramGradient('y', hue360: 10));
    });

    testWidgets('PageAvatar falls back to the monogram with server initials', (tester) async {
      await pumpVelvet(tester, const PageAvatar(name: 'Rose House', seed: 'p1', fallback: AvatarFallback(initials: 'rh', seed: 40)));
      expect(find.byType(Monogram), findsOneWidget);
      expect(find.text('RH'), findsOneWidget);
      expect(find.bySemanticsLabel('Rose House'), findsOneWidget);
    });
  });

  group('trust widgets', () {
    testWidgets('stars, tier badge and rating summary render', (tester) async {
      var v = 0;
      await pumpVelvet(
        tester,
        StatefulBuilder(
          builder: (c, set) => Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              StarInput(label: 'Paid on time', value: v, onChanged: (n) => set(() => v = n)),
              const StarRow(value: 3.5),
              const TierBadge(tier: 'top_brand'),
              const TierBadge(tier: null),
            ],
          ),
        ),
      );
      await tester.tap(find.bySemanticsLabel('Paid on time 4 stars'));
      await tester.pump(const Duration(milliseconds: 400));
      expect(v, 4);
      expect(find.text('Top brand'), findsOneWidget);
      expect(find.bySemanticsLabel('3.5 out of 5 stars'), findsOneWidget);
    });

    testWidgets('rating summary shows average, histogram and criteria', (tester) async {
      final reviews = (await tester.runAsync(() => MockTrustRepository().creatorReviews('c_1')))!.data;
      await pumpVelvet(tester, SizedBox(width: 360, child: RatingSummary(reviews: reviews)));
      await tester.pump(const Duration(seconds: 1));
      expect(find.text('Content quality'), findsOneWidget);
      expect(find.text('${reviews.length} ratings'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('review tile replies once', (tester) async {
      await _pump(
        tester,
        const Scaffold(
          body: ReviewTile(review: Review(id: 'rv_t', reviewerName: 'Aanya', overall: 5, text: 'Lovely'), canReply: true),
        ),
      );
      await _settle(tester, steps: 6);
      await tester.tap(find.text('Reply'));
      await _settle(tester, steps: 6);
      await tester.enterText(find.byType(TextField).last, 'Thank you so much');
      await tester.tap(find.text('Post reply'));
      await _settle(tester, steps: 10);
      expect(find.text('Thank you so much'), findsOneWidget);
      expect(find.text('Reply'), findsNothing);
    });

    testWidgets('report sheet needs a reason and shows success', (tester) async {
      await _pump(
        tester,
        Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => showReportSheet(context, targetType: 'campaign', targetId: 'c9', targetName: 'Glow reel'),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      );
      await _settle(tester, steps: 4);
      await tester.tap(find.text('open'));
      await _settle(tester, steps: 6);
      expect(find.text('Report Glow reel'), findsOneWidget);
      expect(tester.widget<PillButton>(find.byKey(const ValueKey('report-submit'))).onPressed, isNull);
      await tester.tap(find.byKey(const ValueKey('reason-spam')));
      await tester.pump(const Duration(milliseconds: 200));
      await tester.tap(find.byKey(const ValueKey('report-submit')));
      await _settle(tester, steps: 10);
      expect(find.text('Thanks for telling us'), findsOneWidget);
    });

    testWidgets('path to verified lists criteria and re-checks', (tester) async {
      await _pump(tester, const Scaffold(body: SingleChildScrollView(child: PathToVerifiedCard(side: 'brand'))), stored: _brand);
      await _settle(tester);
      expect(find.text('Path to Trusted'), findsOneWidget);
      expect(find.text('Completed campaigns'), findsOneWidget);
      expect(find.textContaining('of 7 done'), findsOneWidget);
      await tester.tap(find.text('Re-check now'));
      await _settle(tester, steps: 8);
      expect(tester.takeException(), isNull);
    });

    testWidgets('rate collab: form, then sealed waiting state', (tester) async {
      await _pump(tester, const Scaffold(body: SingleChildScrollView(child: RateCollabCard(applicationId: 'app_04', side: 'creator'))));
      await _settle(tester);
      expect(find.text('Rate this collab'), findsOneWidget);
      for (final label in ['Paid on time', 'Communication', 'Clear brief']) {
        await tester.tap(find.bySemanticsLabel('$label 5 stars'));
        await tester.pump(const Duration(milliseconds: 100));
      }
      await tester.tap(find.byKey(const ValueKey('rate-submit')));
      await _settle(tester, steps: 14);
      expect(find.text('Your rating is sealed'), findsOneWidget);
      expect(find.textContaining('Waiting for the brand'), findsOneWidget);
    });

    testWidgets('enforcement banner and limited guard', (tester) async {
      MockTrustStore.I.enforcement.add(_suspension());
      await _pump(
        tester,
        Consumer(
          builder: (context, ref, _) => Scaffold(
            body: Column(
              children: [
                const EnforcementBanner(),
                TextButton(onPressed: () => guardLimited(context, ref), child: const Text('apply')),
              ],
            ),
          ),
        ),
      );
      await _settle(tester);
      expect(find.byKey(const ValueKey('enforcement-banner')), findsOneWidget);
      expect(find.text('Account suspended'), findsOneWidget);
      await tester.tap(find.text('apply'));
      await _settle(tester, steps: 6);
      expect(find.text('This is limited for now'), findsOneWidget);
    });
  });

  group('§18 screens', () {
    testWidgets('account status: appeal validates then submits', (tester) async {
      MockTrustStore.I.enforcement.add(_suspension());
      await _pump(tester, const AccountStatusScreen());
      await _settle(tester);
      expect(find.text('Your account suspended'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('appeal-open')));
      await _settle(tester, steps: 4);
      await tester.enterText(find.descendant(of: find.byKey(const ValueKey('appeal-text')), matching: find.byType(TextField)), 'too short');
      await tester.tap(find.byKey(const ValueKey('appeal-submit')));
      await _settle(tester, steps: 4);
      expect(find.text('Write at least 20 characters'), findsOneWidget);
      await tester.enterText(
        find.descendant(of: find.byKey(const ValueKey('appeal-text')), matching: find.byType(TextField)),
        'Every post carried the paid partnership label.',
      );
      await tester.tap(find.byKey(const ValueKey('appeal-submit')));
      await _settle(tester, steps: 10);
      expect(find.text('Appeal under review'), findsOneWidget);
    });

    testWidgets('account status empty state', (tester) async {
      await _pump(tester, const AccountStatusScreen());
      await _settle(tester);
      expect(find.text('All good'), findsOneWidget);
    });

    testWidgets('master page shows branches tab and branch link', (tester) async {
      await _pump(tester, const BrandPageScreen(slug: 'velvet-collective'));
      await _settle(tester);
      expect(find.text('Master page'), findsOneWidget);
      expect(find.text('Top brand'), findsOneWidget);
      await tester.tap(find.text('Branches'));
      await _settle(tester, steps: 10);
      expect(find.textContaining('followers'), findsWidgets);
      expect(tester.takeException(), isNull);
    });

    testWidgets('request branch sheet finds masters and sends', (tester) async {
      await _pump(tester, const SizedBox(), stored: _brand);
      final page = (await tester.runAsync(() => MockBrandPagesRepository().list()))!.firstWhere((p) => p.kind == 'independent');
      await _pump(
        tester,
        Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: TextButton(onPressed: () => showRequestBranchSheet(context, pageId: page.id), child: const Text('open')),
            ),
          ),
        ),
        stored: _brand,
      );
      await _settle(tester, steps: 6);
      await tester.tap(find.text('open'));
      await _settle(tester, steps: 6);
      await tester.enterText(find.descendant(of: find.byKey(const ValueKey('master-search')), matching: find.byType(TextField)), 'velvet');
      await tester.testTextInput.receiveAction(TextInputAction.search);
      await _settle(tester, steps: 10);
      await tester.tap(find.byKey(const ValueKey('master-${MockPagesStore.masterId}')));
      await tester.pump(const Duration(milliseconds: 200));
      await tester.tap(find.byKey(const ValueKey('branch-submit')));
      await _settle(tester, steps: 10);
      expect(find.text('Request sent'), findsOneWidget);
    });

    testWidgets('branch requests screen lists statuses', (tester) async {
      await _pump(tester, const SizedBox(), stored: _brand);
      final page = (await tester.runAsync(() => MockBrandPagesRepository().list()))!.firstWhere((p) => p.kind == 'independent');
      await tester.runAsync(() => MockTrustRepository().requestBranch(page.id, masterPageId: MockPagesStore.masterId));
      await _pump(tester, const BranchRequestsScreen(), stored: _brand);
      await _settle(tester);
      expect(find.text('Waiting for review'), findsOneWidget);
    });
  });
}
