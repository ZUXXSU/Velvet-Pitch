import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_db.dart';
import 'package:velvet_pitch_app/core/repositories/mock/mock_repositories.dart';
import 'package:velvet_pitch_app/core/storage/token_store.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() async {
    FlutterSecureStorage.setMockInitialValues({});
    await MockDb.I.ready;
  });

  group('rupees in assets become paise in models', () {
    test('payout summary is rupees x 100', () async {
      final p = await MockPayoutsRepository().payouts();
      expect(p.summary.lifetimeEarningsPaise, 48600000);
      expect(p.summary.pendingPaise, 5310000);
      expect(p.summary.thisMonthPaise, 6884000);
      expect(p.summary.avgCycleDays, 22);
    });

    test('payout rows split gross into commission, TDS and net exactly', () async {
      final p = await MockPayoutsRepository().payouts();
      final all = [...p.upcoming, ...p.history];
      expect(all, isNotEmpty);
      for (final row in all) {
        expect(row.grossPaise % 100, 0, reason: row.id);
        expect(row.commissionPaise, (row.grossPaise * 0.05).round(), reason: row.id);
        expect(row.tdsPaise, (row.grossPaise * 0.01).round(), reason: row.id);
        expect(row.netPaise + row.commissionPaise + row.tdsPaise, row.grossPaise, reason: row.id);
      }
      final first = p.upcoming.firstWhere((e) => e.id == 'po_01');
      expect(first.grossPaise, 3800000);
      expect(first.netPaise, 3572000);
      expect(first.status, 'processing');
    });

    test('invoices are paise, newest first, total = amount + gst', () async {
      final list = await MockInvoicesRepository().list();
      expect(list, hasLength(4));
      expect(list.first.amountPaise, 2200000);
      for (final i in list) {
        expect(i.totalPaise, i.amountPaise + i.gstPaise, reason: i.id);
      }
      final dates = list.map((e) => e.issuedAt!).toList();
      expect([...dates]..sort((a, b) => b.compareTo(a)), dates);
    });

    test('creating an invoice applies 18 percent GST in paise', () async {
      final repo = MockInvoicesRepository();
      final inv = await repo.create(const InvoiceDraft(brandName: 'Kaya', amountPaise: 1000000));
      expect(inv.gstPaise, 180000);
      expect(inv.totalPaise, 1180000);
      final noGst = await repo.create(const InvoiceDraft(brandName: 'Kaya', amountPaise: 1000000, applyGst: false));
      expect(noGst.gstPaise, 0);
      expect(noGst.totalPaise, 1000000);
    });

    test('campaign budgets and product values are paise', () async {
      final res = await MockCampaignsRepository().search(kAllCampaigns);
      final c1 = res.data.firstWhere((c) => c.id == 'cmp_01');
      expect(c1.budgetPaise, 2500000);
      expect(c1.valuePaise, 2500000);
      final c2 = res.data.firstWhere((c) => c.id == 'cmp_02');
      expect(c2.isPaid, isFalse);
      expect(c2.productValuePaise, 850000);
      expect(c2.valuePaise, 850000);
    });

    test('creator dashboard revenue is paise', () async {
      final d = await MockCreatorDashboardRepository().dashboard();
      expect(d.totalRevenuePaise, 48600000);
      for (final m in d.monthlyEarnings) {
        expect(m.valuePaise % 100, 0);
      }
    });
  });

  group('campaign search', () {
    test('only live campaigns are returned', () async {
      final res = await MockCampaignsRepository().search(kAllCampaigns);
      expect(res.data, isNotEmpty);
      expect(res.data.every((c) => c.status == 'live'), isTrue);
      expect(res.total, res.data.length);
    });

    test('paise budget range filters on value', () async {
      final res = await MockCampaignsRepository().search((
        q: null,
        type: null,
        category: null,
        tier: null,
        budgetMinPaise: 1000000,
        budgetMaxPaise: 3000000,
      ));
      expect(res.data, isNotEmpty);
      for (final c in res.data) {
        expect(c.valuePaise, inInclusiveRange(1000000, 3000000), reason: c.id);
      }
    });

    test('type and text filters narrow the list', () async {
      final repo = MockCampaignsRepository();
      final barter = await repo.search((q: null, type: 'barter', category: null, tier: null, budgetMinPaise: null, budgetMaxPaise: null));
      expect(barter.data.every((c) => c.type == 'barter'), isTrue);
      final none = await repo.search((
        q: 'zzzz-no-such-campaign',
        type: null,
        category: null,
        tier: null,
        budgetMinPaise: null,
        budgetMaxPaise: null,
      ));
      expect(none.data, isEmpty);
    });
  });

  group('credits', () {
    test('balance never exceeds the monthly allowance and history is typed', () async {
      final c = await MockCreditsRepository().credits();
      expect(c.balance, inInclusiveRange(0, c.monthlyFree));
      expect(c.usedThisMonth, 55);
      expect(c.history, isNotEmpty);
      for (final h in c.history) {
        if (h.delta < 0) expect(h.reason, 'application_spend');
      }
    });
  });

  group('mock data roundtrips through the JSON models', () {
    test('campaigns', () {
      expect(MockDb.I.campaigns, isNotEmpty);
      for (final c in MockDb.I.campaigns.values) {
        final once = c.toJson();
        expect(Campaign.fromJson(once).toJson(), once, reason: c.id);
      }
    });

    test('creators', () {
      expect(MockDb.I.creators, isNotEmpty);
      for (final c in MockDb.I.creators.values) {
        final once = CreatorPublic.fromJson(c.toJson()).toJson();
        expect(CreatorPublic.fromJson(once).toJson(), once, reason: c.id);
      }
    });

    test('applications', () {
      expect(MockDb.I.applications, isNotEmpty);
      for (final a in MockDb.I.applications.values) {
        final once = Application.fromJson(a.toJson()).toJson();
        expect(Application.fromJson(once).toJson(), once, reason: a.id);
      }
    });

    test('credits and payouts', () {
      final credits = MockDb.I.credits.toJson();
      expect(Credits.fromJson(credits).toJson(), credits);
      final payouts = MockDb.I.payouts.toJson();
      expect(Payouts.fromJson(payouts).toJson(), payouts);
    });
  });

  group('mock me', () {
    test('requires a stored access token', () async {
      FlutterSecureStorage.setMockInitialValues({});
      await expectLater(MockMeRepository(TokenStore()).me(), throwsA(isA<Exception>()));
    });

    test('kind follows the token', () async {
      FlutterSecureStorage.setMockInitialValues({'auth.accessToken': 'mock-access-brand_member'});
      final me = await MockMeRepository(TokenStore()).me();
      expect(me.isBrand, isTrue);
      expect(me.can('campaign.create'), isTrue);
    });
  });
}
