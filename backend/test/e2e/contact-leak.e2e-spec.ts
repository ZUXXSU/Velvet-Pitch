import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OpenAPIObject } from '@nestjs/swagger';
import { buildOpenApi } from '../../src/main.js';
import { ConfigService } from '../../src/config/config.service.js';
import { startHarness, type Harness } from './harness.js';
import { auth, buildWorld, CANARY, type World } from './fixtures.js';

const FORBIDDEN_PROPERTY = /^(email|phone|mobile|whatsapp|contact.*|aadhaar.*|pan|panNumber|accountNumber.*|upi.*)$/i;
const BRAND_CONTACT_ALLOWED = ['/v1/brand/team', '/v1/brand/invites', '/v1/brand/profile', '/v1/brand/settings', '/v1/brand/billing'];

function containsCanary(text: string): string | null {
  const lower = text.toLowerCase();
  if (lower.includes(CANARY.email.toLowerCase())) return 'email';
  if (lower.includes('velvet-canary.test')) return 'email-domain';
  if (text.replace(/\D/g, '').includes(CANARY.digits)) return 'phone';
  return null;
}

function resolveRef(doc: OpenAPIObject, schema: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!schema) return undefined;
  const ref = schema.$ref as string | undefined;
  if (!ref) return schema;
  const name = ref.split('/').pop()!;
  return doc.components?.schemas?.[name] as Record<string, unknown> | undefined;
}

function forbiddenProps(doc: OpenAPIObject, schema: Record<string, unknown> | undefined, seen = new Set<unknown>(), trail = '$'): string[] {
  const s = resolveRef(doc, schema);
  if (!s || seen.has(s)) return [];
  seen.add(s);
  const out: string[] = [];
  const props = (s.properties ?? {}) as Record<string, Record<string, unknown>>;
  for (const [k, v] of Object.entries(props)) {
    if (FORBIDDEN_PROPERTY.test(k)) out.push(`${trail}.${k}`);
    out.push(...forbiddenProps(doc, v, seen, `${trail}.${k}`));
  }
  for (const key of ['items', 'additionalProperties']) {
    const child = s[key];
    if (child && typeof child === 'object') out.push(...forbiddenProps(doc, child as Record<string, unknown>, seen, `${trail}[]`));
  }
  for (const key of ['allOf', 'anyOf', 'oneOf']) {
    for (const child of (s[key] as Record<string, unknown>[] | undefined) ?? []) out.push(...forbiddenProps(doc, child, seen, trail));
  }
  return out;
}

describe('contact-leak canary: brand surfaces never expose creator contact', () => {
  let h: Harness;
  let world: World;
  let doc: OpenAPIObject;

  beforeAll(async () => {
    h = await startHarness();
    world = await buildWorld(h);
    doc = buildOpenApi(h.app, h.get(ConfigService));
  });

  afterAll(async () => {
    await h?.stop();
  });

  it('brand OpenAPI response schemas contain no contact-like properties', () => {
    const violations: string[] = [];
    for (const [route, item] of Object.entries(doc.paths ?? {})) {
      if (!route.startsWith('/v1/brand') || BRAND_CONTACT_ALLOWED.some((p) => route.startsWith(p))) continue;
      for (const [method, op] of Object.entries(item as Record<string, { responses?: Record<string, { content?: Record<string, { schema?: Record<string, unknown> }> }> }>)) {
        for (const [status, res] of Object.entries(op.responses ?? {})) {
          const schema = res.content?.['application/json']?.schema;
          for (const v of forbiddenProps(doc, schema)) violations.push(`${method.toUpperCase()} ${route} ${status} ${v}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('every brand GET endpoint response is free of the canary contact', async () => {
    const params: Record<string, string> = {
      id: world.brandA.campaignId,
      campaignId: world.brandA.campaignId,
      creatorId: world.creatorA.id,
      memberId: world.brandA.ownerId,
    };
    const appParams: Record<string, string> = { ...params, id: world.creatorA.applicationToA };
    const routes = Object.entries(doc.paths ?? {})
      .filter(([route, item]) => route.startsWith('/v1/brand') && 'get' in (item as object))
      .map(([route]) => route);
    const extra = [
      `/v1/brand/applications?campaignId=${world.brandA.campaignId}`,
      `/v1/brand/applications/${world.creatorA.applicationToA}`,
      `/v1/brand/campaigns/${world.brandA.campaignId}`,
      `/v1/brand/campaigns/${world.brandA.campaignId}/posts`,
    ];
    const urls = new Set<string>(extra);
    for (const route of routes) {
      const source = route.includes('/applications/') ? appParams : params;
      urls.add(route.replace(/\{(\w+)\}/g, (_, p: string) => source[p] ?? world.brandA.campaignId));
    }
    const leaks: string[] = [];
    for (const url of urls) {
      const res = await h.inject({ method: 'GET', url, headers: auth(world.brandA.token) });
      const hit = containsCanary(res.body);
      if (hit) leaks.push(`${url} -> ${hit}`);
    }
    expect(leaks).toEqual([]);
  });

  it('brand creator search / detail never include contact even when explicitly requested', async () => {
    for (const url of [
      `/v1/brand/applications?campaignId=${world.brandA.campaignId}&include=contact`,
      `/v1/brand/applications/${world.creatorA.applicationToA}?fields=email,whatsapp`,
    ]) {
      const res = await h.inject({ method: 'GET', url, headers: auth(world.brandA.token) });
      expect(containsCanary(res.body)).toBeNull();
    }
  });

  it('brand bulk export payloads never contain the canary', async () => {
    const res = await h.inject({
      method: 'POST',
      url: '/v1/exports',
      headers: { ...auth(world.brandA.token), 'content-type': 'application/json' },
      payload: { scope: 'brand_applicants', format: 'csv', fields: ['name', 'handle', 'email', 'whatsapp', 'phone'] },
    });
    expect(containsCanary(res.body)).toBeNull();
  });
});
