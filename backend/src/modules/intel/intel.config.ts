import { Injectable } from '@nestjs/common';

function str(key: string, fallback = ''): string {
  const v = process.env[key];
  return v !== undefined && v.trim() !== '' ? v.trim() : fallback;
}

function int(key: string, fallback: number): number {
  const v = Number.parseInt(process.env[key] ?? '', 10);
  return Number.isFinite(v) ? v : fallback;
}

function bool(key: string, fallback: boolean): boolean {
  const v = (process.env[key] ?? '').trim().toLowerCase();
  if (v === 'true' || v === '1' || v === 'yes') return true;
  if (v === 'false' || v === '0' || v === 'no') return false;
  return fallback;
}

function base(key: string, fallback: string): string {
  return str(key, fallback).replace(/\/+$/, '');
}

@Injectable()
export class IntelConfig {

  readonly instagramOauthBase = base('INSTAGRAM_OAUTH_BASE', 'https://www.instagram.com');
  readonly instagramApiBase = base('INSTAGRAM_API_BASE', 'https://api.instagram.com');
  readonly instagramGraphBase = base('INSTAGRAM_GRAPH_BASE', 'https://graph.instagram.com');
  readonly facebookGraphBase = base('FACEBOOK_GRAPH_BASE', 'https://graph.facebook.com');
  readonly googleOauthBase = base('GOOGLE_OAUTH_BASE', 'https://accounts.google.com');
  readonly googleTokenUrl = str('GOOGLE_TOKEN_URL', 'https://oauth2.googleapis.com/token');
  readonly googleRevokeUrl = str('GOOGLE_REVOKE_URL', 'https://oauth2.googleapis.com/revoke');
  readonly youtubeApiBase = base('YOUTUBE_API_BASE', 'https://www.googleapis.com/youtube/v3');
  readonly youtubeAnalyticsBase = base('YOUTUBE_ANALYTICS_BASE', 'https://youtubeanalytics.googleapis.com/v2');

  readonly instagramAppId = str('INSTAGRAM_APP_ID', str('META_APP_ID'));
  readonly instagramAppSecret = str('INSTAGRAM_APP_SECRET', str('META_APP_SECRET'));
  readonly metaAppSecret = str('META_APP_SECRET');

  readonly instagramGraphVersion = str('INSTAGRAM_GRAPH_VERSION', 'v23.0');
  readonly facebookGraphVersion = str('FACEBOOK_GRAPH_VERSION', 'v23.0');
  readonly instagramScopes = ['instagram_business_basic', 'instagram_business_manage_insights'];

  readonly googleClientId = str('GOOGLE_OAUTH_CLIENT_ID');
  readonly googleClientSecret = str('GOOGLE_OAUTH_CLIENT_SECRET');
  readonly youtubeApiKey = str('YOUTUBE_API_KEY');
  readonly youtubeScopes = [
    'https://www.googleapis.com/auth/youtube.readonly',
    'https://www.googleapis.com/auth/yt-analytics.readonly',
  ];

  readonly youtubeDailyQuota = int('YOUTUBE_DAILY_QUOTA', 9000);

  readonly publicApiUrl = base('PUBLIC_API_URL', 'http://localhost:8080');
  readonly publicWebUrl = base('PUBLIC_WEB_URL', 'http://localhost:8080');

  readonly appDeepLink = str('APP_SOCIAL_CALLBACK_DEEPLINK', 'velvetpitch://socials/callback');

  readonly stateSecret = str('SOCIAL_STATE_SECRET', str('META_APP_SECRET', str('JWT_PRIVATE_KEY', 'velvet-dev-state-secret')));
  readonly scheduleCrons = bool('INTEL_SCHEDULE_CRONS', true);
  readonly pollBatchSize = int('INTEL_POLL_BATCH', 200);
  readonly pollConcurrency = int('INTEL_POLL_CONCURRENCY', 8);

  get instagramConfigured(): boolean {
    return Boolean(this.instagramAppId && this.instagramAppSecret);
  }

  get youtubeOauthConfigured(): boolean {
    return Boolean(this.googleClientId && this.googleClientSecret);
  }

  get igGraph(): string {
    return this.instagramGraphVersion ? `${this.instagramGraphBase}/${this.instagramGraphVersion}` : this.instagramGraphBase;
  }

  get fbGraph(): string {
    return this.facebookGraphVersion ? `${this.facebookGraphBase}/${this.facebookGraphVersion}` : this.facebookGraphBase;
  }

  callbackUrl(platform: 'instagram' | 'youtube'): string {
    return `${this.publicApiUrl}/v1/social/${platform}/callback`;
  }
}
