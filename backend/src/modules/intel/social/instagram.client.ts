import { Injectable, Logger } from '@nestjs/common';
import { IntelConfig } from '../intel.config.js';
import { httpJson, sleep, type HttpOptions } from '../lib/http.js';
import { META_THROTTLE_CODES, parseAppUsage, parseBusinessUseCaseUsage, TokenBucketRegistry } from '../lib/rate-limit.js';
import { ApiUsageService } from './api-usage.service.js';

export class GraphApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: number | null,
    readonly subcode: number | null,
    readonly type: string | null,
  ) {
    super(message);
    this.name = 'GraphApiError';
  }

  get isAuthError(): boolean {
    return this.code === 190 || (this.type === 'OAuthException' && (this.code === 102 || this.code === 10 || this.code === 200));
  }

  get isThrottle(): boolean {
    return this.code !== null && META_THROTTLE_CODES.has(this.code);
  }
}

export interface IgProfile {
  user_id?: string;
  id: string;
  username: string;
  name?: string;
  account_type?: string;
  profile_picture_url?: string;
  followers_count?: number;
  follows_count?: number;
  media_count?: number;
}

export interface IgMedia {
  id: string;
  shortcode?: string;
  permalink?: string;
  media_type?: string;
  media_product_type?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
  caption?: string;
  legacy_instagram_media_id?: string;
}

export interface IgComment {
  id: string;
  text?: string;
  timestamp?: string;
  username?: string;
  from?: { id?: string; username?: string };
}

export interface IgMediaInsights {
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  saved: number | null;
  shares: number | null;
  total_interactions: number | null;
  ig_reels_avg_watch_time?: number | null;
  raw: Record<string, number>;
}

interface GraphErrorBody {
  error?: { message?: string; type?: string; code?: number; error_subcode?: number };
}

const MEDIA_FIELDS =
  'id,shortcode,permalink,media_type,media_product_type,timestamp,like_count,comments_count,caption,legacy_instagram_media_id';
const PROFILE_FIELDS = 'user_id,id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count';
const BASE_MEDIA_METRICS = ['views', 'reach', 'likes', 'comments', 'saved', 'shares', 'total_interactions'];

@Injectable()
export class InstagramClient {
  private readonly logger = new Logger(InstagramClient.name);

  private readonly buckets = new TokenBucketRegistry(20, 200 / 3600 * 4);

  constructor(
    private readonly config: IntelConfig,
    private readonly usage: ApiUsageService,
  ) {}

  authorizeUrl(state: string): string {
    const u = new URL(`${this.config.instagramOauthBase}/oauth/authorize`);
    u.searchParams.set('client_id', this.config.instagramAppId);
    u.searchParams.set('redirect_uri', this.config.callbackUrl('instagram'));
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('scope', this.config.instagramScopes.join(','));
    u.searchParams.set('state', state);
    u.searchParams.set('enable_fb_login', '0');
    u.searchParams.set('force_reauth', 'true');
    return u.toString();
  }

  async exchangeCode(code: string): Promise<{ accessToken: string; userId: string; permissions: string[] }> {
    const res = await httpJson<Record<string, unknown> & GraphErrorBody>(`${this.config.instagramApiBase}/oauth/access_token`, {
      method: 'POST',
      form: {
        client_id: this.config.instagramAppId,
        client_secret: this.config.instagramAppSecret,
        grant_type: 'authorization_code',
        redirect_uri: this.config.callbackUrl('instagram'),
        code: code.replace(/#_$/, ''),
      },
    });
    await this.usage.log('instagram', 'oauth/access_token', null, 1, res.status);
    if (!res.ok) throw this.toError(res.status, res.body);
    const body = Array.isArray((res.body as { data?: unknown }).data)
      ? ((res.body as { data: Array<Record<string, unknown>> }).data[0] ?? {})
      : res.body;
    const accessToken = String(body['access_token'] ?? '');
    if (!accessToken) throw new GraphApiError('No access_token in code exchange', res.status, null, null, null);
    const perms = body['permissions'];
    const permissions = Array.isArray(perms) ? perms.map(String) : typeof perms === 'string' ? perms.split(',') : [];
    return { accessToken, userId: String(body['user_id'] ?? ''), permissions };
  }

  async exchangeLongLived(shortToken: string): Promise<{ accessToken: string; expiresIn: number }> {
    const res = await httpJson<{ access_token?: string; expires_in?: number } & GraphErrorBody>(
      `${this.config.instagramGraphBase}/access_token`,
      { query: { grant_type: 'ig_exchange_token', client_secret: this.config.instagramAppSecret, access_token: shortToken } },
    );
    await this.usage.log('instagram', 'access_token', null, 1, res.status);
    if (!res.ok || !res.body.access_token) throw this.toError(res.status, res.body);
    return { accessToken: res.body.access_token, expiresIn: res.body.expires_in ?? 60 * 86_400 };
  }

  async refreshLongLived(token: string): Promise<{ accessToken: string; expiresIn: number }> {
    const res = await httpJson<{ access_token?: string; expires_in?: number } & GraphErrorBody>(
      `${this.config.instagramGraphBase}/refresh_access_token`,
      { query: { grant_type: 'ig_refresh_token', access_token: token } },
    );
    await this.usage.log('instagram', 'refresh_access_token', null, 1, res.status);
    if (!res.ok || !res.body.access_token) throw this.toError(res.status, res.body);
    return { accessToken: res.body.access_token, expiresIn: res.body.expires_in ?? 60 * 86_400 };
  }

  private async graph<T>(path: string, token: string, accountRef: string, opts: HttpOptions = {}): Promise<T> {
    const scope = `account:${accountRef}`;
    await this.usage.assertNotPaused('instagram', 'app');
    await this.usage.assertNotPaused('instagram', scope);
    const bucket = this.buckets.get(accountRef);
    const wait = bucket.waitMs();
    if (wait > 0) await sleep(Math.min(wait, 10_000));
    bucket.tryTake();

    const res = await httpJson<T & GraphErrorBody>(`${this.config.igGraph}${path}`, {
      ...opts,
      query: { ...(opts.query ?? {}), access_token: token },
    });
    const bucHeader = res.headers.get('x-business-use-case-usage');
    const appHeader = res.headers.get('x-app-usage');
    const err = res.body?.error;
    const throttled = !res.ok && err?.code !== undefined && META_THROTTLE_CODES.has(err.code);
    await this.usage.recordMetaUsage(scope, parseBusinessUseCaseUsage(bucHeader), throttled, bucHeader);
    const appReading = parseAppUsage(appHeader);
    if (appReading && appReading.maxPct >= 80) await this.usage.recordMetaUsage('app', appReading, false, appHeader);
    if (!res.ok || err) {
      await this.usage.log('instagram', path.split('?')[0] ?? path, accountRef, 1, res.status);
      throw this.toError(res.status, res.body);
    }
    return res.body;
  }

  async me(token: string, accountRef: string): Promise<IgProfile> {
    return this.graph<IgProfile>('/me', token, accountRef, { query: { fields: PROFILE_FIELDS } });
  }

  async mediaPage(token: string, accountRef: string, after?: string, limit = 50): Promise<{ data: IgMedia[]; after: string | null }> {
    const body = await this.graph<{ data?: IgMedia[]; paging?: { cursors?: { after?: string }; next?: string } }>(
      '/me/media',
      token,
      accountRef,
      { query: { fields: MEDIA_FIELDS, limit, after } },
    );
    return { data: body.data ?? [], after: body.paging?.next ? (body.paging.cursors?.after ?? null) : null };
  }

  async media(token: string, accountRef: string, mediaId: string): Promise<IgMedia> {
    return this.graph<IgMedia>(`/${encodeURIComponent(mediaId)}`, token, accountRef, { query: { fields: MEDIA_FIELDS } });
  }

  async mediaInsights(token: string, accountRef: string, mediaId: string, productType?: string): Promise<IgMediaInsights> {
    const metrics = [...BASE_MEDIA_METRICS];
    if (productType === 'REELS') metrics.push('ig_reels_avg_watch_time');
    const fetchSet = async (set: string[]) =>
      this.graph<{ data?: Array<{ name: string; values?: Array<{ value: number }>; total_value?: { value: number } }> }>(
        `/${encodeURIComponent(mediaId)}/insights`,
        token,
        accountRef,
        { query: { metric: set.join(',') } },
      );
    let body;
    try {
      body = await fetchSet(metrics);
    } catch (e) {
      if (e instanceof GraphApiError && e.code === 100) body = await fetchSet(['reach', 'likes', 'comments', 'saved', 'shares']);
      else throw e;
    }
    const raw: Record<string, number> = {};
    for (const m of body.data ?? []) {
      const v = m.total_value?.value ?? m.values?.[0]?.value;
      if (typeof v === 'number') raw[m.name] = v;
    }
    const get = (k: string) => (typeof raw[k] === 'number' ? (raw[k] as number) : null);
    return {
      views: get('views'),
      reach: get('reach'),
      likes: get('likes'),
      comments: get('comments'),
      saved: get('saved'),
      shares: get('shares'),
      total_interactions: get('total_interactions'),
      ig_reels_avg_watch_time: get('ig_reels_avg_watch_time'),
      raw,
    };
  }

  async accountInsights(token: string, accountRef: string, igUserId: string, days = 28): Promise<Record<string, number>> {
    const until = Math.floor(Date.now() / 1000);
    const since = until - days * 86_400;
    const body = await this.graph<{ data?: Array<{ name: string; total_value?: { value: number } }> }>(
      `/${encodeURIComponent(igUserId)}/insights`,
      token,
      accountRef,
      {
        query: {
          metric: 'reach,views,accounts_engaged,total_interactions,likes,comments,saves,shares,follows_and_unfollows',
          period: 'day',
          metric_type: 'total_value',
          since,
          until,
        },
      },
    );
    const out: Record<string, number> = {};
    for (const m of body.data ?? []) if (typeof m.total_value?.value === 'number') out[m.name] = m.total_value.value;
    return out;
  }

  async followerCountSeries(token: string, accountRef: string, igUserId: string, days = 30): Promise<Array<{ date: string; value: number }>> {
    const until = Math.floor(Date.now() / 1000);
    const since = until - Math.min(30, days) * 86_400;
    const body = await this.graph<{ data?: Array<{ name: string; values?: Array<{ value: number; end_time: string }> }> }>(
      `/${encodeURIComponent(igUserId)}/insights`,
      token,
      accountRef,
      { query: { metric: 'follower_count', period: 'day', since, until } },
    );
    const series = body.data?.find((d) => d.name === 'follower_count')?.values ?? [];
    return series.map((v) => ({ date: v.end_time.slice(0, 10), value: v.value }));
  }

  async followerDemographics(
    token: string,
    accountRef: string,
    igUserId: string,
    breakdown: 'country' | 'age' | 'gender' | 'city',
  ): Promise<Record<string, number>> {
    const body = await this.graph<{
      data?: Array<{ total_value?: { breakdowns?: Array<{ results?: Array<{ dimension_values: string[]; value: number }> }> } }>;
    }>(`/${encodeURIComponent(igUserId)}/insights`, token, accountRef, {
      query: { metric: 'follower_demographics', period: 'lifetime', timeframe: 'this_month', breakdown, metric_type: 'total_value' },
    });
    const results = body.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? [];
    const total = results.reduce((s, r) => s + r.value, 0);
    const out: Record<string, number> = {};
    if (total <= 0) return out;
    for (const r of results) {
      const key = r.dimension_values.join('|');
      out[key] = (out[key] ?? 0) + r.value / total;
    }
    return out;
  }

  async comments(token: string, accountRef: string, mediaId: string, limit = 50): Promise<IgComment[]> {
    const body = await this.graph<{ data?: IgComment[] }>(`/${encodeURIComponent(mediaId)}/comments`, token, accountRef, {
      query: { fields: 'id,text,timestamp,username,from', limit },
    });
    return body.data ?? [];
  }

  private async fbGraph<T>(path: string, token: string, igUserId: string, query: HttpOptions['query']): Promise<T> {
    await this.usage.assertNotPaused('facebook', 'app');
    const res = await httpJson<T & GraphErrorBody>(`${this.config.fbGraph}${path}`, { query: { ...query, access_token: token } });
    const appHeader = res.headers.get('x-app-usage');
    const reading = parseAppUsage(appHeader);
    const err = res.body?.error;
    const throttled = !res.ok && err?.code !== undefined && META_THROTTLE_CODES.has(err.code);
    if (throttled || (reading && reading.maxPct >= 80)) {
      const minutes = throttled ? 60 : reading && reading.maxPct >= 95 ? 30 : 5;
      await this.usage.pause('facebook', 'app', new Date(Date.now() + minutes * 60_000), throttled ? 'throttled' : 'app usage high', {
        header: appHeader,
      });
    }
    await this.usage.log('facebook', path.split('?')[0] ?? path, igUserId, 1, res.status);
    if (!res.ok || err) throw this.toError(res.status, res.body);
    return res.body;
  }

  async hashtagSearch(token: string, igUserId: string, tag: string): Promise<string | null> {
    const body = await this.fbGraph<{ data?: Array<{ id: string }> }>('/ig_hashtag_search', token, igUserId, { user_id: igUserId, q: tag });
    return body.data?.[0]?.id ?? null;
  }

  async hashtagMedia(
    token: string,
    igUserId: string,
    hashtagId: string,
    edge: 'top_media' | 'recent_media',
  ): Promise<Array<{ id: string; caption?: string; media_type?: string; like_count?: number; comments_count?: number; permalink?: string; timestamp?: string }>> {
    const body = await this.fbGraph<{ data?: Array<{ id: string; caption?: string; media_type?: string; like_count?: number; comments_count?: number; permalink?: string; timestamp?: string }> }>(
      `/${encodeURIComponent(hashtagId)}/${edge}`,
      token,
      igUserId,
      { user_id: igUserId, fields: 'id,caption,media_type,comments_count,like_count,permalink,timestamp', limit: 50 },
    );
    return body.data ?? [];
  }

  private toError(status: number, body: GraphErrorBody | Record<string, unknown>): GraphApiError {
    const e = (body as GraphErrorBody).error;
    const msg = e?.message ?? (typeof (body as Record<string, unknown>)['error_message'] === 'string' ? String((body as Record<string, unknown>)['error_message']) : `HTTP ${status}`);
    const code = e?.code ?? (typeof (body as Record<string, unknown>)['code'] === 'number' ? Number((body as Record<string, unknown>)['code']) : null);
    if (status >= 500) this.logger.warn(`Instagram API ${status}: ${msg}`);
    return new GraphApiError(msg, status, code, e?.error_subcode ?? null, e?.type ?? (typeof (body as Record<string, unknown>)['error_type'] === 'string' ? String((body as Record<string, unknown>)['error_type']) : null));
  }
}
