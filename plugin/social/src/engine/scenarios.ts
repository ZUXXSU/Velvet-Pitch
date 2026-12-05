import { unitFor } from '../lib/prng.ts';
import { MIN, nextPtMidnight, parseDuration } from '../lib/time.ts';
import type { Store } from '../store.ts';
import type { ScenarioRule, ScenarioScope } from '../types.ts';

export interface PresetParam {
  type: 'number' | 'string';
  default: number | string;
  label: string;
}

export interface PresetDef {
  id: string;
  platform: 'instagram' | 'facebook' | 'youtube' | 'google' | 'network';
  title: string;
  description: string;
  scopes: Array<keyof ScenarioScope>;
  params?: Record<string, PresetParam>;
}

export const PRESETS: PresetDef[] = [
  { id: 'ig.token_expired', platform: 'instagram', title: 'Token expired', description: 'Every Graph call with the token fails with 190/463; refresh also fails, creator must reconnect.', scopes: ['personaId', 'token'] },
  { id: 'ig.token_revoked', platform: 'instagram', title: 'Token revoked', description: 'Calls fail with 190/460 (session invalidated).', scopes: ['personaId', 'token'] },
  { id: 'ig.refresh_too_early', platform: 'instagram', title: 'Refresh too early', description: 'refresh_access_token answers 400 OAuthException as if the token were younger than 24h.', scopes: ['personaId', 'token'] },
  { id: 'ig.app_rate_limit', platform: 'instagram', title: 'App rate limit (#4)', description: 'Graph answers code 4 with X-App-Usage at 100%.', scopes: ['personaId', 'route', 'vhost'] },
  { id: 'ig.user_rate_limit', platform: 'instagram', title: 'User rate limit (#17)', description: 'Graph answers code 17.', scopes: ['personaId', 'token', 'route'] },
  { id: 'ig.buc_throttle', platform: 'instagram', title: 'BUC throttle (80002)', description: 'Code 80002 with X-Business-Use-Case-Usage estimated_time_to_regain_access; clears after N virtual minutes.', scopes: ['personaId', 'route'], params: { minutes: { type: 'number', default: 60, label: 'Minutes until regain' } } },
  { id: 'fb.page_limit', platform: 'facebook', title: 'Page limit (#32)', description: 'graph.facebook.com answers code 32.', scopes: ['personaId', 'route'] },
  { id: 'fb.custom_limit', platform: 'facebook', title: 'Custom rate limit (#613)', description: 'graph.facebook.com answers code 613.', scopes: ['personaId', 'route'] },
  { id: 'fb.hashtag_cap', platform: 'facebook', title: 'Hashtag cap reached', description: 'Pre-fills the house account 7-day window with 30 unique hashtags so the next new tag fails.', scopes: ['personaId'] },
  { id: 'ig.media_removed', platform: 'instagram', title: 'Media removed', description: 'Media answers 100/33 and disappears from /me/media.', scopes: ['personaId', 'mediaId'] },
  { id: 'ig.media_private', platform: 'instagram', title: 'Media private', description: 'Media is hidden from public pages, Business Discovery and hashtag search; owner still sees it.', scopes: ['personaId', 'mediaId'] },
  { id: 'ig.account_personal', platform: 'instagram', title: 'Account switched to personal', description: 'account_type becomes PERSONAL and insights answer (#10).', scopes: ['personaId'] },
  { id: 'ig.insights_lag', platform: 'instagram', title: 'Insights lag', description: 'Media insights answer data: [] until the media is older than N hours.', scopes: ['personaId', 'mediaId'], params: { hours: { type: 'number', default: 48, label: 'Lag hours' } } },
  { id: 'ig.collab_not_owner', platform: 'instagram', title: 'Collab post owned by another account', description: 'Media moves to another persona feed (params.ownerPersonaId); original owner cannot read it.', scopes: ['mediaId'], params: { ownerPersonaId: { type: 'string', default: '', label: 'Visible owner persona id' } } },
  { id: 'ig.metric_correction', platform: 'instagram', title: 'Metric correction dip', description: 'Next reads dip counts by pct (recount), breaking monotonicity once.', scopes: ['personaId', 'mediaId'], params: { pct: { type: 'number', default: 1.5, label: 'Dip %' } } },
  { id: 'yt.quota_exceeded', platform: 'youtube', title: 'Quota exceeded', description: 'Data API answers 403 quotaExceeded until next Pacific midnight.', scopes: ['route'] },
  { id: 'yt.video_private', platform: 'youtube', title: 'Video private', description: 'Video omitted from videos.list items for non-owners.', scopes: ['videoId', 'personaId'] },
  { id: 'yt.video_deleted', platform: 'youtube', title: 'Video deleted', description: 'Video omitted from all responses.', scopes: ['videoId', 'personaId'] },
  { id: 'yt.hidden_subscribers', platform: 'youtube', title: 'Hidden subscribers', description: 'hiddenSubscriberCount true, subscriberCount omitted.', scopes: ['personaId'] },
  { id: 'yt.views_frozen', platform: 'youtube', title: 'View count frozen', description: 'viewCount stays at the value it had at activation (verification stall).', scopes: ['videoId', 'personaId'] },
  { id: 'google.invalid_grant', platform: 'google', title: 'Refresh invalid_grant', description: 'refresh_token grant answers 400 invalid_grant.', scopes: ['personaId', 'token'] },
  { id: 'google.scope_denied', platform: 'google', title: 'Analytics scope denied', description: 'YouTube Analytics answers 403 insufficientPermissions.', scopes: ['personaId', 'token'] },
  { id: 'google.testing_mode', platform: 'google', title: 'Testing-mode refresh expiry', description: 'Refresh tokens older than 7 virtual days answer invalid_grant.', scopes: ['personaId'] },
  { id: 'net.slow', platform: 'network', title: 'Slow responses', description: 'Adds latency before answering.', scopes: ['route', 'vhost', 'personaId'], params: { ms: { type: 'number', default: 3000, label: 'Delay ms' } } },
  { id: 'net.5xx', platform: 'network', title: 'Server errors', description: 'Answers 500/503 with a transient error envelope.', scopes: ['route', 'vhost', 'personaId'], params: { status: { type: 'number', default: 503, label: 'HTTP status' } } },
  { id: 'net.reset', platform: 'network', title: 'Connection reset', description: 'Destroys the socket without a response.', scopes: ['route', 'vhost', 'personaId'] },
];

export interface MatchCtx {
  personaId?: string | null;
  token?: string | null;
  mediaId?: string | null;
  videoId?: string | null;
  route?: string | null;
  vhost?: string | null;
}

export interface ActivateInput {
  preset: string;
  scope?: ScenarioScope;
  params?: Record<string, unknown>;
  ttl?: string | number;
  count?: number;
  probability?: number;
}

type Effect = (rule: ScenarioRule) => void;

export class Scenarios {
  private store: Store;
  private effects = new Map<string, Effect>();
  private draws = 0;

  constructor(store: Store) {
    this.store = store;
  }

  onActivate(preset: string, effect: Effect): void {
    this.effects.set(preset, effect);
  }

  private get rules(): ScenarioRule[] {
    return this.store.state.scenarios;
  }

  list(): ScenarioRule[] {
    this.prune();
    return [...this.rules];
  }

  prune(): void {
    const now = this.store.now();
    const before = this.rules.length;
    this.store.state.scenarios = this.rules.filter((r) => (r.until === null || r.until > now) && (r.remaining === null || r.remaining > 0));
    if (this.store.state.scenarios.length !== before) this.store.touch();
  }

  activate(input: ActivateInput): ScenarioRule {
    const def = PRESETS.find((p) => p.id === input.preset);
    if (!def) throw new Error(`Unknown preset ${input.preset}`);
    const now = this.store.now();
    const params: Record<string, unknown> = {};
    for (const [k, p] of Object.entries(def.params ?? {})) params[k] = p.default;
    Object.assign(params, input.params ?? {});
    if (input.probability !== undefined) params['probability'] = input.probability;
    const scope: ScenarioScope = {};
    for (const [k, v] of Object.entries(input.scope ?? {})) if (typeof v === 'string' && v.trim() !== '') scope[k as keyof ScenarioScope] = v.trim();
    let until: number | null = null;
    if (input.ttl !== undefined && input.ttl !== '') {
      const d = parseDuration(input.ttl);
      if (d === null) throw new Error(`Invalid ttl ${String(input.ttl)}`);
      until = now + d;
    } else if (def.id === 'ig.buc_throttle') {
      until = now + Number(params['minutes'] ?? 60) * MIN;
    } else if (def.id === 'yt.quota_exceeded') {
      until = nextPtMidnight(now);
    }
    const rule: ScenarioRule = {
      id: this.store.nextId('scn'),
      preset: def.id,
      scope,
      params,
      createdAt: now,
      until,
      remaining: input.count !== undefined && input.count > 0 ? Math.floor(input.count) : null,
      hits: 0,
    };
    this.rules.push(rule);
    this.store.touch();
    this.effects.get(def.id)?.(rule);
    this.store.emit('scenario.activated', rule);
    return rule;
  }

  remove(id: string): boolean {
    const before = this.rules.length;
    this.store.state.scenarios = this.rules.filter((r) => r.id !== id);
    this.store.touch();
    return before !== this.store.state.scenarios.length;
  }

  clear(): void {
    this.store.state.scenarios = [];
    this.store.touch();
  }

  private matches(rule: ScenarioRule, ctx: MatchCtx): boolean {
    const s = rule.scope;
    if (s.personaId && s.personaId !== ctx.personaId) return false;
    if (s.token && s.token !== ctx.token) return false;
    if (s.mediaId && s.mediaId !== ctx.mediaId) return false;
    if (s.videoId && s.videoId !== ctx.videoId) return false;
    if (s.vhost && s.vhost !== ctx.vhost) return false;
    if (s.route) {
      const route = ctx.route ?? '';
      if (s.route.startsWith('^')) {
        try {
          if (!new RegExp(s.route).test(route)) return false;
        } catch {
          return false;
        }
      } else if (!route.includes(s.route)) return false;
    }
    const p = rule.params['probability'];
    if (typeof p === 'number' && p < 1) {
      this.draws += 1;
      if (unitFor('scenario', rule.id, this.draws) >= p) return false;
    }
    return true;
  }

  find(preset: string, ctx: MatchCtx): ScenarioRule | null {
    const now = this.store.now();
    for (const r of this.rules) {
      if (r.preset !== preset) continue;
      if (r.until !== null && r.until <= now) continue;
      if (r.remaining !== null && r.remaining <= 0) continue;
      if (this.matches(r, ctx)) return r;
    }
    return null;
  }

  all(preset: string): ScenarioRule[] {
    const now = this.store.now();
    return this.rules.filter((r) => r.preset === preset && (r.until === null || r.until > now) && (r.remaining === null || r.remaining > 0));
  }

  hit(rule: ScenarioRule): void {
    rule.hits += 1;
    if (rule.remaining !== null) rule.remaining -= 1;
    this.store.touch();
  }

  take(preset: string, ctx: MatchCtx): ScenarioRule | null {
    const r = this.find(preset, ctx);
    if (r) this.hit(r);
    return r;
  }
}
