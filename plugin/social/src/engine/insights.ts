import { config } from '../config.ts';
import type { App } from '../context.ts';
import { GE, GraphError } from '../lib/http.ts';
import { DAY, graphTime, HOUR, MIN } from '../lib/time.ts';
import type { Media, Persona } from '../types.ts';
import { followersAt, type MediaMetrics, observeMedia, rawMediaMetrics } from './growth.ts';
import { isPersonal } from './visibility.ts';

export const MEDIA_METRICS: Record<'FEED' | 'REELS' | 'STORY', string[]> = {
  FEED: ['views', 'reach', 'likes', 'comments', 'saved', 'shares', 'reposts', 'total_interactions', 'follows', 'profile_visits', 'profile_activity'],
  REELS: ['views', 'reach', 'likes', 'comments', 'saved', 'shares', 'reposts', 'total_interactions', 'ig_reels_avg_watch_time', 'crossposted_views', 'facebook_views', 'reels_skip_rate'],
  STORY: ['views', 'reach', 'replies', 'shares', 'navigation', 'follows', 'profile_visits', 'profile_activity', 'total_interactions'],
};

const DEPRECATED_MEDIA = new Set([
  'impressions',
  'plays',
  'clips_replays_count',
  'ig_reels_aggregated_all_plays_count',
  'video_views',
  'engagement',
  'taps_forward',
  'taps_back',
  'exits',
  'carousel_album_impressions',
  'carousel_album_reach',
  'carousel_album_engagement',
  'carousel_album_saved',
  'carousel_album_video_views',
]);

const TITLES: Record<string, [string, string]> = {
  views: ['Views', 'The number of times your content was played or displayed.'],
  reach: ['Accounts reached', 'The number of unique accounts that have seen your content, at least once.'],
  likes: ['Likes', 'The number of likes on your content.'],
  comments: ['Comments', 'The number of comments on your content.'],
  saved: ['Saves', 'The number of saves of your content.'],
  saves: ['Saves', 'The number of saves of your content.'],
  shares: ['Shares', 'The number of shares of your content.'],
  reposts: ['Reposts', 'The number of times your content was reposted.'],
  replies: ['Replies', 'The number of replies to your story.'],
  total_interactions: ['Interactions', 'The number of likes, saves, comments and shares on your content.'],
  follows: ['Follows', 'The number of accounts that followed you from this content.'],
  profile_visits: ['Profile visits', 'The number of times your profile was visited from this content.'],
  profile_activity: ['Profile activity', 'The number of actions people take when they visit your profile after engaging with your post.'],
  navigation: ['Navigation', 'The total number of actions taken from your story.'],
  ig_reels_avg_watch_time: ['Average watch time', 'The average amount of time spent playing the reel (ms).'],
  crossposted_views: ['Crossposted views', 'Views of the reel crossposted to Facebook.'],
  facebook_views: ['Facebook views', 'Views of the reel on Facebook.'],
  reels_skip_rate: ['Skip rate', 'The percentage of views that skipped the reel in the first 3 seconds.'],
  accounts_engaged: ['Accounts engaged', 'The number of accounts that have interacted with your content.'],
  follows_and_unfollows: ['Follows and unfollows', 'The number of accounts that followed or unfollowed you.'],
  profile_links_taps: ['Profile links taps', 'The number of taps on your business address, call button, email button and text button.'],
  follower_count: ['Follower count', 'Total number of new followers each day within the specified range.'],
  follower_demographics: ['Follower demographics', 'The demographic characteristics of followers, including countries, cities and gender distribution.'],
  engaged_audience_demographics: ['Engaged audience demographics', 'The demographic characteristics of the engaged audience, including countries, cities and gender distribution.'],
  online_followers: ['Online followers', 'Total number of your followers who were online during the specified range.'],
};

function titled(name: string): { title: string; description: string } {
  const t = TITLES[name];
  return { title: t?.[0] ?? name, description: t?.[1] ?? '' };
}

export function splitMetrics(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function mediaInsights(app: App, m: Media, metricParam: string | undefined, breakdown: string | undefined): Array<Record<string, unknown>> {
  const metrics = splitMetrics(metricParam);
  if (metrics.length === 0) throw GE.param('(#100) The parameter metric is required');
  const allowed = MEDIA_METRICS[m.productType];
  const all = new Set([...MEDIA_METRICS.FEED, ...MEDIA_METRICS.REELS, ...MEDIA_METRICS.STORY, 'link_clicks']);
  metrics.forEach((name, i) => {
    if (DEPRECATED_MEDIA.has(name)) {
      throw GE.param(`(#100) Starting from v22.0 and for all versions on April 21, 2025, the ${name} metric is no longer supported. Please use views instead.`);
    }
    if (!all.has(name)) throw GE.param(`(#100) metric[${i}] must be one of the following values: ${[...all].join(', ')}`);
    if (!allowed.includes(name)) {
      throw GE.param(`(#100) The Media Insights API does not support the ${name} metric for this media product type (${m.productType}).`);
    }
  });
  const now = app.store.now();
  if (m.productType === 'STORY' && now - m.publishedAt >= 24 * HOUR) return [];
  const lagRule = app.scenarios.find('ig.insights_lag', { personaId: m.ownerId, mediaId: m.id });
  const lagHours = lagRule ? Number(lagRule.params['hours'] ?? 48) : 0;
  if (lagRule && now - m.publishedAt < lagHours * HOUR) {
    app.scenarios.hit(lagRule);
    return [];
  }
  if (config.insightsLagMin > 0 && now - m.publishedAt < config.insightsLagMin * MIN) return [];
  const obs = observeMedia(m, now - config.insightsLagMin * MIN, 'ins');
  return metrics.map((name) => {
    const value = obs[name as keyof MediaMetrics] ?? 0;
    const base = { name, period: 'lifetime', ...titled(name), id: `${m.id}/insights/${name}/lifetime` };
    if (name === 'navigation' && breakdown === 'story_navigation_action_type') {
      const split: Array<[string, number]> = [
        ['TAP_FORWARD', 0.62],
        ['TAP_BACK', 0.14],
        ['TAP_EXIT', 0.12],
        ['SWIPE_FORWARD', 0.12],
      ];
      return {
        ...base,
        total_value: {
          value,
          breakdowns: [{ dimension_keys: ['story_navigation_action_type'], results: split.map(([k, s]) => ({ dimension_values: [k], value: Math.round(value * s) })) }],
        },
      };
    }
    return { ...base, values: [{ value }] };
  });
}

const DEPRECATED_USER = new Set([
  'impressions',
  'profile_views',
  'website_clicks',
  'email_contacts',
  'phone_call_clicks',
  'text_message_clicks',
  'get_directions_clicks',
  'audience_gender_age',
  'audience_country',
  'audience_city',
  'audience_locale',
]);

const TOTAL_VALUE_METRICS = new Set([
  'reach',
  'views',
  'accounts_engaged',
  'total_interactions',
  'likes',
  'comments',
  'saves',
  'shares',
  'replies',
  'reposts',
  'follows_and_unfollows',
  'profile_links_taps',
]);
const TIME_SERIES_METRICS = new Set(['reach', 'follower_count', 'online_followers']);
const DEMOGRAPHIC_METRICS = new Set(['follower_demographics', 'engaged_audience_demographics']);
const USER_METRICS = [...new Set([...TOTAL_VALUE_METRICS, ...TIME_SERIES_METRICS, ...DEMOGRAPHIC_METRICS])];

interface Aggregate {
  views: number;
  reach: number;
  likes: number;
  comments: number;
  saves: number;
  shares: number;
  reposts: number;
  replies: number;
  total_interactions: number;
  accounts_engaged: number;
  profile_links_taps: number;
  byType: Record<string, { views: number; reach: number; interactions: number }>;
}

function aggregate(app: App, p: Persona, since: number, until: number): Aggregate {
  const out: Aggregate = {
    views: 0,
    reach: 0,
    likes: 0,
    comments: 0,
    saves: 0,
    shares: 0,
    reposts: 0,
    replies: 0,
    total_interactions: 0,
    accounts_engaged: 0,
    profile_links_taps: 0,
    byType: {},
  };
  for (const m of app.store.mediaOf(p.id)) {
    if (m.publishedAt >= until) continue;
    const a = rawMediaMetrics(m, Math.max(since, m.publishedAt));
    const b = rawMediaMetrics(m, until);
    const d = (k: keyof MediaMetrics) => Math.max(0, b[k] - a[k]);
    const views = d('views');
    if (views <= 0) continue;
    out.views += views;
    out.reach += d('reach');
    out.likes += d('likes');
    out.comments += d('comments');
    out.saves += d('saved');
    out.shares += d('shares');
    out.reposts += d('reposts');
    out.replies += d('replies');
    const inter = d('likes') + d('comments') + d('saved') + d('shares') + d('reposts');
    out.total_interactions += inter;
    out.profile_links_taps += d('profile_visits') * 0.08;
    const typeKey = m.productType === 'REELS' ? 'REEL' : m.productType === 'STORY' ? 'STORY' : m.mediaType === 'CAROUSEL_ALBUM' ? 'CAROUSEL_CONTAINER' : 'POST';
    const t = (out.byType[typeKey] ??= { views: 0, reach: 0, interactions: 0 });
    t.views += views;
    t.reach += d('reach');
    t.interactions += inter;
  }
  const days = Math.max(1, (until - since) / DAY);
  const followers = followersAt(p, until);
  out.views += followers * 0.04 * days;
  out.reach = out.reach * 0.7 + followers * 0.015 * days;
  out.accounts_engaged = out.total_interactions * 0.62;
  return out;
}

function engagedBase(p: Persona, followers: number): number {
  return Math.round(followers * Math.min(0.6, (p.er / 100) * 3));
}

function demographicsResult(p: Persona, metric: string, breakdowns: string[], followers: number): Array<{ dimension_values: string[]; value: number }> {
  const base = metric === 'engaged_audience_demographics' ? engagedBase(p, followers) : followers;
  const dist = (key: string): Record<string, number> => {
    const d = p.demographics;
    if (key === 'age') return d.age;
    if (key === 'gender') return d.gender;
    if (key === 'country') return d.country;
    return d.city;
  };
  let combos: Array<{ dims: string[]; share: number }> = [{ dims: [], share: 1 }];
  for (const b of breakdowns) {
    const next: Array<{ dims: string[]; share: number }> = [];
    for (const c of combos) for (const [k, s] of Object.entries(dist(b))) next.push({ dims: [...c.dims, k], share: c.share * s });
    combos = next;
  }
  return combos
    .map((c) => ({ dimension_values: c.dims, value: Math.round(base * c.share) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 45);
}

function parseTs(v: string | undefined): number | null {
  if (!v) return null;
  if (/^\d+$/.test(v)) return Number(v) * 1000;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

function dayEnd(ms: number): number {
  return Math.floor(ms / DAY) * DAY + 7 * HOUR;
}

export function userInsights(app: App, p: Persona, q: Record<string, string>): Array<Record<string, unknown>> {
  const metrics = splitMetrics(q['metric']);
  if (metrics.length === 0) throw GE.param('(#100) The parameter metric is required');
  if (isPersonal(app, p)) throw new GraphError(400, 10, '(#10) User insights are not available for personal accounts. Switch to a professional account.');
  metrics.forEach((name, i) => {
    if (DEPRECATED_USER.has(name)) throw GE.param(`(#100) metric[${i}] must be one of the following values: ${USER_METRICS.join(', ')}`);
    if (!USER_METRICS.includes(name)) throw GE.param(`(#100) metric[${i}] must be one of the following values: ${USER_METRICS.join(', ')}`);
  });
  const now = app.store.now();
  const period = q['period'] ?? '';
  const metricType = q['metric_type'] ?? '';
  const out: Array<Record<string, unknown>> = [];
  const followers = followersAt(p, now);
  const id = p.igUserId;

  const demo = metrics.filter((m) => DEMOGRAPHIC_METRICS.has(m));
  if (demo.length > 0) {
    if (period !== 'lifetime') throw GE.param('(#100) Incompatible period: demographic metrics only support period=lifetime');
    const timeframe = q['timeframe'] ?? '';
    if (['last_14_days', 'last_30_days', 'last_90_days'].includes(timeframe)) {
      throw GE.param(`(#100) The timeframe ${timeframe} is no longer supported. Please use this_week, this_month or prev_month.`);
    }
    if (!['this_week', 'this_month', 'prev_month'].includes(timeframe)) throw GE.param('(#100) Param timeframe must be one of {this_week, this_month, prev_month}');
    const breakdowns = (q['breakdown'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (breakdowns.length === 0 || breakdowns.some((b) => !['age', 'gender', 'country', 'city'].includes(b))) {
      throw GE.param('(#100) Param breakdown must be one or more of {age, gender, country, city}');
    }
    if (followers < 100) throw new GraphError(400, 10, '(#10) Not enough viewers for the media to show insights. Demographics require at least 100 followers.');
    for (const name of demo) {
      out.push({
        name,
        period: 'lifetime',
        ...titled(name),
        total_value: { breakdowns: [{ dimension_keys: breakdowns, results: demographicsResult(p, name, breakdowns, followers) }] },
        id: `${id}/insights/${name}/lifetime`,
      });
    }
  }

  const rest = metrics.filter((m) => !DEMOGRAPHIC_METRICS.has(m));
  if (rest.length === 0) return out;
  if (period !== 'day' && period !== 'lifetime') throw GE.param('(#100) Param period must be one of {day, lifetime, days_28, week}');
  let until = parseTs(q['until']) ?? now;
  let since = parseTs(q['since']) ?? until - DAY;
  if (until > now) until = now;
  if (since >= until) since = until - DAY;
  if (until - since > 30 * DAY + HOUR) throw GE.param('(#100) The since and until parameters must be no more than 30 days apart.');

  if (metricType === 'total_value') {
    const agg = aggregate(app, p, since, until);
    const breakdown = q['breakdown'];
    for (const name of rest) {
      if (name === 'follower_count' || name === 'online_followers') {
        throw GE.param(`(#100) The following metrics (${name}) cannot be specified with parameter metric_type=total_value`);
      }
      let value = 0;
      if (name === 'follows_and_unfollows') value = Math.max(0, followersAt(p, until) - followersAt(p, since));
      else value = Math.round((agg as unknown as Record<string, number>)[name] ?? 0);
      const tv: Record<string, unknown> = { value };
      if (breakdown === 'media_product_type' && ['views', 'reach', 'total_interactions', 'likes', 'comments', 'saves', 'shares'].includes(name)) {
        tv['breakdowns'] = [
          {
            dimension_keys: ['media_product_type'],
            results: Object.entries(agg.byType).map(([k, v]) => ({
              dimension_values: [k],
              value: Math.round(name === 'views' ? v.views : name === 'reach' ? v.reach * 0.7 : v.interactions * (name === 'total_interactions' ? 1 : 0.8)),
            })),
          },
        ];
      } else if (breakdown === 'follow_type' && ['views', 'reach', 'follows_and_unfollows'].includes(name)) {
        const followerShare = name === 'follows_and_unfollows' ? 0.85 : 0.58;
        tv['breakdowns'] = [
          {
            dimension_keys: ['follow_type'],
            results: [
              { dimension_values: ['FOLLOWER'], value: Math.round(value * followerShare) },
              { dimension_values: ['NON_FOLLOWER'], value: Math.round(value * (1 - followerShare)) },
            ],
          },
        ];
      } else if (breakdown === 'contact_button_type' && name === 'profile_links_taps') {
        tv['breakdowns'] = [
          {
            dimension_keys: ['contact_button_type'],
            results: [
              { dimension_values: ['BOOK_NOW'], value: Math.round(value * 0.1) },
              { dimension_values: ['CALL'], value: Math.round(value * 0.15) },
              { dimension_values: ['DIRECTION'], value: Math.round(value * 0.05) },
              { dimension_values: ['EMAIL'], value: Math.round(value * 0.4) },
              { dimension_values: ['TEXT'], value: Math.round(value * 0.3) },
            ],
          },
        ];
      }
      out.push({ name, period, ...titled(name), total_value: tv, id: `${id}/insights/${name}/${period}` });
    }
    return out;
  }

  const needsTotal = rest.filter((m) => !TIME_SERIES_METRICS.has(m));
  if (needsTotal.length > 0) {
    throw GE.param(`(#100) The following metrics (${needsTotal.join(', ')}) should be specified with parameter metric_type=total_value`);
  }
  if (period !== 'day') throw GE.param('(#100) Time series metrics require period=day');
  for (const name of rest) {
    if (name === 'follower_count' && followers < 100) {
      throw new GraphError(400, 10, '(#10) Not enough users to show follower count. The account needs at least 100 followers.');
    }
    const values: Array<{ value: number; end_time: string }> = [];
    let start = Math.max(since, until - 30 * DAY);
    if (name === 'follower_count') start = Math.max(start, now - 30 * DAY);
    for (let t = start; t < until; t += DAY) {
      const end = Math.min(until, t + DAY);
      let value: number;
      if (name === 'follower_count') value = Math.max(0, followersAt(p, end) - followersAt(p, t));
      else if (name === 'online_followers') value = Math.round(followersAt(p, end) * 0.35);
      else value = Math.round(aggregate(app, p, t, end).reach);
      values.push({ value, end_time: graphTime(dayEnd(end)) });
    }
    out.push({ name, period: 'day', values, ...titled(name), id: `${id}/insights/${name}/day` });
  }
  return out;
}
