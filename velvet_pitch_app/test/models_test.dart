import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/core/models/models.dart';

Map<String, dynamic> _campaignJson() => {
  'id': 'cmp_1',
  'brand': {
    'id': 'b_1',
    'name': 'Kaya Cosmetics',
    'logoUrl': 'https://cdn.example/logo.png',
    'category': 'Beauty',
    'city': 'Mumbai',
    'verified': true,
    'rating': 4.5,
  },
  'title': 'Summer Glow',
  'type': 'paid',
  'contentType': 'reel',
  'budgetPaise': 3800000,
  'deliverables': ['1 reel', '2 stories'],
  'slots': 5,
  'slotsFilled': 2,
  'applicantsCount': 12,
  'deadline': '2026-10-15',
  'guidelines': 'Be authentic',
  'criteria': {},
  'status': 'live',
  'creditCost': 40,
  'createdAt': '2026-09-01T10:00:00.000Z',
  'hasApplied': false,
};

Map<String, dynamic> _creatorJson() => {
  'id': 'c_1',
  'name': 'Aarav Mehta',
  'handle': '@aarav',
  'category': 'Tech',
  'tier': 'micro',
  'city': 'Pune',
  'state': 'MH',
  'languages': ['en', 'hi'],
  'followers': 52000,
  'engagementRate': 4.2,
  'avgViews': 18000,
  'trustScore': 88,
  'trustBand': 'good',
  'premium': true,
  'yearsExperience': 3,
};

void main() {
  group('Me / AuthTokens / LoginResult', () {
    final meJson = {
      'id': 'u_1',
      'kind': 'brand_member',
      'name': 'Priya',
      'brandId': 'b_1',
      'brandRole': 'owner',
      'adminRoles': <String>[],
      'permissions': ['brand.read', 'team.manage'],
      'onboardingStage': 'complete',
    };

    test('Me roundtrip and role helpers', () {
      final me = Me.fromJson(meJson);
      expect(me.isBrand, isTrue);
      expect(me.isCreator, isFalse);
      expect(me.can('team.manage'), isTrue);
      expect(me.can('billing.read'), isFalse);
      expect(me.toJson(), meJson);
    });

    test('Me defaults to creator kind', () {
      expect(Me.fromJson({'id': 'u', 'name': 'x'}).isCreator, isTrue);
    });

    test('AuthTokens roundtrip', () {
      final json = {'accessToken': 'at', 'refreshToken': 'rt', 'expiresIn': 900, 'user': meJson, 'isNewUser': true};
      final t = AuthTokens.fromJson(json);
      expect(t.accessToken, 'at');
      expect(t.user.id, 'u_1');
      expect(t.isNewUser, isTrue);
      expect(t.toJson(), json);
    });

    test('AuthTokens expiresIn defaults to 900', () {
      final t = AuthTokens.fromJson({'accessToken': 'a', 'refreshToken': 'r', 'user': meJson});
      expect(t.expiresIn, 900);
      expect(t.isNewUser, isFalse);
    });

    test('LoginResult with tokens', () {
      final r = LoginResult.fromJson({'accessToken': 'a', 'refreshToken': 'r', 'user': meJson});
      expect(r.mfaRequired, isFalse);
      expect(r.tokens!.refreshToken, 'r');
    });

    test('LoginResult with MFA challenge', () {
      final r = LoginResult.fromJson({'mfaRequired': true, 'mfaToken': 'm1'});
      expect(r.mfaRequired, isTrue);
      expect(r.mfaToken, 'm1');
      expect(r.tokens, isNull);
    });

    test('OtpSent roundtrip', () {
      final json = {'otpId': 'o1', 'maskedTarget': '+91 98••••21', 'channel': 'sms', 'resendAfterSec': 45, 'expiresInSec': 600};
      expect(OtpSent.fromJson(json).toJson(), json);
    });
  });

  group('Campaign', () {
    test('roundtrip is lossless', () {
      final json = _campaignJson();
      final c = Campaign.fromJson(json);
      expect(c.toJson(), {...json, 'criteria': c.criteria.toJson()});
    });

    test('derived getters', () {
      final c = Campaign.fromJson(_campaignJson());
      expect(c.isPaid, isTrue);
      expect(c.valuePaise, 3800000);
      expect(c.category, 'Beauty');
      expect(c.fillRatio, closeTo(0.4, 1e-9));
      expect(c.deadline, DateTime.parse('2026-10-15'));
    });

    test('barter uses product value', () {
      final c = Campaign.fromJson({..._campaignJson(), 'type': 'barter', 'productValuePaise': 250000});
      expect(c.isPaid, isFalse);
      expect(c.valuePaise, 250000);
    });

    test('zero slots gives zero fill ratio', () {
      expect(Campaign.fromJson({..._campaignJson(), 'slots': 0}).fillRatio, 0);
    });

    test('copyWith keeps unrelated fields', () {
      final c = Campaign.fromJson(_campaignJson()).copyWith(status: 'paused', hasApplied: true);
      expect(c.status, 'paused');
      expect(c.hasApplied, isTrue);
      expect(c.title, 'Summer Glow');
    });

    test('tolerates numeric strings and missing keys', () {
      final c = Campaign.fromJson({'id': 'x', 'slots': '7', 'budgetPaise': '1200'});
      expect(c.slots, 7);
      expect(c.budgetPaise, 1200);
      expect(c.status, 'live');
      expect(c.deliverables, isEmpty);
    });
  });

  group('CreatorPublic', () {
    test('roundtrip is lossless', () {
      final json = _creatorJson();
      expect(CreatorPublic.fromJson(json).toJson(), json);
    });

    test('portfolio stays null when absent and parses when present', () {
      expect(CreatorPublic.fromJson(_creatorJson()).portfolio, isNull);
      final withPortfolio = CreatorPublic.fromJson({
        ..._creatorJson(),
        'portfolio': [
          {'id': 'p1', 'brandName': 'Kaya', 'title': 'Launch', 'type': 'reel'},
        ],
      });
      expect(withPortfolio.portfolio, hasLength(1));
      expect(withPortfolio.portfolio!.first.title, 'Launch');
    });
  });

  group('Application', () {
    test('roundtrip with nested campaign, creator and timeline', () {
      final json = {
        'id': 'app_1',
        'campaign': Campaign.fromJson(_campaignJson()).toJson(),
        'creator': _creatorJson(),
        'status': 'shortlisted',
        'appliedAt': '2026-09-02T08:30:00.000Z',
        'note': 'Love the brand',
        'creditCost': 40,
        'timeline': [
          {'event': 'applied', 'at': '2026-09-02T08:30:00.000Z', 'actor': 'creator'},
        ],
      };
      final a = Application.fromJson(json);
      expect(a.campaign.id, 'cmp_1');
      expect(a.creator!.handle, '@aarav');
      expect(a.timeline.single.event, 'applied');
      expect(a.canWithdraw, isTrue);
      expect(a.canSubmitContent, isTrue);
      expect(a.isTracking, isFalse);
      expect(a.toJson(), json);
    });

    test('status helpers', () {
      Application withStatus(String s) => Application.fromJson({'id': 'a', 'status': s});
      expect(withStatus('live').isTracking, isTrue);
      expect(withStatus('live').canWithdraw, isFalse);
      expect(withStatus('rejected').canSubmitContent, isFalse);
    });

    test('ApplyResult roundtrip', () {
      final json = {
        'application': Application.fromJson({'id': 'a1', 'status': 'applied'}).toJson(),
        'creditsCharged': 40,
        'balanceAfter': 105,
      };
      final r = ApplyResult.fromJson(json);
      expect(r.creditsCharged, 40);
      expect(r.balanceAfter, 105);
      expect(r.toJson()['application'], isA<Map>());
    });
  });

  group('Credits', () {
    test('roundtrip', () {
      final json = {
        'balance': 145,
        'monthlyFree': 100,
        'usedThisMonth': 55,
        'resetsOn': '2026-10-01',
        'history': [
          {'id': 'cr_1', 'delta': -40, 'reason': 'application_spend', 'label': 'Applied', 'at': '2026-08-27T00:00:00.000Z'},
        ],
      };
      final c = Credits.fromJson(json);
      expect(c.history.single.delta, -40);
      expect(c.toJson(), json);
    });

    test('monthlyFree defaults to 100', () {
      expect(Credits.fromJson({'balance': 1, 'usedThisMonth': 0}).monthlyFree, 100);
    });
  });

  group('Payouts', () {
    test('roundtrip keeps paise integers', () {
      final json = {
        'summary': {'lifetimeEarningsPaise': 48600000, 'pendingPaise': 5310000, 'thisMonthPaise': 6884000, 'avgCycleDays': 22},
        'upcoming': [
          {
            'id': 'po_1',
            'campaignId': 'cmp_1',
            'campaignTitle': 'Kaya',
            'grossPaise': 3800000,
            'commissionPaise': 190000,
            'tdsPaise': 38000,
            'netPaise': 3572000,
            'status': 'processing',
            'expectedAt': '2026-09-14T00:00:00.000Z',
          },
        ],
        'history': [
          {
            'id': 'po_h1',
            'campaignId': 'cmp_2',
            'campaignTitle': 'Umami',
            'grossPaise': 150000,
            'commissionPaise': 0,
            'tdsPaise': 0,
            'netPaise': 150000,
            'status': 'paid',
            'paidAt': '2026-09-03T00:00:00.000Z',
            'utr': 'UTR1',
          },
        ],
      };
      final p = Payouts.fromJson(json);
      expect(p.summary.avgCycleDays, 22);
      expect(p.upcoming.single.netPaise, 3572000);
      expect(p.history.single.utr, 'UTR1');
      expect(p.toJson(), json);
    });
  });

  group('Invoice', () {
    test('roundtrip', () {
      final json = {
        'id': 'inv_1',
        'number': 'INV-1',
        'brandName': 'Kaya',
        'issuedAt': '2026-07-30T00:00:00.000Z',
        'amountPaise': 3800000,
        'gstPaise': 684000,
        'totalPaise': 4484000,
        'status': 'paid',
      };
      expect(Invoice.fromJson(json).toJson(), json);
    });

    test('InvoiceDraft defaults the description', () {
      final body = const InvoiceDraft(brandName: 'Kaya', amountPaise: 1000).toJson();
      expect(((body['items'] as List).single as Map)['description'], 'Content creation services');
      expect(body['applyGst'], isTrue);
    });
  });

  group('mock asset payloads', () {
    TestWidgetsFlutterBinding.ensureInitialized();

    test('every asset is valid JSON', () async {
      for (final name in [
        'brands',
        'creators',
        'campaigns',
        'applications',
        'categories',
        'hashtags',
        'invoices',
        'payouts',
        'credits',
        'notifications',
        'team',
        'portfolio_templates',
        'reports',
        'creator_dashboard',
        'session',
      ]) {
        final raw = await rootBundle.loadString('assets/mock/$name.json');
        expect(() => json.decode(raw), returnsNormally, reason: name);
      }
    });
  });
}
