import { createHash } from 'node:crypto';
import { seedBenchmarks } from '../../src/modules/intel/lib/tiers.js';
import { CATEGORY_TAGS, GLOBAL_TAGS, SPONSORED_TAGS, TAG_EFFECTS } from './demo.data.js';
import {
  DAY_MS,
  HOUR_MS,
  addDays,
  addHours,
  addMinutes,
  chunk,
  clamp,
  dateOnly,
  insertChunks,
  json,
  makeRng,
  uid,
  type DemoApplication,
  type DemoCreator,
  type DemoCtx,
  type Rng,
} from './demo.lib.js';

type Platform = 'instagram' | 'youtube';
type AccountStatus = 'active' | 'reauth_required' | 'disconnected';

interface AcctInfo {
  id: string;
  creator: DemoCreator;
  platform: Platform;
  followers: number;
  status: AccountStatus;
}

interface TrackedInfo {
  id: string;
  app: DemoApplication;
  platform: Platform;
  status: 'pending' | 'tracking' | 'completed' | 'failed' | 'unmatched';
  postedAt: Date;
  finalViews: number;
  tau: number;
  likeRatio: number;
}

function sha(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function followerSeries(final: number, r: Rng, days: number): number[] {
  const g = r.chance(0.12) ? r.float(-0.0006, 0) : r.float(0.0004, 0.0035);
  const out: number[] = [];
  for (let d = 0; d < days; d++) {
    const base = final / Math.pow(1 + g, d);
    out.push(d === 0 ? final : Math.max(1, Math.round(base * (1 + r.float(-0.0015, 0.0015)))));
  }
  return out;
}

async function seedAccounts(ctx: DemoCtx): Promise<AcctInfo[]> {
  const { db, crypto } = ctx;
  const out: AcctInfo[] = [];
  let tokens = 0;
  let idx = 0;
  for (const c of ctx.creators) {
    if (c.accountStatus === 'pending') continue;
    idx++;
    const r = makeRng(`social:${c.key}`);
    const platforms: Platform[] = c.ytUsername ? ['instagram', 'youtube'] : ['instagram'];
    for (const platform of platforms) {
      let status: AccountStatus = 'active';
      if (platform === 'instagram' && idx % 19 === 7) status = 'reauth_required';
      if (platform === 'instagram' && idx % 23 === 11) status = 'disconnected';
      const ig = platform === 'instagram';
      const username = ig ? c.igUsername : (c.ytUsername as string);
      const followers = ig ? c.followers : Math.max(300, Math.round(c.followers * r.float(0.15, 0.6)));
      const connected = status !== 'disconnected';
      const lastSyncedAt = status === 'active' ? addHours(ctx.anchor, -r.int(1, 20)) : addDays(ctx.anchor, -r.int(8, 25));
      const data = {
        username,
        externalId: ig ? `17841${r.digits(11)}` : `UC${r.hex(22)}`,
        connected,
        status,
        followers,
        following: ig ? r.int(150, 1800) : null,
        mediaCount: ig ? r.int(80, 1500) : r.int(30, 400),
        profileUrl: ig ? `https://www.instagram.com/${username}` : `https://www.youtube.com/@${username}`,
        lastSyncedAt,
        connectedAt: addDays(ctx.anchor, -r.int(30, 300)),
        disconnectedAt: status === 'disconnected' ? addDays(ctx.anchor, -r.int(8, 25)) : null,
        displayName: c.name,
        accountType: ig ? (r.chance(0.5) ? 'BUSINESS' : 'MEDIA_CREATOR') : 'channel',
        profilePictureUrl: c.avatarUrl,
        uploadsPlaylistId: ig ? null : `UU${r.hex(22)}`,
        scopes: ig ? ['instagram_basic', 'instagram_manage_insights', 'pages_show_list'] : ['youtube.readonly', 'yt-analytics.readonly'],
        cohortCategory: c.category,
        cohortTier: c.tier,
        cohortLanguage: c.languages[0] ?? 'en',
        lastSyncError: status === 'reauth_required' ? 'OAuth token expired. Ask the creator to reconnect.' : null,
        reauthNotifiedAt: status === 'reauth_required' ? addDays(ctx.anchor, -2) : null,
      };
      const acct = await db.socialAccount.upsert({
        where: { creatorId_platform: { creatorId: c.id, platform } },
        create: { id: ig ? c.accountIds.instagram : (c.accountIds.youtube ?? uid('demo:social_account', `${c.key}:youtube`)), creatorId: c.id, platform, ...data },
        update: data,
      });
      out.push({ id: acct.id, creator: c, platform, followers, status });

      if (status !== 'disconnected') {
        const existing = await db.oauthToken.findUnique({ where: { socialAccountId: acct.id }, select: { id: true } });
        if (!existing) {
          await db.oauthToken.create({
            data: {
              socialAccountId: acct.id,
              accessTokenEnc: await crypto.encrypt(`demo-access-${r.hex(24)}`),
              refreshTokenEnc: ig ? null : await crypto.encrypt(`demo-refresh-${r.hex(24)}`),
              scopes: data.scopes,
              expiresAt: status === 'reauth_required' ? addDays(ctx.anchor, -3) : addDays(ctx.anchor, 45),
              refreshedAt: addDays(ctx.anchor, -10),
              refreshAfter: addDays(ctx.anchor, status === 'reauth_required' ? -2 : 30),
              refreshFailCount: status === 'reauth_required' ? 3 : 0,
            },
          });
          tokens++;
        }
      }
    }
  }
  ctx.log('social_accounts', out.length);
  ctx.log('oauth_tokens', tokens);
  return out;
}

async function seedSnapshots(ctx: DemoCtx, accounts: AcctInfo[]): Promise<void> {
  const { db } = ctx;
  const days = 30;
  const snapshots: Array<{
    id: string;
    socialAccountId: string;
    creatorId: string;
    followers: number;
    following: number | null;
    mediaCount: number | null;
    avgViews: number;
    avgLikes: number;
    avgComments: number;
    engagementRate: number;
    capturedAt: Date;
    platform: Platform;
    postsAnalyzed: number;
    avgReach: number;
    engagementRateReach: number;
    accountInsights: object;
    demographics: object;
  }> = [];
  const daily: Array<{
    socialAccountId: string;
    date: Date;
    creatorId: string;
    platform: Platform;
    followers: number;
    following: number | null;
    mediaCount: number | null;
    netNew: number;
    capturedAt: Date;
  }> = [];
  for (const a of accounts) {
    const r = makeRng(`snap:${a.id}`);
    const series = followerSeries(a.followers, r, days + 1);
    const ig = a.platform === 'instagram';
    const following = ig ? r.int(150, 1800) : null;
    const media = ig ? r.int(200, 1400) : r.int(40, 380);
    const female = r.int(35, 70);
    const demographics = {
      gender: { female, male: 100 - female },
      ageRanges: { '13-17': r.int(1, 4), '18-24': r.int(30, 45), '25-34': r.int(28, 38), '35-44': r.int(8, 14), '45+': r.int(2, 6) },
      topCities: [a.creator.city, 'Mumbai', 'Delhi', 'Bengaluru'].slice(0, 4),
      homeCountryShare: Math.round(r.float(0.72, 0.95) * 100) / 100,
    };
    for (let d = 0; d < days; d++) {
      const followers = series[d] as number;
      const prev = series[d + 1] ?? followers;
      const avgViews = Math.max(50, Math.round(a.creator.avgViews * (ig ? 1 : 0.7) * r.float(0.93, 1.07)));
      const avgLikes = Math.round(avgViews * (a.creator.engagement / 100) * r.float(0.7, 0.9));
      const avgComments = Math.round(avgLikes * r.float(0.015, 0.05));
      const er = Math.round(clamp(a.creator.engagement + r.float(-0.25, 0.25), 0.3, 15) * 100) / 100;
      const capturedAt = addHours(addDays(ctx.anchor, -d), -1);
      snapshots.push({
        id: uid('demo:profile_snapshot', `${a.id}:${d}`),
        socialAccountId: a.id,
        creatorId: a.creator.id,
        followers,
        following,
        mediaCount: media + Math.max(0, Math.round((days - d) / 4)),
        avgViews,
        avgLikes,
        avgComments,
        engagementRate: er,
        capturedAt,
        platform: a.platform,
        postsAnalyzed: 12,
        avgReach: Math.round(avgViews * r.float(0.8, 0.95)),
        engagementRateReach: Math.round(er * r.float(1.05, 1.3) * 100) / 100,
        accountInsights: { reach28d: Math.round(avgViews * r.float(18, 30)), profileViews28d: Math.round(followers * r.float(0.02, 0.08)), websiteClicks28d: Math.round(followers * r.float(0.001, 0.006)) },
        demographics,
      });
      daily.push({
        socialAccountId: a.id,
        date: dateOnly(addDays(ctx.anchor, -d)),
        creatorId: a.creator.id,
        platform: a.platform,
        followers,
        following,
        mediaCount: media,
        netNew: followers - prev,
        capturedAt,
      });
    }
  }
  const ids = snapshots.map((s) => s.id);
  for (const part of chunk(ids, 2000)) await db.profileSnapshot.deleteMany({ where: { id: { in: part } } });
  await insertChunks(snapshots, 1000, (batch) =>
    db.profileSnapshot.createMany({ data: batch.map((s) => ({ ...s, accountInsights: json(s.accountInsights), demographics: json(s.demographics) })), skipDuplicates: true }),
  );
  const accountIds = accounts.map((a) => a.id);
  const from = dateOnly(addDays(ctx.anchor, -days));
  for (const part of chunk(accountIds, 200)) await db.followerDaily.deleteMany({ where: { socialAccountId: { in: part }, date: { gte: from } } });
  await insertChunks(daily, 1000, (batch) => db.followerDaily.createMany({ data: batch, skipDuplicates: true }));
  ctx.log('profile_snapshots', snapshots.length);
  ctx.log('follower_daily', daily.length);
}

function linkCode(link: string): string {
  const m = /(?:reel\/|v=)([0-9a-zA-Z_-]+)/.exec(link);
  return m?.[1] ?? sha(link).slice(0, 11);
}

async function seedTracked(ctx: DemoCtx, accounts: AcctInfo[]): Promise<TrackedInfo[]> {
  const { db } = ctx;
  const accountOf = new Map(accounts.map((a) => [`${a.creator.key}:${a.platform}`, a]));
  const infos: TrackedInfo[] = [];
  const snapshots: Array<{
    id: string;
    trackedPostId: string;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    reach: number;
    engagementRate: number;
    capturedAt: Date;
    totalInteractions: number;
    watchTimeMinutes: number | null;
    source: string;
    raw: object;
  }> = [];
  const offsets = [1, 2, 3, 5, 7, 10, 14, 21, 28];
  let n = 0;
  for (const app of ctx.applications) {
    if (!app.liveLink || !app.postedAt) continue;
    const r = makeRng(`tracked:${app.key}`);
    const platform: Platform = /youtu/i.test(app.liveLink) ? 'youtube' : 'instagram';
    const acct = accountOf.get(`${app.creator.key}:${platform}`) ?? accountOf.get(`${app.creator.key}:instagram`);
    const postedAt = app.postedAt;
    let status: TrackedInfo['status'];
    if (app.status === 'completed') status = 'completed';
    else if (app.status === 'live') status = 'tracking';
    else status = r.chance(0.3) ? 'unmatched' : 'pending';
    if (status !== 'pending' && status !== 'unmatched' && r.chance(0.05)) status = 'failed';
    const code = linkCode(app.liveLink);
    const manual = r.chance(0.15);
    const id = uid('demo:tracked_post', app.key);
    const matched = status === 'tracking' || status === 'completed';
    const lastPolled = addHours(ctx.anchor, -r.int(1, 8));
    const data = {
      applicationId: app.id,
      creatorId: app.creator.id,
      campaignId: app.campaign.id,
      brandId: app.campaign.brand.id,
      socialAccountId: acct?.id ?? null,
      platform,
      url: app.liveLink,
      shortcode: code,
      externalMediaId: matched ? `${platform === 'instagram' ? '18' : 'yt'}${sha(code).slice(0, 14)}` : null,
      videoId: platform === 'youtube' ? code : null,
      status,
      manual,
      source: manual ? 'manual' : 'oauth',
      mediaType: platform === 'instagram' ? 'REELS' : 'video',
      postedAt,
      trackingStart: postedAt,
      trackUntil: addDays(postedAt, 30),
      matchedAt: matched ? addMinutes(postedAt, 45) : null,
      firstMetricsAt: matched ? addHours(postedAt, 2) : null,
      lastPolledAt: status === 'pending' ? null : lastPolled,
      nextPollAt: status === 'tracking' ? addHours(ctx.anchor, 2) : null,
      pollCount: matched ? r.int(6, 60) : 0,
      failCount: status === 'failed' ? 4 : 0,
      resolveAttempts: status === 'unmatched' ? 5 : status === 'pending' ? r.int(0, 2) : 1,
      failureReason: status === 'failed' ? 'Media not accessible with the connected token.' : status === 'unmatched' ? 'No matching post found on the connected account.' : null,
    };
    await db.trackedPost.upsert({ where: { id }, create: { id, ...data }, update: data });
    n++;

    if (!matched) continue;
    const viral = r.chance(0.06) ? r.float(2.5, 4.5) : 1;
    const finalViews = Math.max(500, Math.round(app.creator.avgViews * r.float(0.6, 2.2) * viral));
    const tau = platform === 'instagram' ? r.float(2.2, 4.2) : r.float(6, 12);
    const likeRatio = clamp((app.creator.engagement / 100) * r.float(0.7, 0.92), 0.01, 0.2);
    infos.push({ id, app, platform, status, postedAt, finalViews, tau, likeRatio });
    for (const t of offsets) {
      const at = addHours(postedAt, t * 24 + r.int(-2, 2));
      if (at.getTime() > ctx.anchor.getTime() - HOUR_MS) break;
      const frac = 1 - Math.exp(-t / tau);
      const views = Math.round(finalViews * frac);
      const likes = Math.round(views * likeRatio);
      const comments = Math.round(likes * r.float(0.02, 0.06));
      const shares = Math.round(likes * r.float(0.05, 0.2));
      const saves = Math.round(likes * r.float(0.08, 0.3));
      const reach = Math.round(views * r.float(0.82, 0.95));
      const interactions = likes + comments + shares + saves;
      snapshots.push({
        id: uid('demo:post_metric_snapshot', `${app.key}:${t}`),
        trackedPostId: id,
        views,
        likes,
        comments,
        shares,
        saves,
        reach,
        engagementRate: views > 0 ? Math.round((interactions / views) * 10_000) / 100 : 0,
        capturedAt: at,
        totalInteractions: interactions,
        watchTimeMinutes: platform === 'youtube' ? Math.round(views * r.float(1.8, 4.5)) : null,
        source: manual ? 'manual' : 'oauth',
        raw: { demo: true, dayOffset: t },
      });
    }
  }
  const trackedIds = infos.map((i) => i.id);
  for (const part of chunk(trackedIds, 500)) await db.postMetricSnapshot.deleteMany({ where: { trackedPostId: { in: part } } });
  await insertChunks(snapshots, 1000, (batch) =>
    db.postMetricSnapshot.createMany({ data: batch.map((s) => ({ ...s, raw: json(s.raw) })), skipDuplicates: true }),
  );
  ctx.log('tracked_posts', n);
  ctx.log('post_metric_snapshots', snapshots.length);
  return infos;
}

async function seedCampaignMetrics(ctx: DemoCtx, tracked: TrackedInfo[]): Promise<void> {
  const { db } = ctx;
  const byCampaign = new Map<string, TrackedInfo[]>();
  for (const t of tracked) {
    const l = byCampaign.get(t.app.campaign.id) ?? [];
    l.push(t);
    byCampaign.set(t.app.campaign.id, l);
  }
  const rows: Array<{
    campaignId: string;
    date: Date;
    views: bigint;
    likes: bigint;
    comments: bigint;
    shares: bigint;
    saves: bigint;
    reach: bigint;
    engagement: bigint;
    posts: number;
    spendPaise: bigint;
    brandId: string;
  }> = [];
  const lastDay = dateOnly(addDays(ctx.anchor, -1)).getTime();
  for (const [campaignId, list] of byCampaign) {
    const camp = (list[0] as TrackedInfo).app.campaign;
    const r = makeRng(`metrics:${campaignId}`);
    const first = Math.min(...list.map((t) => dateOnly(t.postedAt).getTime()));
    const perPost = camp.type === 'paid' && camp.budgetPaise ? camp.budgetPaise / BigInt(Math.max(1, camp.slots)) : 0n;
    for (let day = first; day <= lastDay; day += DAY_MS) {
      let views = 0;
      let likes = 0;
      let comments = 0;
      let shares = 0;
      let saves = 0;
      let reach = 0;
      let posts = 0;
      let spend = 0n;
      for (const t of list) {
        const tStart = (day - t.postedAt.getTime()) / DAY_MS;
        const tEnd = tStart + 1;
        if (tEnd <= 0 || tStart > 30) continue;
        posts++;
        const cum = (x: number): number => (x <= 0 ? 0 : t.finalViews * (1 - Math.exp(-x / t.tau)));
        const dv = cum(tEnd) - cum(tStart);
        const dl = dv * t.likeRatio;
        views += dv;
        likes += dl;
        comments += dl * 0.04;
        shares += dl * 0.12;
        saves += dl * 0.18;
        reach += dv * 0.88;
        if (tStart <= 0 && tEnd > 0) spend += perPost;
      }
      const jitter = r.float(0.95, 1.05);
      const v = Math.round(views * jitter);
      const l = Math.round(likes * jitter);
      const c = Math.round(comments * jitter);
      const s = Math.round(shares * jitter);
      const sv = Math.round(saves * jitter);
      rows.push({
        campaignId,
        date: new Date(day),
        views: BigInt(v),
        likes: BigInt(l),
        comments: BigInt(c),
        shares: BigInt(s),
        saves: BigInt(sv),
        reach: BigInt(Math.round(reach * jitter)),
        engagement: BigInt(l + c + s + sv),
        posts,
        spendPaise: spend,
        brandId: camp.brand.id,
      });
    }
  }
  const campaignIds = [...byCampaign.keys()];
  for (const part of chunk(campaignIds, 100)) await db.campaignMetricsDaily.deleteMany({ where: { campaignId: { in: part } } });
  await insertChunks(rows, 1000, (batch) => db.campaignMetricsDaily.createMany({ data: batch, skipDuplicates: true }));
  ctx.log('campaign_metrics_daily', rows.length);
}

const COMPONENT_SPEC: Array<{ key: string; label: string; weight: number }> = [
  { key: 'reach', label: 'Reach authenticity', weight: 0.13 },
  { key: 'engagement_fit', label: 'Engagement-rate fit', weight: 0.0975 },
  { key: 'composition', label: 'Engagement composition', weight: 0.0975 },
  { key: 'growth', label: 'Follower growth', weight: 0.13 },
  { key: 'audience', label: 'Audience geo/age fit', weight: 0.0975 },
  { key: 'comments', label: 'Comment authenticity', weight: 0.0975 },
  { key: 'reliability', label: 'Campaign reliability', weight: 0.35 },
];

function trustRow(creator: DemoCreator, score: number | null, seq: number, computedAt: Date, r: Rng) {
  const band = score === null ? 'unverified' : score >= 85 ? 'excellent' : score >= 70 ? 'good' : score >= 50 ? 'review' : 'high_risk';
  const components =
    score === null
      ? []
      : COMPONENT_SPEC.map((c) => {
          const s = Math.round(clamp(score + r.normal(0, 7), 20, 100) * 10) / 10;
          return {
            key: c.key,
            label: c.label,
            score: s,
            weight: c.weight,
            peerMedian: Math.round(r.float(55, 78) * 10) / 10,
            value: Math.round(r.float(0.2, 0.95) * 1000) / 1000,
            z: Math.round(((s - 65) / 12) * 100) / 100,
            reason: s >= 75 ? 'Better than the peer median for this tier.' : s >= 55 ? 'In line with peers for this tier.' : 'Below the peer median for this tier.',
          };
        });
  const authComps = components.filter((c) => c.key !== 'reliability');
  const authenticity = authComps.length ? Math.round((authComps.reduce((s, c) => s + c.score, 0) / authComps.length) * 10) / 10 : null;
  const reliability = components.find((c) => c.key === 'reliability')?.score ?? null;
  const caps = score === null ? ['insufficient_data'] : score < 60 && creator.followers < 5_000 ? ['low_sample'] : [];
  return {
    creatorId: creator.id,
    seq,
    score,
    band: band as 'excellent' | 'good' | 'review' | 'high_risk' | 'unverified',
    confidence: score === null ? 0.1 : Math.round(r.float(0.55, 0.95) * 100) / 100,
    components,
    caps,
    version: 'rules-v1',
    rawScore: score,
    authenticity,
    reliability,
    freshness: 1,
    stale: false,
    reasons: score === null ? ['Not enough connected data yet.'] : [score >= 70 ? 'Consistent reach and healthy engagement mix.' : 'Engagement mix and growth need review.'],
    computedAt,
    dataAsOf: addDays(computedAt, -1),
  };
}

async function seedTrust(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  let rows = 0;
  const overrideCreator = ctx.creators.filter((c) => !c.mock && c.accountStatus === 'active' && c.trustScore !== null)[9];
  for (const c of ctx.creators) {
    if (c.accountStatus === 'pending') continue;
    const r = makeRng(`trust:${c.key}`);
    const finalScore = c.trustScore;
    const history: Array<{ seq: number; score: number | null; at: Date }> =
      finalScore === null
        ? [{ seq: 1, score: null, at: addDays(ctx.anchor, -1) }]
        : [
            { seq: 1, score: clamp(finalScore - r.int(3, 9), 20, 99), at: addDays(ctx.anchor, -60) },
            { seq: 2, score: clamp(finalScore + r.int(-4, 4), 20, 99), at: addDays(ctx.anchor, -30) },
            { seq: 3, score: finalScore, at: addDays(ctx.anchor, -1) },
          ];
    for (const h of history) {
      const row = trustRow(c, h.score, h.seq, h.at, r);
      const data = { ...row, components: json(row.components), reasons: json(row.reasons) };
      const existing = await db.trustScore.findUnique({ where: { creatorId_seq: { creatorId: c.id, seq: h.seq } }, select: { id: true } });
      if (existing) {
        await db.trustScore.update({ where: { id: existing.id }, data });
      } else {
        await db.trustScore.create({ data: { id: uid('demo:trust_score', `${c.key}:${h.seq}`), ...data } });
      }
      rows++;
    }
    if (c.id === overrideCreator?.id && finalScore !== null) {
      const actorId = ctx.staff['creator_approval']?.userId ?? ctx.staff['super_admin']?.userId;
      if (actorId) {
        const overrideScore = clamp(finalScore + 8, 0, 100);
        const overrideId = uid('demo:trust_override', c.key);
        await db.trustOverride.upsert({
          where: { id: overrideId },
          create: { id: overrideId, creatorId: c.id, score: overrideScore, previousScore: finalScore, reason: 'Manual review confirmed authentic audience despite low sample.', actorId, active: true, expiresAt: addDays(ctx.anchor, 60) },
          update: { score: overrideScore, previousScore: finalScore, active: true },
        });
        const row = trustRow(c, overrideScore, 4, addDays(ctx.anchor, -1), r);
        const data = { ...row, components: json(row.components), reasons: json(row.reasons), isOverride: true, overrideReason: 'Manual review confirmed authentic audience despite low sample.', overriddenById: actorId, overrideId };
        const existing = await db.trustScore.findUnique({ where: { creatorId_seq: { creatorId: c.id, seq: 4 } }, select: { id: true } });
        if (existing) await db.trustScore.update({ where: { id: existing.id }, data });
        else await db.trustScore.create({ data: { id: uid('demo:trust_score', `${c.key}:4`), ...data } });
        await db.creator.update({ where: { id: c.id }, data: { trustScore: overrideScore, trustBand: row.band } });
        rows++;
      }
    }
  }
  ctx.log('trust_scores', rows);
}

async function seedBenchmarksDemo(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const r = makeRng('benchmarks');
  const rows = seedBenchmarks();
  for (const b of rows) {
    const data = { median: b.median, p10: b.p10, p90: b.p90, p99: b.p99, mad: b.mad, sampleSize: r.int(120, 900), source: 'seed', computedAt: addDays(ctx.anchor, -1) };
    await db.tierBenchmark.upsert({
      where: { platform_tier_metric: { platform: b.platform, tier: b.tier, metric: b.metric } },
      create: { platform: b.platform, tier: b.tier, metric: b.metric, ...data },
      update: data,
    });
  }
  ctx.log('tier_benchmarks', rows.length);
}

function pickCategoryTags(category: string, r: Rng): string[] {
  const pool = CATEGORY_TAGS[category] ?? CATEGORY_TAGS['lifestyle'] ?? [];
  const chosen: number[] = [];
  const want = r.int(2, 4);
  let guard = 0;
  while (chosen.length < want && guard++ < 40) {
    const idx = r.weighted(pool.map((_, i) => [i, 1 / Math.pow(i + 1, 0.8)] as const));
    if (!chosen.includes(idx)) chosen.push(idx);
  }
  return chosen.map((i) => `${i}:${pool[i] as string}`);
}

const POSTS_BY_TIER: Record<string, number> = { nano: 60, micro: 75, macro: 85, mega: 90, celebrity: 95 };
const CAPTION_LEADS = ['New one is up.', 'Behind the scenes.', 'This took a while to get right.', 'Saving this for later.', 'Weekend mood.', 'Tried this so you do not have to.', 'Honest thoughts below.', 'Day in the loop.'];
const COMMENT_TEXTS = ['Love this so much', 'Where can I buy this?', 'Great video, keep it coming', 'Link please', 'First', 'Amazing work', 'Which shade is this?', 'Needed this today', 'Superb editing', 'Following for more'];

async function seedMedia(ctx: DemoCtx, accounts: AcctInfo[]): Promise<void> {
  const { db } = ctx;
  type PostRow = {
    id: string;
    creatorId: string;
    socialAccountId: string;
    platform: Platform;
    externalId: string;
    ownerUsername: string;
    caption: string;
    mediaType: string;
    permalink: string;
    postedAt: Date;
    views: number;
    likes: number;
    comments: number;
    isSponsored: boolean;
    capturedAt: Date;
    shortcode: string;
    reach: number;
    saves: number;
    shares: number;
    insightsAt: Date;
  };
  const posts: PostRow[] = [];
  const tags: Array<{ mediaPostId: string; tag: string }> = [];
  const commentRows: Array<{ id: string; mediaPostId: string; externalId: string; usernameHash: string; text: string; postedAt: Date; createdAt: Date }> = [];
  for (const a of accounts) {
    if (a.status === 'disconnected' && a.platform === 'youtube') continue;
    const c = a.creator;
    const r = makeRng(`media:${a.id}`);
    const ig = a.platform === 'instagram';
    const count = ig ? (POSTS_BY_TIER[c.tier] ?? 70) : r.int(10, 18);
    for (let n = 0; n < count; n++) {
      const daysAgo = Math.floor(120 * Math.pow(r.next(), 1.3)) + 1;
      const postedAt = addMinutes(addDays(ctx.anchor, -daysAgo), r.int(-60 * 14, -60 * 3));
      const mediaType = ig ? r.weighted<string>([['REELS', 60], ['IMAGE', 25], ['CAROUSEL_ALBUM', 15]]) : r.weighted<string>([['video', 60], ['short', 40]]);
      const typeFactor = mediaType === 'IMAGE' ? 0.45 : mediaType === 'CAROUSEL_ALBUM' ? 0.55 : 1;
      const catTags = pickCategoryTags(c.category, r);
      let effect = 1;
      const used: string[] = [];
      for (const entry of catTags) {
        const [rank, tag] = entry.split(':') as [string, string];
        effect *= TAG_EFFECTS[Number(rank)] ?? 1;
        used.push(tag);
      }
      for (const [tag, mult, pct] of GLOBAL_TAGS) {
        if (r.chance(pct / 100)) {
          effect *= mult;
          used.push(tag);
        }
      }
      const sponsored = r.chance(0.08);
      if (sponsored) used.push(r.pick(SPONSORED_TAGS));
      effect = clamp(effect, 0.6, 2.4);
      const base = c.avgViews * (ig ? 1 : 0.7) * typeFactor;
      const views = Math.max(100, Math.round(base * Math.exp(r.normal(0, 0.35)) * effect));
      const likes = Math.round(views * (c.engagement / 100) * r.float(0.6, 0.9));
      const comments = Math.max(0, Math.round(likes * r.float(0.015, 0.05)));
      const code = r.hex(11);
      const id = uid('demo:media_post', `${c.key}:${a.platform}:${n}`);
      posts.push({
        id,
        creatorId: c.id,
        socialAccountId: a.id,
        platform: a.platform,
        externalId: `${ig ? 'ig' : 'yt'}_${c.key}_${n}`,
        ownerUsername: ig ? c.igUsername : (c.ytUsername ?? c.igUsername),
        caption: `${r.pick(CAPTION_LEADS)} ${used.map((t) => `#${t}`).join(' ')}`,
        mediaType,
        permalink: ig ? `https://www.instagram.com/p/${code}/` : `https://www.youtube.com/watch?v=${code}`,
        postedAt,
        views,
        likes,
        comments,
        isSponsored: sponsored,
        capturedAt: addHours(ctx.anchor, -2),
        shortcode: code,
        reach: Math.round(views * r.float(0.8, 0.95)),
        saves: Math.round(likes * r.float(0.08, 0.3)),
        shares: Math.round(likes * r.float(0.05, 0.2)),
        insightsAt: addHours(ctx.anchor, -2),
      });
      for (const tag of new Set(used)) tags.push({ mediaPostId: id, tag });
      if (ig && n % 40 === 7) {
        for (let k = 0; k < 3; k++) {
          commentRows.push({
            id: uid('demo:media_comment', `${id}:${k}`),
            mediaPostId: id,
            externalId: `c_${r.hex(12)}`,
            usernameHash: sha(`${c.key}:${n}:${k}:${r.hex(6)}`),
            text: r.pick(COMMENT_TEXTS),
            postedAt: addMinutes(postedAt, r.int(10, 2000)),
            createdAt: addHours(ctx.anchor, -2),
          });
        }
      }
    }
  }
  const ids = posts.map((p) => p.id);
  for (const part of chunk(ids, 2000)) await db.mediaPost.deleteMany({ where: { id: { in: part } } });
  await insertChunks(posts, 1000, (batch) => db.mediaPost.createMany({ data: batch, skipDuplicates: true }));
  await insertChunks(tags, 2000, (batch) => db.mediaHashtag.createMany({ data: batch, skipDuplicates: true }));
  await insertChunks(commentRows, 500, (batch) => db.mediaCommentSample.createMany({ data: batch, skipDuplicates: true }));
  ctx.log('media_posts', posts.length);
  ctx.log('media_hashtags', tags.length);
  ctx.log('media_comment_samples', commentRows.length);
}

async function seedHashtagInfra(ctx: DemoCtx, accounts: AcctInfo[]): Promise<void> {
  const { db, crypto } = ctx;
  const houseId = uid('demo:house_account', 'house_1');
  const existing = await db.houseAccount.findUnique({ where: { id: houseId }, select: { id: true } });
  if (!existing) {
    await db.houseAccount.create({
      data: {
        id: houseId,
        label: 'Velvet Pitch house account',
        igUserId: '17841000000000001',
        username: 'velvet.collab.demo',
        accessTokenEnc: await crypto.encrypt('demo-house-token'),
        tokenExpiresAt: addDays(ctx.anchor, 40),
        active: true,
      },
    });
  }
  const r = makeRng('hashtag-queries');
  const analysts = ctx.brands.map((b) => b.members.find((m) => m.role === 'analyst') ?? b.owner);
  const tags = ['skincareindia', 'ootd', 'techreview', 'foodiesofindia', 'fitnessindia', 'evindia'];
  for (const [i, tag] of tags.entries()) {
    const id = uid('demo:hashtag_query', `${i}`);
    const data = {
      igAccountId: '17841000000000001',
      tag,
      hashtagId: `179${r.digits(12)}`,
      queriedAt: addDays(ctx.anchor, -r.int(1, 20)),
      lastQueriedAt: addDays(ctx.anchor, -r.int(0, 3)),
      queryCount: r.int(1, 9),
      houseAccountId: houseId,
      requestedById: (analysts[i % analysts.length] as { userId: string }).userId,
      summary: json({ topPosts: r.int(10, 25), avgViews: r.int(20_000, 90_000) }),
    };
    await db.hashtagQuery.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  const usageRows = Array.from({ length: 24 }, (_, i) => ({
    id: uid('demo:api_usage', `${i}`),
    provider: i % 3 === 0 ? 'youtube' : 'instagram',
    endpoint: i % 3 === 0 ? 'videos.list' : i % 3 === 1 ? 'media_insights' : 'ig_hashtag_search',
    accountRef: (accounts[i % Math.max(1, accounts.length)] as AcctInfo | undefined)?.id ?? null,
    units: i % 3 === 0 ? 3 : 1,
    statusCode: i % 11 === 10 ? 429 : 200,
    at: addHours(ctx.anchor, -(i * 5 + 1)),
  }));
  await db.apiUsage.createMany({ data: usageRows, skipDuplicates: true });
  await db.apiQuotaState.upsert({
    where: { provider_scope: { provider: 'instagram', scope: 'hashtag_search' } },
    create: { provider: 'instagram', scope: 'hashtag_search', maxUsagePct: 42, reason: null, lastHeader: json({ call_count: 42, total_time: 8, total_cputime: 6 }) },
    update: { maxUsagePct: 42 },
  });
  ctx.log('hashtag_infra', tags.length + usageRows.length + 2);
}

export async function seedIntel(ctx: DemoCtx): Promise<void> {
  const accounts = await seedAccounts(ctx);
  await seedSnapshots(ctx, accounts);
  const tracked = await seedTracked(ctx, accounts);
  await seedCampaignMetrics(ctx, tracked);
  await seedTrust(ctx);
  await seedBenchmarksDemo(ctx);
  await seedMedia(ctx, accounts);
  await seedHashtagInfra(ctx, accounts);
}
