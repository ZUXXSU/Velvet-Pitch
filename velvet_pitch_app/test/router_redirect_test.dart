import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/router/app_router.dart';
import 'package:velvet_pitch_app/core/router/routes.dart';

const _creator = Me(id: 'u_c', kind: 'creator', name: 'Creator', creatorId: 'c_1');
const _brand = Me(id: 'u_b', kind: 'brand_member', name: 'Brand', brandId: 'b_1', brandRole: 'owner');

const _unknown = SessionState.unknown();
const _out = SessionState.signedOut();
const _asCreator = SessionState.signedIn(_creator);
const _asBrand = SessionState.signedIn(_brand);

void main() {
  group('unknown session', () {
    test('everything funnels to splash', () {
      expect(resolveRedirect(_unknown, Routes.creator), Routes.splash);
      expect(resolveRedirect(_unknown, Routes.welcome), Routes.splash);
      expect(resolveRedirect(_unknown, '/campaigns/cmp_1'), Routes.splash);
    });

    test('splash stays put', () {
      expect(resolveRedirect(_unknown, Routes.splash), isNull);
    });
  });

  group('signed out', () {
    test('public routes are reachable', () {
      for (final path in Routes.public.where((p) => p != Routes.splash)) {
        expect(resolveRedirect(_out, path), isNull, reason: path);
      }
    });

    test('splash resolves to the welcome picker', () {
      expect(resolveRedirect(_out, Routes.splash), Routes.welcome);
    });

    test('protected routes bounce to welcome', () {
      for (final path in [
        Routes.creator,
        Routes.credits,
        Routes.brand,
        Routes.billing,
        Routes.notifications,
        '/campaigns/cmp_1',
        '/applications/app_1',
      ]) {
        expect(resolveRedirect(_out, path), Routes.welcome, reason: path);
      }
    });
  });

  group('signed in as creator', () {
    test('public auth screens redirect home', () {
      for (final path in [Routes.welcome, Routes.splash, Routes.signup, Routes.creatorSignup, '/creator/login', '/brand/login', Routes.otp]) {
        expect(resolveRedirect(_asCreator, path), Routes.creator, reason: path);
      }
    });

    test('appearance settings stay reachable', () {
      expect(resolveRedirect(_asCreator, Routes.appearance), isNull);
    });

    test('creator area is allowed, brand area is not', () {
      expect(resolveRedirect(_asCreator, Routes.creator), isNull);
      expect(resolveRedirect(_asCreator, Routes.payouts), isNull);
      expect(resolveRedirect(_asCreator, Routes.creatorCampaign('x')), isNull);
      expect(resolveRedirect(_asCreator, Routes.billing), Routes.creator);
      expect(resolveRedirect(_asCreator, Routes.team), Routes.creator);
    });

    test('shared deep links resolve to creator detail screens', () {
      expect(resolveRedirect(_asCreator, Routes.campaignLink('cmp_9')), Routes.creatorCampaign('cmp_9'));
      expect(resolveRedirect(_asCreator, Routes.applicationLink('app_9')), Routes.creatorApplication('app_9'));
    });
  });

  group('signed in as brand', () {
    test('public auth screens redirect home', () {
      expect(resolveRedirect(_asBrand, Routes.welcome), Routes.brand);
      expect(resolveRedirect(_asBrand, '/brand/login'), Routes.brand);
    });

    test('brand area is allowed, creator area is not', () {
      expect(resolveRedirect(_asBrand, Routes.brand), isNull);
      expect(resolveRedirect(_asBrand, Routes.billing), isNull);
      expect(resolveRedirect(_asBrand, Routes.credits), Routes.brand);
      expect(resolveRedirect(_asBrand, Routes.creator), Routes.brand);
    });

    test('shared deep links resolve to brand detail screens', () {
      expect(resolveRedirect(_asBrand, Routes.campaignLink('cmp_9')), Routes.brandCampaign('cmp_9'));
      expect(resolveRedirect(_asBrand, Routes.applicationLink('app_9')), Routes.brandApplication('app_9'));
    });
  });

  group('unified login bifurcation', () {
    const dualSession = AppSession(
      user: SessionUser(id: 'u_d', kind: 'creator', name: 'Dual'),
      roles: ['creator', 'brand'],
      brandMemberships: [BrandMembership(brandId: 'b_1', name: 'Brand', active: true)],
    );
    const dual = SessionState.signedIn(_creator, session: dualSession);
    final dualCreator = dual.withRole('creator');
    final dualBrand = dual.withRole('brand');

    test('a user with both roles must choose first', () {
      expect(dual.needsRoleChoice, isTrue);
      expect(dual.home, Routes.choose);
      expect(resolveRedirect(dual, Routes.creator), Routes.choose);
      expect(resolveRedirect(dual, Routes.brand), Routes.choose);
      expect(resolveRedirect(dual, Routes.welcome), Routes.choose);
      expect(resolveRedirect(dual, Routes.choose), isNull);
      expect(resolveRedirect(dual, Routes.appearance), isNull);
    });

    test('after choosing, each role lands in its own shell', () {
      expect(resolveRedirect(dualCreator, Routes.welcome), Routes.creator);
      expect(resolveRedirect(dualCreator, Routes.brand), Routes.creator);
      expect(resolveRedirect(dualBrand, Routes.welcome), Routes.brand);
      expect(resolveRedirect(dualBrand, Routes.creator), Routes.brand);
    });

    test('switching stays reachable for dual users only', () {
      expect(resolveRedirect(dualCreator, Routes.choose), isNull);
      expect(resolveRedirect(_asCreator, Routes.choose), Routes.creator);
      expect(resolveRedirect(_asBrand, Routes.choose), Routes.brand);
    });

    test('roleFor resolves single-role sessions without a chooser', () {
      const creatorOnly = AppSession(user: SessionUser(id: 'u', kind: 'creator', name: 'C'), roles: ['creator']);
      const brandOnly = AppSession(
        user: SessionUser(id: 'u', kind: 'brand_member', name: 'B'),
        roles: ['brand'],
        brandMemberships: [BrandMembership(brandId: 'b_1', name: 'B', active: true)],
      );
      expect(roleFor(creatorOnly, _creator, null), 'creator');
      expect(roleFor(brandOnly, _brand, null), 'brand');
      expect(roleFor(dualSession, _creator, null), isNull);
      expect(roleFor(dualSession, _creator, 'brand'), 'brand');
      expect(roleFor(null, _brand, null), 'brand');
    });

    test('feed, search and pages are creator-side; brand pages are brand-side', () {
      expect(resolveRedirect(_asCreator, Routes.search), isNull);
      expect(resolveRedirect(_asCreator, Routes.page('glow')), isNull);
      expect(resolveRedirect(_asBrand, Routes.search), Routes.brand);
      expect(resolveRedirect(_asBrand, Routes.brandPages), isNull);
      expect(resolveRedirect(_asCreator, Routes.brandPages), Routes.creator);
    });

    test('legacy login paths are retired', () {
      expect(resolveRedirect(_out, '/brand/login'), Routes.welcome);
      expect(resolveRedirect(_out, '/creator/welcome'), Routes.welcome);
    });
  });

  group('route builders', () {
    test('produce stable paths', () {
      expect(Routes.creatorTab(2), '/creator?tab=2');
      expect(Routes.brandTab(1), '/brand?tab=1');
      expect(Routes.newCampaign(), '/brand/campaigns/new');
      expect(Routes.newCampaign(type: 'paid'), '/brand/campaigns/new?type=paid');
      expect(Routes.contentSubmit('a1'), '/creator/applications/a1/submit');
      expect(Routes.postTracking('a1'), '/creator/applications/a1/tracking');
    });
  });
}
