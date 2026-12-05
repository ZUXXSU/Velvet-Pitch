import { Injectable } from '@nestjs/common';
import { IntelConfig } from '../intel.config.js';
import { chunk, httpJson, type HttpOptions } from '../lib/http.js';
import { ApiUsageService, QuotaPausedError } from './api-usage.service.js';

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string | null,
  ) {
    super(message);
    this.name = 'YouTubeApiError';
  }

  get isAuthError(): boolean {
    return this.status === 401 || this.reason === 'invalid_grant' || this.reason === 'authError';
  }
}

export interface YtVideo {
  id: string;
  snippet?: { publishedAt?: string; channelId?: string; title?: string; description?: string; tags?: string[] };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  contentDetails?: { duration?: string };
}

export interface YtChannel {
  id: string;
  snippet?: { title?: string; customUrl?: string; thumbnails?: { default?: { url?: string }; high?: { url?: string } } };
  statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean };
  contentDetails?: { relatedPlaylists?: { uploads?: string } };
}

export interface GoogleTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
  scopes: string[];
}

interface GoogleErrorBody {
  error?: { code?: number; message?: string; errors?: Array<{ reason?: string }> } | string;
  error_description?: string;
}

export function parseIsoDurationSec(iso: string | undefined): number | null {
  if (!iso) return null;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return null;
  return Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
}

@Injectable()
export class YouTubeClient {
  constructor(
    private readonly config: IntelConfig,
    private readonly usage: ApiUsageService,
  ) {}

  authorizeUrl(state: string): string {
    const u = new URL(`${this.config.googleOauthBase}/o/oauth2/v2/auth`);
    u.searchParams.set('client_id', this.config.googleClientId);
    u.searchParams.set('redirect_uri', this.config.callbackUrl('youtube'));
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('scope', this.config.youtubeScopes.join(' '));
    u.searchParams.set('access_type', 'offline');
    u.searchParams.set('prompt', 'consent');
    u.searchParams.set('include_granted_scopes', 'true');
    u.searchParams.set('state', state);
    return u.toString();
  }

  async exchangeCode(code: string): Promise<GoogleTokens> {
    return this.token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.config.callbackUrl('youtube'),
      client_id: this.config.googleClientId,
      client_secret: this.config.googleClientSecret,
    });
  }

  async refresh(refreshToken: string): Promise<GoogleTokens> {
    const t = await this.token({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: this.config.googleClientId,
      client_secret: this.config.googleClientSecret,
    });
    return { ...t, refreshToken: t.refreshToken ?? refreshToken };
  }

  async revoke(token: string): Promise<void> {
    await httpJson(this.config.googleRevokeUrl, { method: 'POST', form: { token } });
  }

  private async token(form: Record<string, string>): Promise<GoogleTokens> {
    const res = await httpJson<{ access_token?: string; refresh_token?: string; expires_in?: number; scope?: string } & GoogleErrorBody>(
      this.config.googleTokenUrl,
      { method: 'POST', form },
    );
    if (!res.ok || !res.body.access_token) {
      const reason = typeof res.body.error === 'string' ? res.body.error : null;
      throw new YouTubeApiError(res.body.error_description ?? `Google token error ${res.status}`, res.status, reason);
    }
    return {
      accessToken: res.body.access_token,
      refreshToken: res.body.refresh_token ?? null,
      expiresIn: res.body.expires_in ?? 3600,
      scopes: (res.body.scope ?? '').split(' ').filter(Boolean),
    };
  }

  private async data<T>(path: string, query: HttpOptions['query'], accessToken?: string): Promise<T> {
    await this.usage.assertYoutubeBudget(1);
    const res = await httpJson<T & GoogleErrorBody>(`${this.config.youtubeApiBase}${path}`, {
      query: accessToken ? query : { ...query, key: this.config.youtubeApiKey },
      headers: accessToken ? { authorization: `Bearer ${accessToken}` } : {},
    });
    await this.usage.log('youtube', path, null, 1, res.status);
    if (!res.ok) {
      const err = typeof res.body.error === 'object' ? res.body.error : undefined;
      const reason = err?.errors?.[0]?.reason ?? null;
      if (res.status === 403 && (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded')) {
        const until = await this.usage.pauseYoutubeUntilReset(reason);
        throw new QuotaPausedError('youtube', 'project', until);
      }
      throw new YouTubeApiError(err?.message ?? `YouTube API ${res.status}`, res.status, reason);
    }
    return res.body;
  }

  async myChannel(accessToken: string): Promise<YtChannel | null> {
    const body = await this.data<{ items?: YtChannel[] }>('/channels', { part: 'snippet,statistics,contentDetails', mine: true }, accessToken);
    return body.items?.[0] ?? null;
  }

  async channelByHandle(handle: string): Promise<YtChannel | null> {
    const h = handle.startsWith('@') ? handle : `@${handle}`;
    const body = await this.data<{ items?: YtChannel[] }>('/channels', { part: 'snippet,statistics,contentDetails', forHandle: h });
    return body.items?.[0] ?? null;
  }

  async channelsById(ids: string[]): Promise<YtChannel[]> {
    const out: YtChannel[] = [];
    for (const batch of chunk(ids, 50)) {
      const body = await this.data<{ items?: YtChannel[] }>('/channels', { part: 'snippet,statistics,contentDetails', id: batch.join(','), maxResults: 50 });
      out.push(...(body.items ?? []));
    }
    return out;
  }

  async videos(ids: string[], accessToken?: string): Promise<YtVideo[]> {
    const unique = [...new Set(ids)];
    const out: YtVideo[] = [];
    for (const batch of chunk(unique, 50)) {
      const body = await this.data<{ items?: YtVideo[] }>(
        '/videos',
        { part: 'snippet,statistics,contentDetails', id: batch.join(','), maxResults: 50 },
        accessToken,
      );
      out.push(...(body.items ?? []));
    }
    return out;
  }

  async recentUploads(uploadsPlaylistId: string, max = 25, accessToken?: string): Promise<string[]> {
    const body = await this.data<{ items?: Array<{ contentDetails?: { videoId?: string } }> }>(
      '/playlistItems',
      { part: 'contentDetails', playlistId: uploadsPlaylistId, maxResults: Math.min(50, max) },
      accessToken,
    );
    return (body.items ?? []).map((i) => i.contentDetails?.videoId).filter((v): v is string => Boolean(v));
  }

  async commentThreads(videoId: string, max = 50): Promise<Array<{ id: string; author: string; text: string; publishedAt: string }>> {
    const body = await this.data<{
      items?: Array<{ id: string; snippet?: { topLevelComment?: { snippet?: { authorChannelId?: { value?: string }; authorDisplayName?: string; textOriginal?: string; publishedAt?: string } } } }>;
    }>('/commentThreads', { part: 'snippet', videoId, maxResults: Math.min(100, max), order: 'time', textFormat: 'plainText' });
    return (body.items ?? []).map((i) => {
      const s = i.snippet?.topLevelComment?.snippet;
      return {
        id: i.id,
        author: s?.authorChannelId?.value ?? s?.authorDisplayName ?? 'unknown',
        text: s?.textOriginal ?? '',
        publishedAt: s?.publishedAt ?? new Date().toISOString(),
      };
    });
  }

  private async analytics(query: HttpOptions['query'], accessToken: string): Promise<{ columnHeaders?: Array<{ name: string }>; rows?: Array<Array<string | number>> }> {
    const res = await httpJson<{ columnHeaders?: Array<{ name: string }>; rows?: Array<Array<string | number>> } & GoogleErrorBody>(
      `${this.config.youtubeAnalyticsBase}/reports`,
      { query: { ids: 'channel==MINE', ...query }, headers: { authorization: `Bearer ${accessToken}` } },
    );
    await this.usage.log('youtube', 'analytics/reports', null, 0, res.status);
    if (!res.ok) {
      const err = typeof res.body.error === 'object' ? res.body.error : undefined;
      throw new YouTubeApiError(err?.message ?? `YouTube Analytics ${res.status}`, res.status, err?.errors?.[0]?.reason ?? null);
    }
    return res.body;
  }

  private static rowsToObjects(body: { columnHeaders?: Array<{ name: string }>; rows?: Array<Array<string | number>> }): Array<Record<string, string | number>> {
    const cols = (body.columnHeaders ?? []).map((c) => c.name);
    return (body.rows ?? []).map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? 0])));
  }

  async videoAnalytics(
    accessToken: string,
    videoId: string,
    startDate: string,
    endDate: string,
  ): Promise<{ views: number; likes: number; comments: number; shares: number; estimatedMinutesWatched: number; averageViewDuration: number } | null> {
    const body = await this.analytics(
      {
        startDate,
        endDate,
        metrics: 'views,likes,comments,shares,estimatedMinutesWatched,averageViewDuration',
        filters: `video==${videoId}`,
      },
      accessToken,
    );
    const row = YouTubeClient.rowsToObjects(body)[0];
    if (!row) return null;
    const n = (k: string) => Number(row[k] ?? 0);
    return {
      views: n('views'),
      likes: n('likes'),
      comments: n('comments'),
      shares: n('shares'),
      estimatedMinutesWatched: n('estimatedMinutesWatched'),
      averageViewDuration: n('averageViewDuration'),
    };
  }

  async channelDemographics(accessToken: string, startDate: string, endDate: string): Promise<{ age: Record<string, number>; gender: Record<string, number>; country: Record<string, number> }> {
    const [ageGender, geo] = await Promise.all([
      this.analytics({ startDate, endDate, metrics: 'viewerPercentage', dimensions: 'ageGroup,gender' }, accessToken),
      this.analytics({ startDate, endDate, metrics: 'views', dimensions: 'country', sort: '-views', maxResults: 50 }, accessToken),
    ]);
    const age: Record<string, number> = {};
    const gender: Record<string, number> = {};
    for (const r of YouTubeClient.rowsToObjects(ageGender)) {
      const pct = Number(r['viewerPercentage'] ?? 0) / 100;
      const a = String(r['ageGroup'] ?? '').replace(/^age/, '');
      const g = String(r['gender'] ?? '');
      age[a] = (age[a] ?? 0) + pct;
      gender[g] = (gender[g] ?? 0) + pct;
    }
    const country: Record<string, number> = {};
    const geoRows = YouTubeClient.rowsToObjects(geo);
    const total = geoRows.reduce((s, r) => s + Number(r['views'] ?? 0), 0);
    if (total > 0) for (const r of geoRows) country[String(r['country'])] = Number(r['views'] ?? 0) / total;
    return { age, gender, country };
  }
}
