import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/network/api_exception.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_pages_repositories.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('§17 DTOs', () {
    test('FeedItem parses page, brand and flags', () {
      final f = FeedItem.fromJson({
        'id': 'c1',
        'title': 'Glow reel',
        'type': 'paid',
        'budgetPaise': 2500000,
        'deliverables': ['1 reel', '2 stories'],
        'slots': 4,
        'slotsFilled': 1,
        'publishedAt': '2026-11-20T10:00:00Z',
        'creditCost': 3,
        'page': {'id': 'p1', 'slug': 'glow', 'name': 'Glow Co', 'verified': true, 'followersCount': 120},
        'brand': {'id': 'b1', 'name': 'Glow Brand'},
        'saved': true,
        'hasApplied': false,
      });
      expect(f.authorName, 'Glow Co');
      expect(f.authorVerified, isTrue);
      expect(f.valuePaise, 2500000);
      expect(f.saved, isTrue);
      expect(f.copyWith(saved: false).saved, isFalse);
      expect(FeedItem.fromJson(f.toJson()).page?.slug, 'glow');
    });

    test('FeedItem without a page falls back to the brand', () {
      final f = FeedItem.fromJson({
        'id': 'c2',
        'title': 'Barter',
        'type': 'barter',
        'productValuePaise': 100,
        'brand': {'id': 'b1', 'name': 'Rose', 'verified': true},
      });
      expect(f.page, isNull);
      expect(f.authorName, 'Rose');
      expect(f.authorVerified, isTrue);
      expect(f.valuePaise, 100);
    });

    test('CursorList exposes next cursor', () {
      final l = CursorList.fromJson({
        'data': [
          {'id': 'p', 'slug': 's', 'name': 'n'},
        ],
        'meta': {'nextCursor': 'abc', 'limit': 1},
      }, PageSummary.fromJson);
      expect(l.data.single.slug, 's');
      expect(l.hasMore, isTrue);
      expect(CursorList.fromJson({'data': [], 'meta': {'nextCursor': null}}, PageSummary.fromJson).hasMore, isFalse);
    });

    test('BrandPageManaged keeps role and accounts', () {
      final p = BrandPage.fromJson({
        'id': 'p1',
        'slug': 'glow',
        'name': 'Glow',
        'socials': {'instagram': '@glow'},
        'myRole': 'owner',
        'accounts': [
          {'brandId': 'b1', 'name': 'Glow', 'role': 'owner'},
        ],
        'brands': [
          {'id': 'b1', 'name': 'Glow'},
        ],
      });
      expect(p.isOwner, isTrue);
      expect(p.accounts.single.isOwner, isTrue);
      expect(p.socials.entries['Instagram'], '@glow');
      expect(p.copyWith(following: true, followersCount: 9).followersCount, 9);
    });

    test('Session decides when a chooser is needed', () {
      final single = AppSession.fromJson({
        'user': {'id': 'u', 'kind': 'creator', 'name': 'A'},
        'roles': ['creator'],
        'primaryRole': 'creator',
        'brandMemberships': [],
      });
      expect(single.needsChoice, isFalse);
      final dual = AppSession.fromJson({
        'user': {'id': 'u', 'kind': 'creator', 'name': 'A'},
        'roles': ['creator', 'brand'],
        'brandMemberships': [
          {
            'brandId': 'b1',
            'name': 'B',
            'role': 'owner',
            'active': true,
            'pages': [
              {'id': 'p', 'slug': 's', 'name': 'P', 'role': 'owner'},
            ],
          },
        ],
      });
      expect(dual.needsChoice, isTrue);
      expect(dual.activeBrand?.brandId, 'b1');
      expect(dual.activeBrand?.pages.single.role, 'owner');
    });

    test('Campaign carries pageId and page; CampaignDraft sends pageId', () {
      final c = Campaign.fromJson({
        'id': 'c',
        'title': 't',
        'brand': {'id': 'b', 'name': 'B'},
        'page': {'id': 'p9', 'slug': 'x', 'name': 'X'},
      });
      expect(c.pageId, 'p9');
      expect(c.copyWith(status: 'paused').page?.slug, 'x');
      expect(const CampaignDraft(title: 't', type: 'paid', contentType: 'reel', slots: 1, pageId: 'p9').toJson()['pageId'], 'p9');
    });
  });

  group('mock §17 repositories', () {
    setUp(() {
      FlutterSecureStorage.setMockInitialValues({});
      MockPagesStore.I.reset();
    });

    test('feed pages with a cursor until done', () async {
      final repo = MockFeedRepository();
      final first = await repo.feed(kFeedAll, limit: 2);
      expect(first.data.length, lessThanOrEqualTo(2));
      if (first.hasMore) {
        final next = await repo.feed(kFeedAll, cursor: first.nextCursor, limit: 2);
        expect(next.data.first.id, isNot(first.data.first.id));
      }
      expect(first.data.every((f) => f.page != null), isTrue);
    });

    test('save and unsave are idempotent and show in saved feed', () async {
      final repo = MockFeedRepository();
      final id = (await repo.feed(kFeedAll)).data.first.id;
      expect(await repo.save(id), isTrue);
      expect(await repo.save(id), isTrue);
      expect((await repo.saved()).data.map((e) => e.id), contains(id));
      expect(await repo.unsave(id), isFalse);
      expect((await repo.saved()).data, isEmpty);
    });

    test('search finds pages and campaigns', () async {
      final repo = MockFeedRepository();
      final name = (await repo.feed(kFeedAll)).data.first.authorName;
      final r = await repo.search(name.substring(0, 3));
      expect(r.isEmpty, isFalse);
      expect((await repo.search('')).isEmpty, isTrue);
      expect((await repo.search(name, type: 'pages')).campaigns, isEmpty);
    });

    test('follow updates followers count; missing page is NOT_FOUND', () async {
      final feed = MockFeedRepository();
      final pages = MockPagesRepository();
      final slug = (await feed.feed(kFeedAll)).data.first.page!.slug;
      final before = await pages.page(slug);
      final on = await pages.follow(slug);
      expect(on.following, isTrue);
      expect(on.followersCount, before.followersCount + 1);
      expect((await pages.page(slug)).following, isTrue);
      expect((await pages.following()).data.map((p) => p.slug), contains(slug));
      final off = await pages.unfollow(slug);
      expect(off.followersCount, before.followersCount);
      expect((await pages.campaigns(slug)).data, isNotEmpty);
      await expectLater(pages.page('nope-404'), throwsA(isA<ApiException>().having((e) => e.code, 'code', 'NOT_FOUND')));
    });

    test('brand pages: create, edit, link and unlink with last-owner guard', () async {
      final repo = MockBrandPagesRepository();
      final mine = await repo.list();
      expect(mine, isNotEmpty);
      final created = await repo.create(const PageDraft(name: 'Velvet Rose Studio', categoryKey: 'beauty'));
      expect(created.slug, 'velvet-rose-studio');
      expect(created.isOwner, isTrue);
      await expectLater(
        repo.create(const PageDraft(name: 'Velvet Rose Studio', categoryKey: 'beauty')),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'SLUG_TAKEN')),
      );
      final edited = await repo.update(created.id, {'bio': 'Pink everything'});
      expect(edited.bio, 'Pink everything');
      final linked = await repo.linkAccount(created.id, brandId: MockPagesStore.otherBrandId, role: 'editor');
      expect(linked.accounts.length, 2);
      final unlinked = await repo.unlinkAccount(created.id, MockPagesStore.otherBrandId);
      expect(unlinked.accounts.length, 1);
      await expectLater(
        repo.unlinkAccount(created.id, unlinked.accounts.single.brandId),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'LAST_OWNER')),
      );
    });

    test('session reflects token kind and switch-brand reissues tokens', () async {
      final store = TokenStore();
      final repo = MockSessionRepository(store);
      await store.save(accessToken: 'mock-access-creator', refreshToken: 'r');
      expect((await repo.session()).roles, ['creator']);
      await store.save(accessToken: 'mock-access-brand_member', refreshToken: 'r');
      expect((await repo.session()).roles, ['brand']);
      await store.save(accessToken: 'mock-access-dual', refreshToken: 'r');
      final dual = await repo.session();
      expect(dual.needsChoice, isTrue);
      final t = await repo.switchBrand(MockPagesStore.otherBrandId);
      expect(t.accessToken, contains(MockPagesStore.otherBrandId));
      expect(mockKindFor('dual@velvet.in'), 'dual');
      expect(mockKindFor('owner@brand.co'), 'brand_member');
      expect(mockKindFor('me@gmail.com'), 'creator');
    });
  });
}
