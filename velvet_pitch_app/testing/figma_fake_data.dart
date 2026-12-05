import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_pages_repositories.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_store_repository.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_trust_repository.dart';
import 'package:velvet_pitch_app/core/repositories/public_creator_repository.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';
import 'package:velvet_pitch_app/social/social_models.dart';
import 'package:velvet_pitch_app/social/social_repository.dart';

Future<void> seedFigmaFakeData() async {
  final pages = MockPagesStore.I;
  await pages.ready(0);
  pages.saved.addAll(pages.live.take(5).map((c) => c.id));
  pages.follows.addAll(pages.pages.keys.take(6));
  final social = MockSocialStore.I;
  await social.ready(0);
  final creator = figmaPostsCreator();
  if (creator == null || social.posts.any((p) => p.id.startsWith('post_fig_'))) return;
  final author = social.creatorAuthor(creator);
  final covers = MockDb.I.campaigns.values.map((c) => c.coverUrl).whereType<String>().toList();
  final now = DateTime.now();
  const texts = [
    'Diwali edit shoot for @kaya-cosmetics wrapped in Jaipur. Kajal, gold and a lot of marigolds.',
    'Thank you Mumbai! 2,400 of you came to the Phoenix Palladium pop-up this weekend!',
    'Monsoon street-style series, episode 3: Bandra lanes at 6am. Which look is your favourite?',
    'Golden hour at Marine Drive with Ananya Iyer. Shot on a 35mm, no edits',
    'Behind the scenes with Ananya Iyer and Rohan Mehta on set for the Glow Serum launch',
  ];
  for (var i = 0; i < texts.length; i++) {
    social.posts.insert(
      i,
      Post(
        id: 'post_fig_${i + 1}',
        author: author,
        text: texts[i],
        media: [
          if (covers.isNotEmpty)
            for (var k = 0; k < (i.isEven ? 1 : 2); k++) PostMedia(type: 'image', url: covers[(i + k) % covers.length], key: 'mock/post_fig_$i/$k.jpg'),
        ],
        mentions: social.mentionsIn(texts[i]),
        counts: PostCounts(reactions: 184 + i * 97, comments: 12 + i * 5, shares: 6 + i * 3, byType: {'like': 90 + i * 40, 'heart': 70 + i * 30, 'fire': 24 + i * 27}),
        canEdit: false,
        createdAt: now.subtract(Duration(hours: 2 + i * 14)),
      ),
    );
  }
}

CreatorProfile? figmaPostsCreator() =>
    MockDb.I.creators.values.where((c) => normalizeHandle(c.handle) == 'aaravshoots').firstOrNull ?? MockDb.I.creators.values.firstOrNull;

Future<void> seedFigmaSessionData() async {
  final db = MockDb.I;
  final campaigns = db.campaigns.values.where((c) => c.brand.id == db.brandId).toList();
  final creators = db.creators.values.toList();
  const notes = [
    'Loved the brief. I shoot skincare routines weekly for a 180k Mumbai audience.',
    'Can deliver two reels and a carousel within 5 days of product receipt.',
    'My GRWM series averages 6% engagement, would love to feature this launch.',
    'Based in Bengaluru, happy to do an in-store visit as part of the deliverables.',
    'Previously worked with Nykaa and Sugar on similar launches.',
    'Bilingual Hindi and English content, strong Tier 2 city reach.',
  ];
  if (campaigns.isNotEmpty && creators.isNotEmpty) {
    for (var i = 0; i < notes.length; i++) {
      final c = campaigns[i % campaigns.length];
      db.applications['app_fig_${i + 1}'] = Application(
        id: 'app_fig_${i + 1}',
        campaign: c,
        creator: creators[(i * 3 + 1) % creators.length],
        status: i.isEven ? 'applied' : 'under_review',
        appliedAt: DateTime.now().subtract(Duration(hours: 3 + i * 9)),
        note: notes[i],
        creditCost: c.creditCost,
      );
    }
  }
  final store = MockStoreState.I;
  final now = DateTime.now();
  const items = [
    ('gem_pack', 'Starter Gems', 'apple', 9900),
    ('subscription', 'Velvet Pro Monthly', 'web', 49900),
    ('bundle', 'Creator Launch Bundle', 'google', 149900),
    ('gem_pack', 'Popular Gems', 'web', 29900),
    ('boost', 'Profile Boost 7 days', 'apple', 19900),
  ];
  for (var i = 0; i < items.length; i++) {
    final it = items[i];
    store.orders.add(
      StoreOrder(
        id: 'so_fig_${i + 1}',
        itemType: it.$1,
        itemName: it.$2,
        channel: it.$3,
        totalPaise: it.$4,
        invoiceId: 'VP-STORE-${2041 + i}',
        createdAt: now.subtract(Duration(days: 1 + i * 6, hours: i * 3)),
      ),
    );
  }
  final pages = MockPagesStore.I;
  await pages.ready(0);
  final trust = MockTrustStore.I;
  final master = pages.pages.values.where((p) => p.isMaster).firstOrNull;
  if (master == null || trust.requests.any((r) => r.id.startsWith('br_fig_'))) return;
  final others = pages.pages.values.where((p) => !p.isMaster && !p.isBranch).take(4).toList();
  const messages = [
    'We run the Pune flagship store and would love to sit under the Velvet Collective umbrella.',
    'Regional team for Delhi NCR, same founders, separate GST.',
    'Our Bengaluru studio handles all South India campaigns.',
    'Requesting branch status for festive season co-marketing.',
  ];
  const statuses = ['pending', 'pending', 'approved', 'rejected'];
  for (var i = 0; i < others.length; i++) {
    final p = others[i];
    trust.requests.add(
      BranchRequest(
        id: 'br_fig_${i + 1}',
        page: p.summary,
        master: master.summary,
        requestedByBrandName: p.brands.isEmpty ? p.name : p.brands.first.name,
        message: messages[i],
        status: statuses[i],
        decidedByKind: statuses[i] == 'pending' ? null : 'master',
        reason: statuses[i] == 'rejected' ? 'Category does not match the master page.' : null,
        createdAt: now.subtract(Duration(hours: 5 + i * 20)),
        decidedAt: statuses[i] == 'pending' ? null : now.subtract(Duration(hours: 2 + i * 10)),
      ),
    );
  }
}

class _FigmaBrandTokens extends TokenStore {
  @override
  Future<String?> get accessToken async => 'mock-access-brand_member';
}

Future<StoreCatalog> figmaGuestCatalog(Future<StoreCatalog> base) async {
  final c = await base;
  final brand = await MockStoreRepository(_FigmaBrandTokens()).catalog(channel: c.channel);
  return StoreCatalog(channel: c.channel, packs: c.packs, plans: [...c.plans, ...brand.plans], boosts: c.boosts, offers: c.offers);
}
