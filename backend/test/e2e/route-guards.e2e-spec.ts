import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { RequestMethod } from '@nestjs/common';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { IS_PUBLIC_KEY } from '../../src/common/decorators/public.decorator.js';
import { KINDS_KEY } from '../../src/common/decorators/roles.decorator.js';
import { PERMISSIONS_KEY } from '../../src/common/decorators/permissions.decorator.js';
import { startHarness, type Harness } from './harness.js';

interface RouteInfo {
  id: string;
  httpMethod: string;
  url: string;
  isPublic: boolean;
  guarded: boolean;
  throttled: boolean;
}

const PUBLIC_ALLOWLIST = new Set([
  'SeasonalController.pushConfig',
  'SponsoredController.search',
  'SponsoredController.event',
  'SeasonalController.active',
  'SeasonalController.leaderboard',
  'WellKnownController.aasa',
  'WellKnownController.assetlinks',
  'PlatformController.report',
  'PublicSiteInfoController.get',
  'StoreController.catalog',
  'PublicCreatorsController.profile',
  'PublicCreatorsController.reviews',
  'ShareController.share',
  'CreatorToolsSharedController.publicMediaKit',
  'CreatorToolsSharedController.publicBio',
  'CreatorToolsSharedController.click',
  'CreatorToolsSharedController.ics',
  'CreatorToolsSharedController.getFlair',
  'PublicNetworkController.summary',
  'PublicNetworkController.followers',
  'PublicNetworkController.following',
  'PublicNetworkController.similar',
  'PageSimilarController.similar',
  'StoriesController.strip',
  'StoriesController.byAuthor',
  'HighlightsController.list',
  'TrendingController.list',
  'TrendingController.cities',
  'TrendingController.city',
  'PostsController.feed',
  'PostsController.list',
  'PostsController.get',
  'PostsController.comments',
  'CommentsController.replies',
  'TrustSummaryController.creator',
  'TrustSummaryController.brand',
  'TrustSummaryController.page',
  'ShowcaseController.creator',
  'ShowcaseController.page',
  'AuthController.sendOtp',
  'AuthController.verifyOtp',
  'AuthController.creatorSignup',
  'AuthController.brandSignup',
  'AuthController.login',
  'AuthController.google',
  'AuthController.mfaVerify',
  'AuthController.mfaWebauthnOptions',
  'AuthController.mfaWebauthnVerify',
  'AuthController.enrollTotp',
  'AuthController.enrollTotpVerify',
  'AuthController.mfaPasskeyOptions',
  'AuthController.mfaPasskeyVerify',
  'AuthController.refresh',
  'AuthController.forgot',
  'AuthController.reset',
  'AuthController.setPassword',
  'LookupsController.get',
  'FeedController.list',
  'SearchController.search',
  'PagesController.get',
  'PagesController.campaigns',
  'PageHierarchyController.branches',
  'PageHierarchyController.branchCampaigns',
  'PageHierarchyController.pageReviews',
  'PagesController.suggested',
  'PublicGrowthController.leaderboard',
  'PublicGrowthController.carousel',
  'PublicGrowthController.event',
  'StoreWebhooksController.apple',
  'StoreWebhooksController.google',
  'BrandInvitesController.accept',
  'MetaWebhooksController.dataDeletion',
  'MetaWebhooksController.deauthorize',
  'MetaWebhooksController.status',
  'PaymentsConfigController.config',
  'PrivacyController.notice',
  'SocialController.callback',
  'DigilockerCallbackController.callback',
  'HealthController.health',
  'HealthController.jwks',
  'HealthController.live',
  'HealthController.ready',
  'WebhooksController.cashfree',
  'WebhooksController.cashfreePayouts',
  'WebhooksController.kyc',
  'WebhooksController.razorpay',
  'WebhooksController.razorpayx',
]);

const AUTHENTICATED_ANY_KIND = new Set(['AuthController', 'MeController', 'UploadsController', 'JobsController', 'NotificationsController', 'PortfolioTemplatesController', 'PrivacyController']);

const METHOD_NAMES: Record<number, string> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.DELETE]: 'DELETE',
  [RequestMethod.HEAD]: 'HEAD',
  [RequestMethod.OPTIONS]: 'OPTIONS',
  [RequestMethod.ALL]: 'ALL',
};

const join = (...parts: string[]) => `/${parts.map((p) => p.replace(/^\/|\/$/g, '')).filter(Boolean).join('/')}`;

describe('every route is guarded unless explicitly public', () => {
  let h: Harness;
  const routes: RouteInfo[] = [];

  beforeAll(async () => {
    h = await startHarness();
    const reflector = h.app.get(Reflector, { strict: false });
    const modules = h.app.get(ModulesContainer, { strict: false });
    const controllers = [...modules.values()].flatMap((m) => [...m.controllers.values()]);
    for (const wrapper of controllers) {
      const { instance, metatype } = wrapper;
      if (!instance || !metatype) continue;
      const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
      const ctrlPathMeta = Reflect.getMetadata('path', metatype) as string | string[] | undefined;
      const ctrlPath = Array.isArray(ctrlPathMeta) ? ctrlPathMeta[0]! : (ctrlPathMeta ?? '');
      const version = Reflect.getMetadata('__version__', metatype) as unknown;
      const neutral = typeof version === 'symbol';
      for (const name of Object.getOwnPropertyNames(proto)) {
        const fn = proto[name];
        if (name === 'constructor' || typeof fn !== 'function') continue;
        const methodMeta = Reflect.getMetadata('method', fn) as number | undefined;
        if (methodMeta === undefined) continue;
        const pathMeta = Reflect.getMetadata('path', fn) as string | string[] | undefined;
        const subPath = Array.isArray(pathMeta) ? pathMeta[0]! : (pathMeta ?? '');
        const targets = [fn as (...a: unknown[]) => unknown, metatype];
        const isPublic = reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) ?? false;
        const kinds = reflector.getAllAndOverride<string[]>(KINDS_KEY, targets);
        const perms = reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets);
        const url = join(neutral ? '' : 'v1', ctrlPath, subPath.replace(/:[A-Za-z0-9_]+/g, () => randomUUID()));
        routes.push({ id: `${metatype.name}.${name}`, httpMethod: METHOD_NAMES[methodMeta] ?? 'GET', url, isPublic, guarded: Boolean(kinds?.length || perms?.length), throttled: Reflect.getMetadata('THROTTLER:LIMITdefault', fn) !== undefined });
      }
    }
  });

  afterAll(async () => {
    await h?.stop();
  });

  it('discovers a plausible number of routes', () => {
    if (process.env.ROUTES_DUMP) writeFileSync(process.env.ROUTES_DUMP, JSON.stringify(routes.map((r) => ({ id: r.id, method: r.httpMethod, url: r.url, isPublic: r.isPublic })), null, 1));
    expect(routes.length).toBeGreaterThan(200);
  });

  it('public routes are limited to the reviewed allowlist (auth entry points, signed webhooks, OAuth callbacks, health, public reads)', () => {
    const extra = routes.filter((r) => r.isPublic && !PUBLIC_ALLOWLIST.has(r.id)).map((r) => r.id);
    expect(extra).toEqual([]);
    const missing = [...PUBLIC_ALLOWLIST].filter((id) => !routes.some((r) => r.id === id && r.isPublic));
    expect(missing).toEqual([]);
  });

  it('every non-public route carries a kind or permission requirement', () => {
    const open = routes.filter((r) => !r.isPublic && !r.guarded && !AUTHENTICATED_ANY_KIND.has(r.id.split('.')[0]!)).map((r) => `${r.httpMethod} ${r.url} (${r.id})`);
    expect(open).toEqual([]);
  });

  it('every public /v1/auth route has an explicit rate limit', () => {
    const open = routes.filter((r) => r.id.startsWith('AuthController.') && r.isPublic && !r.throttled).map((r) => `${r.httpMethod} ${r.url} (${r.id})`);
    expect(open).toEqual([]);
  });

  it('every non-public route answers 401 without credentials', async () => {
    const failures: string[] = [];
    for (const r of routes.filter((x) => !x.isPublic && x.httpMethod !== 'ALL' && x.httpMethod !== 'OPTIONS')) {
      const res = await h.inject({ method: r.httpMethod as 'GET', url: r.url, headers: { 'content-type': 'application/json' }, payload: r.httpMethod === 'GET' || r.httpMethod === 'HEAD' ? undefined : {} });
      if (res.statusCode !== 401) failures.push(`${r.httpMethod} ${r.url} -> ${res.statusCode} (${r.id})`);
    }
    expect(failures).toEqual([]);
  });
});
