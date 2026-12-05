import type { ClockState } from './lib/time.ts';

export type AccountType = 'MEDIA_CREATOR' | 'BUSINESS' | 'PERSONAL';
export type PersonaKind = 'creator' | 'public' | 'house';
export type MediaType = 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
export type ProductType = 'FEED' | 'REELS' | 'STORY';
export type MediaState = 'live' | 'removed' | 'private' | 'copyright_muted';
export type VideoPrivacy = 'public' | 'unlisted' | 'private' | 'deleted';

export interface Demographics {
  age: Record<string, number>;
  gender: Record<string, number>;
  country: Record<string, number>;
  city: Record<string, number>;
}

export interface YtChannel {
  channelId: string;
  handle: string;
  title: string;
  description: string;
  subscribersBase: number;
  hiddenSubs: boolean;
  uploadsPlaylistId: string;
  createdAt: number;
  country: string;
}

export interface Persona {
  id: string;
  kind: PersonaKind;
  name: string;
  igUserId: string;
  appScopedId: string;
  igUsername: string;
  fbUserId: string;
  pageId: string | null;
  accountType: AccountType;
  followersBase: number;
  followersAnchor: number;
  followerDailyPct: number;
  followsCount: number;
  category: string;
  tier: string;
  er: number;
  avgViews: number;
  city: string;
  state: string;
  languages: string[];
  bio: string;
  website: string | null;
  avatar: string;
  createdAt: number;
  demographics: Demographics;
  yt: YtChannel | null;
  googleSub: string;
  email: string;
  postEveryHours: number | null;
  nextPostAt: number | null;
  ageGated: boolean;
}

export interface Curve {
  peak: number;
  t50Hours: number;
  k: number;
  tailDailyPct: number;
  likeRate: number;
  commentRate: number;
  saveRate: number;
  shareRate: number;
  reachRatio: number;
  watchRatio: number;
  noise: number;
  viralAtHours: number | null;
  viralMult: number;
}

export interface Media {
  id: string;
  shortcode: string;
  aliases: string[];
  legacyPk: string;
  ownerId: string;
  collaborators: string[];
  mediaType: MediaType;
  productType: ProductType;
  caption: string;
  hashtags: string[];
  publishedAt: number;
  durationSec: number | null;
  childrenCount: number;
  state: MediaState;
  sponsored: boolean;
  brand: string | null;
  mediaUrlOmitted: boolean;
  curve: Curve;
  overrides: Record<string, number>;
  hw: Record<string, number>;
}

export interface Video {
  id: string;
  aliases: string[];
  channelPersonaId: string;
  title: string;
  description: string;
  tags: string[];
  publishedAt: number;
  durationSec: number;
  isShort: boolean;
  privacy: VideoPrivacy;
  sponsored: boolean;
  curve: Curve;
  overrides: Record<string, number>;
  hw: Record<string, number>;
}

export type TokenKind =
  | 'ig_short'
  | 'ig_long'
  | 'fb_user'
  | 'fb_page'
  | 'fb_app'
  | 'google_access'
  | 'google_refresh'
  | 'google_service';

export interface Token {
  token: string;
  kind: TokenKind;
  clientId: string;
  personaId: string | null;
  scopes: string[];
  issuedAt: number;
  expiresAt: number | null;
  revoked: boolean;
  revokedReason: string | null;
  parent: string | null;
  subject: string | null;
}

export interface AuthCode {
  code: string;
  kind: 'ig' | 'google';
  clientId: string;
  personaId: string;
  scopes: string[];
  redirectUri: string;
  codeChallenge: string | null;
  codeChallengeMethod: string | null;
  nonce: string | null;
  accessType: string | null;
  prompt: string | null;
  expiresAt: number;
  used: boolean;
}

export interface HashtagEntry {
  igUserId: string;
  tag: string;
  hashtagId: string;
  firstQueriedAt: number;
}

export interface ScenarioScope {
  personaId?: string;
  token?: string;
  mediaId?: string;
  videoId?: string;
  route?: string;
  vhost?: string;
}

export interface ScenarioRule {
  id: string;
  preset: string;
  scope: ScenarioScope;
  params: Record<string, unknown>;
  createdAt: number;
  until: number | null;
  remaining: number | null;
  hits: number;
}

export interface WebhookLog {
  id: string;
  ts: number;
  realTs: string;
  kind: 'deauthorize' | 'data-deletion';
  variant: string;
  personaId: string;
  url: string;
  payload: Record<string, unknown>;
  signedRequest: string;
  targetStatus: number | null;
  targetBody: string;
  verdict: 'pass' | 'fail';
  note: string;
}

export interface SigningKey {
  kid: string;
  privatePem: string;
  publicJwk: Record<string, unknown>;
  createdAt: number;
}

export interface YtQuotaEntry {
  day: string;
  used: number;
}

export interface State {
  version: number;
  seed: string;
  createdAt: number;
  clock: ClockState;
  personas: Record<string, Persona>;
  media: Record<string, Media>;
  videos: Record<string, Video>;
  codes: Record<string, AuthCode>;
  tokens: Record<string, Token>;
  hashtags: HashtagEntry[];
  hashtagNames: Record<string, string>;
  scenarios: ScenarioRule[];
  webhooks: WebhookLog[];
  ytQuota: Record<string, YtQuotaEntry>;
  googleConsents: Record<string, string[]>;
  signingKeys: SigningKey[];
  counter: number;
}

export interface RequestLogEntry {
  id: number;
  ts: number;
  realTs: string;
  vhost: string;
  host: string;
  method: string;
  url: string;
  route: string;
  status: number;
  latencyMs: number;
  personaId: string | null;
  tokenKind: string | null;
  scenario: string | null;
  reqHeaders: Record<string, string>;
  reqBody: string;
  resBody: string;
}
