import '../../models/models.dart';
import '../../network/api_exception.dart';
import '../../storage/token_store.dart';
import '../repositories.dart';
import 'mock_db.dart';

class MockPagesStore {
  MockPagesStore._();
  static final MockPagesStore I = MockPagesStore._();

  final MockDb _db = MockDb.I;
  final Map<String, BrandPage> pages = {};
  final Map<String, String> campaignPage = {};
  final Set<String> saved = {};
  final Set<String> follows = {};
  bool _seeded = false;
  int _seq = 0;

  static const otherBrandId = 'b_partner';

  Future<void> ready([int ms = 200]) async {
    await _db.ready;
    _seed();
    await MockDb.latency(ms);
  }

  static String slugOf(String name) => name.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-+|-+$'), '');

  void _seed() {
    if (_seeded) return;
    _seeded = true;
    var i = 0;
    for (final b in _db.brands.values) {
      final id = 'pg_${b.id}';
      final mine = b.id == _db.brandId;
      pages[id] = BrandPage(
        summary: PageSummary(
          id: id,
          slug: slugOf(b.name),
          name: b.name,
          logoUrl: b.logoUrl,
          categoryKey: b.category,
          verified: b.verified,
          followersCount: 1200 + (i * 731) % 9000,
          kind: i == 1 ? 'branch' : 'independent',
          parentPageId: i == 1 ? masterId : null,
          tier: b.verified ? 'verified' : null,
          rating: RatingAggregate(average: 4.2 + (i % 4) / 10, count: 3 + i),
        ),
        coverUrl: b.coverUrl,
        bio: b.about,
        website: b.website,
        socials: PageSocials(instagram: '@${slugOf(b.name).replaceAll('-', '')}'),
        brands: [PageBrand(id: b.id, name: b.name, logoUrl: b.logoUrl, verified: b.verified)],
        createdAt: DateTime(2025, 1 + i % 12, 1 + i % 27),
        myRole: mine ? 'owner' : null,
        accounts: mine ? [PageAccount(brandId: b.id, name: b.name, logoUrl: b.logoUrl, role: 'owner', addedAt: DateTime(2025))] : const [],
      );
      i++;
    }
    pages[masterId] = BrandPage(
      summary: const PageSummary(
        id: masterId,
        slug: 'velvet-collective',
        name: 'Velvet Collective',
        categoryKey: 'lifestyle',
        verified: true,
        followersCount: 48200,
        kind: 'master',
        tier: 'top_brand',
        rating: RatingAggregate(average: 4.7, count: 41),
      ),
      bio: 'The house of Velvet Collective and its regional branches.',
      brands: const [],
      createdAt: DateTime(2024, 6, 1),
      branchesCount: 1,
    );
    for (final c in _db.campaigns.values) {
      campaignPage[c.id] = 'pg_${c.brand.id}';
    }
  }

  static const masterId = 'pg_master_velvet';

  List<BrandPage> branchesOf(String masterPageId) => pages.values.where((p) => p.summary.parentPageId == masterPageId).toList();

  BrandPage? bySlug(String slug) {
    for (final p in pages.values) {
      if (p.slug == slug) return p;
    }
    return null;
  }

  BrandPage withLive(BrandPage p) {
    final live = _db.campaigns.values.where((c) => c.status == 'live' && campaignPage[c.id] == p.id).length;
    return BrandPage(
      summary: p.summary,
      coverUrl: p.coverUrl,
      bio: p.bio,
      website: p.website,
      socials: p.socials,
      campaignsCount: live,
      following: follows.contains(p.id),
      brands: p.brands,
      createdAt: p.createdAt,
      myRole: p.myRole,
      accounts: p.accounts,
      parent: p.summary.parentPageId == null ? null : pages[p.summary.parentPageId]?.summary,
      branchesCount: p.isMaster ? branchesOf(p.id).length : 0,
      status: p.status,
    );
  }

  FeedItem item(Campaign c) {
    final p = pages[campaignPage[c.id]];
    return FeedItem(
      id: c.id,
      title: c.title,
      coverUrl: c.coverUrl,
      type: c.type,
      contentType: c.contentType,
      budgetPaise: c.budgetPaise,
      productValuePaise: c.productValuePaise,
      deliverables: c.deliverables,
      slots: c.slots,
      slotsFilled: c.slotsFilled,
      applicantsCount: c.applicantsCount,
      deadline: c.deadline,
      categoryKey: c.category,
      publishedAt: c.publishedAt ?? c.createdAt,
      creditCost: c.creditCost,
      page: p?.summary,
      brand: PageBrand(id: c.brand.id, name: c.brand.name, logoUrl: c.brand.logoUrl, verified: c.brand.verified),
      saved: saved.contains(c.id),
      hasApplied: c.hasApplied ?? false,
    );
  }

  List<Campaign> get live =>
      _db.campaigns.values.where((c) => c.status == 'live').toList()
        ..sort((a, b) => (b.publishedAt ?? b.createdAt ?? DateTime(0)).compareTo(a.publishedAt ?? a.createdAt ?? DateTime(0)));

  CursorList<FeedItem> slice(List<FeedItem> all, String? cursor, int limit) {
    final start = int.tryParse(cursor ?? '') ?? 0;
    final end = (start + limit).clamp(0, all.length);
    return CursorList(data: all.sublist(start.clamp(0, all.length), end), nextCursor: end < all.length ? '$end' : null, limit: limit);
  }

  String nextId(String prefix) => '${prefix}_new_${_seq++}';

  List<BrandPage> get managed => pages.values.where((p) => p.accounts.any((a) => a.brandId == _db.brandId)).map(withLive).toList();

  void reset() {
    pages.clear();
    campaignPage.clear();
    saved.clear();
    follows.clear();
    _seeded = false;
  }
}

final MockPagesStore _s = MockPagesStore.I;

String mockKindFor(String identifier) {
  final id = identifier.toLowerCase();
  if (id.contains('dual') || id.contains('both')) return 'dual';
  if (id.contains('brand') || id.contains('@velvet') || id.endsWith('.co') || id.contains('team')) return 'brand_member';
  return 'creator';
}

class MockSessionRepository implements SessionRepository {
  MockSessionRepository(this._tokens);
  final TokenStore _tokens;

  @override
  Future<AppSession> session() async {
    await _s.ready(120);
    final at = await _tokens.accessToken;
    if (at == null) throw const ApiException(status: 401, code: ApiException.unauthorized, message: 'Not signed in.');
    final db = MockDb.I;
    final dual = at.contains('dual');
    final brand = dual || at.contains('brand');
    final creator = dual || !brand;
    final myBrand = db.brands[db.brandId];
    final memberships = <BrandMembership>[
      if (brand)
        BrandMembership(
          brandId: db.brandId,
          name: myBrand?.name ?? 'My brand',
          logoUrl: myBrand?.logoUrl,
          role: 'owner',
          active: !at.contains(MockPagesStore.otherBrandId),
          pages: [
            for (final p in _s.managed)
              MembershipPage(id: p.id, slug: p.slug, name: p.name, logoUrl: p.logoUrl, verified: p.verified, role: p.myRole ?? 'owner'),
          ],
        ),
      if (dual)
        BrandMembership(
          brandId: MockPagesStore.otherBrandId,
          name: 'Rosewater Studio',
          role: 'admin',
          active: at.contains(MockPagesStore.otherBrandId),
        ),
    ];
    final c = db.me;
    return AppSession(
      user: SessionUser(
        id: creator ? 'u_${c.id}' : 'u_brand',
        kind: brand && !creator ? 'brand_member' : 'creator',
        name: creator ? c.name : 'Brand owner',
      ),
      roles: [if (creator) 'creator', if (brand) 'brand'],
      primaryRole: creator ? 'creator' : 'brand',
      creator: creator ? SessionCreator(id: c.id, name: c.name, avatarUrl: c.avatarUrl, onboardingStage: 'complete') : null,
      brandMemberships: memberships,
      onboardingStage: 'complete',
    );
  }

  @override
  Future<AuthTokens> switchBrand(String brandId) async {
    await _s.ready(200);
    final at = await _tokens.accessToken ?? '';
    final base = at.contains('dual') ? 'dual' : 'brand_member';
    final suffix = brandId == MockPagesStore.otherBrandId ? '-${MockPagesStore.otherBrandId}' : '';
    final db = MockDb.I;
    return AuthTokens(
      accessToken: 'mock-access-$base$suffix',
      refreshToken: 'mock-refresh-$base$suffix',
      expiresIn: 900,
      user: Me(
        id: 'u_brand',
        kind: 'brand_member',
        name: 'Brand owner',
        brandId: brandId == MockPagesStore.otherBrandId ? brandId : db.brandId,
        brandRole: 'owner',
      ),
    );
  }
}

class MockFeedRepository implements FeedRepository {
  @override
  Future<CursorList<FeedItem>> feed(FeedQuery query, {String? cursor, int limit = 20}) async {
    await _s.ready();
    final q = query.q?.trim().toLowerCase() ?? '';
    final all = _s.live
        .where((c) {
          if (query.type != null && c.type != query.type) return false;
          if (query.category != null && c.category.toLowerCase() != query.category!.toLowerCase()) return false;
          if (q.isNotEmpty && !c.title.toLowerCase().contains(q) && !c.brand.name.toLowerCase().contains(q)) return false;
          return true;
        })
        .map(_s.item)
        .toList();
    if (all.length > 3 && q.isEmpty) {
      final promo = all.last;
      all.insert(
        2,
        FeedItem.fromJson({
          ...promo.toJson(),
          'id': promo.id,
          'sponsored': true,
          'boostId': 'bo_feed_${promo.id}',
          'label': 'Sponsored',
          'urgent': true,
        }),
      );
      all.removeLast();
    }
    return _s.slice(all, cursor, limit);
  }

  @override
  Future<CursorList<FeedItem>> saved({String? cursor, int limit = 20}) async {
    await _s.ready();
    return _s.slice(_s.live.where((c) => _s.saved.contains(c.id)).map(_s.item).toList(), cursor, limit);
  }

  @override
  Future<bool> save(String campaignId) async {
    await _s.ready(120);
    _s.saved.add(campaignId);
    return true;
  }

  @override
  Future<bool> unsave(String campaignId) async {
    await _s.ready(120);
    _s.saved.remove(campaignId);
    return false;
  }

  @override
  Future<SearchResults> search(String q, {String type = 'all', int limit = 10}) async {
    await _s.ready();
    final needle = q.trim().toLowerCase();
    if (needle.isEmpty) return const SearchResults();
    final pages = type == 'campaigns'
        ? <PageSummary>[]
        : _s.pages.values
              .where((p) => p.name.toLowerCase().contains(needle) || p.categoryKey.toLowerCase().contains(needle))
              .map((p) => p.summary)
              .take(limit)
              .toList();
    final campaigns = type == 'pages'
        ? <FeedItem>[]
        : _s.live
              .where((c) => c.title.toLowerCase().contains(needle) || c.brand.name.toLowerCase().contains(needle))
              .map(_s.item)
              .take(limit)
              .toList();
    final creators = type != 'all'
        ? <CreatorPublic>[]
        : MockDb.I.creators.values
              .where((c) => c.name.toLowerCase().contains(needle) || c.handle.toLowerCase().contains(needle))
              .take(limit)
              .toList();
    return SearchResults(pages: pages, campaigns: campaigns, creators: creators);
  }
}

class MockPagesRepository implements PagesRepository {
  BrandPage _find(String slug) {
    final p = _s.bySlug(slug);
    if (p == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Page not found.');
    return p;
  }

  @override
  Future<BrandPage> page(String slug) async {
    await _s.ready();
    return _s.withLive(_find(slug));
  }

  @override
  Future<CursorList<FeedItem>> campaigns(String slug, {String? cursor, int limit = 20}) async {
    await _s.ready();
    final p = _find(slug);
    return _s.slice(_s.live.where((c) => _s.campaignPage[c.id] == p.id).map(_s.item).toList(), cursor, limit);
  }

  FollowResult _set(String slug, bool on) {
    final p = _find(slug);
    final was = _s.follows.contains(p.id);
    if (on) {
      _s.follows.add(p.id);
    } else {
      _s.follows.remove(p.id);
    }
    final count = p.followersCount + (on == was ? 0 : (on ? 1 : -1));
    _s.pages[p.id] = p.copyWith(followersCount: count);
    return FollowResult(following: on, followersCount: count);
  }

  @override
  Future<FollowResult> follow(String slug) async {
    await _s.ready(120);
    return _set(slug, true);
  }

  @override
  Future<FollowResult> unfollow(String slug) async {
    await _s.ready(120);
    return _set(slug, false);
  }

  @override
  Future<Paged<PageSummary>> following({int page = 1, int pageSize = 20}) async {
    await _s.ready();
    final list = _s.pages.values.where((p) => _s.follows.contains(p.id)).map((p) => p.summary).toList();
    return Paged(data: list, page: 1, pageSize: pageSize, total: list.length);
  }
}

class MockBrandPagesRepository implements BrandPagesRepository {
  BrandPage _mine(String id) {
    final p = _s.pages[id];
    if (p == null || p.myRole == null) throw const ApiException(status: 404, code: 'NOT_FOUND', message: 'Page not found.');
    return p;
  }

  @override
  Future<List<BrandPage>> list() async {
    await _s.ready();
    return _s.managed;
  }

  @override
  Future<BrandPage> get(String id) async {
    await _s.ready();
    return _s.withLive(_mine(id));
  }

  @override
  Future<BrandPage> create(PageDraft draft) async {
    await _s.ready(300);
    final slug = draft.slug?.isNotEmpty == true ? draft.slug! : MockPagesStore.slugOf(draft.name);
    final nameKey = draft.name.toLowerCase().replaceAll(RegExp(r'\s+'), '');
    if (_s.pages.values.any((p) => p.isMaster && p.name.toLowerCase().replaceAll(RegExp(r'\s+'), '') == nameKey)) {
      throw const ApiException(status: 409, code: 'NAME_RESERVED', message: 'That name belongs to a master page.');
    }
    if (_s.bySlug(slug) != null) throw const ApiException(status: 409, code: 'SLUG_TAKEN', message: 'That page link is taken.');
    final db = MockDb.I;
    final b = db.brands[db.brandId];
    final id = _s.nextId('pg');
    final p = BrandPage(
      summary: PageSummary(id: id, slug: slug, name: draft.name, categoryKey: draft.categoryKey),
      bio: draft.bio,
      website: draft.website,
      socials: draft.socials,
      brands: [PageBrand(id: db.brandId, name: b?.name ?? 'My brand', logoUrl: b?.logoUrl)],
      createdAt: DateTime.now(),
      myRole: 'owner',
      accounts: [
        PageAccount(brandId: db.brandId, name: b?.name ?? 'My brand', logoUrl: b?.logoUrl, role: 'owner', addedAt: DateTime.now()),
      ],
    );
    _s.pages[id] = p;
    return p;
  }

  @override
  Future<BrandPage> update(String id, Map<String, dynamic> patch) async {
    await _s.ready(300);
    final p = _mine(id);
    final socials = patch['socials'] is Map ? PageSocials.fromJson(Map<String, dynamic>.from(patch['socials'] as Map)) : p.socials;
    final next = BrandPage(
      summary: PageSummary(
        id: p.id,
        slug: (patch['slug'] as String?) ?? p.slug,
        name: (patch['name'] as String?) ?? p.name,
        logoUrl: p.logoUrl,
        categoryKey: (patch['categoryKey'] as String?) ?? p.categoryKey,
        verified: p.verified,
        followersCount: p.followersCount,
        kind: p.kind,
        parentPageId: p.summary.parentPageId,
        tier: p.tier,
        rating: p.rating,
      ),
      coverUrl: p.coverUrl,
      bio: patch.containsKey('bio') ? patch['bio'] as String? : p.bio,
      website: patch.containsKey('website') ? patch['website'] as String? : p.website,
      socials: socials,
      brands: p.brands,
      createdAt: p.createdAt,
      myRole: p.myRole,
      accounts: p.accounts,
      status: p.status,
    );
    _s.pages[id] = next;
    return _s.withLive(next);
  }

  @override
  Future<BrandPage> linkAccount(String id, {required String brandId, required String role}) async {
    await _s.ready(300);
    final p = _mine(id);
    final accounts = [
      for (final a in p.accounts)
        if (a.brandId != brandId) a,
      PageAccount(
        brandId: brandId,
        name: brandId == MockPagesStore.otherBrandId ? 'Rosewater Studio' : 'Brand $brandId',
        role: role,
        addedAt: DateTime.now(),
      ),
    ];
    final next = p.copyWith(accounts: accounts);
    _s.pages[id] = next;
    return _s.withLive(next);
  }

  @override
  Future<BrandPage> unlinkAccount(String id, String brandId) async {
    await _s.ready(300);
    final p = _mine(id);
    final remaining = p.accounts.where((a) => a.brandId != brandId).toList();
    if (!remaining.any((a) => a.isOwner)) {
      throw const ApiException(status: 409, code: 'LAST_OWNER', message: 'A page needs at least one owner.');
    }
    final next = p.copyWith(accounts: remaining);
    _s.pages[id] = next;
    return _s.withLive(next);
  }
}
