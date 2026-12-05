import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from '../config.ts';
import { appScopedId, channelId, fbUserId, googleSub, igUserId, pageId } from '../lib/ids.ts';
import { type Rng, rngFor } from '../lib/prng.ts';
import { DAY, HOUR } from '../lib/time.ts';
import type { AccountType, Media, Persona, SigningKey, State, Video } from '../types.ts';
import { buildDemographics, buildMedia, buildVideo, type MediaKindInput } from './factory.ts';
import { BRANDS, CATEGORIES, CITIES, COMPETITOR_HANDLES, FIRST_NAMES, HANDLE_SUFFIX, LAST_NAMES } from './pools.ts';

interface SeedCreator {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  category: string;
  tier: string;
  followers: number;
  engagement: number;
  avgViews: number;
  premium: boolean;
  city: string;
  state: string;
  languages: string[];
  bio: string;
  socials: { instagram: string | null; youtube: string | null };
}

interface SeedPortfolio {
  id: string;
  creatorId: string;
  brand: string;
  title: string;
  link: string;
  type: 'reel' | 'post' | 'video';
  views: number;
  likes: number;
}

interface SeedHashtags {
  yourTop?: Array<{ tag: string }>;
  competitors?: Array<{ tag: string; byCreator: string }>;
  trending?: Array<{ tag: string }>;
}

export interface SeedFiles {
  creators: SeedCreator[];
  portfolio: SeedPortfolio[];
  hashtags: SeedHashtags;
}

export function loadSeedFiles(): SeedFiles {
  const creatorsRaw = JSON.parse(readFileSync(resolve(config.seedDir, 'creators.json'), 'utf8')) as { creators: SeedCreator[]; portfolio?: SeedPortfolio[] };
  let hashtags: SeedHashtags = {};
  try {
    hashtags = JSON.parse(readFileSync(resolve(config.seedDir, 'hashtags.json'), 'utf8')) as SeedHashtags;
  } catch {
    hashtags = {};
  }
  return { creators: creatorsRaw.creators ?? [], portfolio: creatorsRaw.portfolio ?? [], hashtags };
}

function tierFor(followers: number): string {
  if (followers < 10000) return 'nano';
  if (followers < 100000) return 'micro';
  if (followers < 500000) return 'macro';
  return 'mega';
}

function basePersona(rng: Rng, fields: Partial<Persona> & Pick<Persona, 'id' | 'kind' | 'name' | 'igUsername' | 'category'>, anchor: number): Persona {
  const cityPick = rng.pick(CITIES);
  const city = fields.city ?? cityPick.city;
  const state = fields.state ?? cityPick.state;
  const followers = fields.followersBase ?? 10000;
  return {
    igUserId: igUserId(rng),
    appScopedId: appScopedId(rng),
    fbUserId: fbUserId(rng),
    pageId: null,
    accountType: 'MEDIA_CREATOR',
    followersBase: followers,
    followersAnchor: anchor,
    followerDailyPct: rng.float(0.05, 0.4),
    followsCount: rng.int(180, 1600),
    tier: tierFor(followers),
    er: 4,
    avgViews: Math.round(followers * 0.4),
    languages: ['English', 'Hindi'],
    bio: '',
    website: null,
    avatar: `https://i.pravatar.cc/300?u=${encodeURIComponent(fields.igUsername)}`,
    createdAt: anchor - rng.int(400, 2600) * DAY,
    demographics: buildDemographics(rng, fields.category, city, state),
    yt: null,
    googleSub: googleSub(rng),
    email: `${fields.igUsername.replace(/[^a-z0-9.]/gi, '')}@example.com`,
    postEveryHours: null,
    nextPostAt: null,
    ageGated: false,
    ...fields,
    city,
    state,
  } as Persona;
}

function attachChannel(p: Persona, rng: Rng, handle: string, subscribersBase: number): void {
  const cid = channelId(rng);
  p.yt = {
    channelId: cid,
    handle: `@${handle.replace(/^@/, '')}`,
    title: p.name,
    description: p.bio || `${p.name} on YouTube`,
    subscribersBase,
    hiddenSubs: false,
    uploadsPlaylistId: `UU${cid.slice(2)}`,
    createdAt: p.createdAt,
    country: 'IN',
  };
}

function kindMix(rng: Rng, reelShare: number): MediaKindInput {
  const r = rng.next();
  if (r < reelShare) return 'reel';
  if (r < reelShare + (1 - reelShare) * 0.35) return 'carousel';
  return 'post';
}

function aliasFromLink(link: string): string | null {
  const m = /(?:\/p\/|\/reel\/|watch\?v=|youtu\.be\/|\/shorts\/)([A-Za-z0-9_-]+)/.exec(link);
  return m ? (m[1] as string) : null;
}

export function seedAnchor(nowMs: number): number {
  const env = process.env['SOCIAL_SEED_EPOCH'];
  if (env) {
    const t = Date.parse(env);
    if (Number.isFinite(t) && t <= nowMs) return t;
  }
  return Math.floor(nowMs / DAY) * DAY;
}

export function buildState(nowMs: number, keys: SigningKey[], clock: State['clock']): State {
  const files = loadSeedFiles();
  const anchor = seedAnchor(nowMs);
  const personas: Record<string, Persona> = {};
  const media: Record<string, Media> = {};
  const videos: Record<string, Video> = {};
  const usernames = new Set<string>();
  const extraGlobal = [...(files.hashtags.trending ?? []), ...(files.hashtags.yourTop ?? [])].map((t) => t.tag.replace(/^#/, '').toLowerCase());

  const addMedia = (m: Media) => {
    media[m.id] = m;
  };
  const addVideo = (v: Video) => {
    videos[v.id] = v;
  };

  files.creators.forEach((c, idx) => {
    const rng = rngFor('persona', c.id);
    const username = (c.socials.instagram ?? c.handle).replace(/^@/, '').toLowerCase();
    usernames.add(username);
    const accountType: AccountType = idx % 4 === 3 ? 'BUSINESS' : 'MEDIA_CREATOR';
    const p = basePersona(
      rng,
      {
        id: c.id,
        kind: 'creator',
        name: c.name,
        igUsername: username,
        category: c.category,
        accountType,
        followersBase: c.followers,
        tier: c.tier,
        er: c.engagement,
        avgViews: c.avgViews,
        city: c.city,
        state: c.state,
        languages: c.languages,
        bio: c.bio,
        avatar: c.avatar,
        website: `https://linktr.ee/${username}`,
      },
      anchor,
    );
    if (c.socials.youtube) attachChannel(p, rng, c.socials.youtube, Math.round(c.followers * rng.float(0.4, 1.1)));
    personas[p.id] = p;

    const count = rng.int(30, 60);
    for (let i = 0; i < count; i++) {
      const publishedAt = anchor - rng.float(0.3, 180) * DAY;
      const sponsored = rng.chance(0.15);
      addMedia(
        buildMedia(p, i, {
          kind: kindMix(rng, 0.5),
          publishedAt,
          sponsored,
          brand: sponsored ? rng.pick(BRANDS) : null,
          extraGlobalTags: extraGlobal,
        }),
      );
    }
    const stories = rng.int(2, 4);
    for (let i = 0; i < stories; i++) {
      addMedia(buildMedia(p, `story-${i}`, { kind: 'story', publishedAt: nowMs - rng.float(1, 20) * HOUR }));
    }
    if (p.yt) {
      const vcount = rng.int(20, 40);
      for (let i = 0; i < vcount; i++) {
        const sponsored = rng.chance(0.12);
        addVideo(
          buildVideo(p, i, {
            short: rng.chance(0.3),
            publishedAt: anchor - rng.float(0.5, 365) * DAY,
            sponsored,
            brand: sponsored ? rng.pick(BRANDS) : null,
          }),
        );
      }
    }
  });

  for (const item of files.portfolio) {
    const p = personas[item.creatorId];
    if (!p) continue;
    const rng = rngFor('portfolio', item.id);
    const alias = aliasFromLink(item.link);
    const publishedAt = anchor - rng.float(10, 90) * DAY;
    if (item.type === 'video') {
      if (!p.yt) continue;
      addVideo(
        buildVideo(p, `portfolio-${item.id}`, {
          short: false,
          publishedAt,
          title: `${item.title} | ${item.brand} x ${p.name}`,
          sponsored: true,
          brand: item.brand,
          peakViews: Math.round(item.views * 0.82),
          aliases: alias ? [alias] : [],
        }),
      );
    } else {
      addMedia(
        buildMedia(p, `portfolio-${item.id}`, {
          kind: item.type === 'reel' ? 'reel' : 'post',
          publishedAt,
          sponsored: true,
          brand: item.brand,
          caption: `${item.title} with @${item.brand.toLowerCase().replace(/[^a-z0-9]+/g, '')} #ad #collab`,
          hashtags: ['ad', 'collab'],
          peakViews: Math.round(item.views * 0.85),
          aliases: alias ? [alias] : [],
        }),
      );
    }
  }

  const houseRng = rngFor('persona', 'house_01');
  const house = basePersona(
    houseRng,
    {
      id: 'house_01',
      kind: 'house',
      name: 'Velvet Pitch Research',
      igUsername: 'velvetpitch.research',
      category: 'lifestyle',
      accountType: 'BUSINESS',
      followersBase: 5200,
      er: 3.1,
      avgViews: 2400,
      city: 'Mumbai',
      state: 'Maharashtra',
      bio: 'Research account for Velvet Pitch hashtag intelligence.',
      website: 'https://velvetpitch.example',
    },
    anchor,
  );
  house.pageId = pageId(houseRng);
  personas[house.id] = house;
  usernames.add(house.igUsername);
  for (let i = 0; i < 8; i++) addMedia(buildMedia(house, i, { kind: kindMix(houseRng, 0.4), publishedAt: anchor - houseRng.float(1, 120) * DAY }));

  const personalRng = rngFor('persona', 'c_personal');
  const personal = basePersona(
    personalRng,
    {
      id: 'c_personal',
      kind: 'creator',
      name: 'Personal Account (unsupported)',
      igUsername: 'just.a.personal',
      category: 'lifestyle',
      accountType: 'PERSONAL',
      followersBase: 640,
      er: 6,
      avgViews: 300,
      bio: 'Personal account — cannot use Instagram API with Instagram Login.',
    },
    anchor,
  );
  personas[personal.id] = personal;
  usernames.add(personal.igUsername);

  const competitorTags = new Map<string, string[]>();
  for (const c of files.hashtags.competitors ?? []) {
    const u = c.byCreator.replace(/^@/, '').toLowerCase();
    competitorTags.set(u, [...(competitorTags.get(u) ?? []), c.tag.replace(/^#/, '').toLowerCase()]);
  }

  const total = Math.max(0, config.publicAccounts);
  for (let i = 0; i < total; i++) {
    const rng = rngFor('public', i);
    const comp = COMPETITOR_HANDLES[i];
    let category: string;
    let name: string;
    let username: string;
    let followers: number;
    if (comp) {
      category = comp.category;
      name = comp.name;
      username = comp.username;
      followers = comp.followers;
    } else {
      category = rng.pick(CATEGORIES);
      const first = rng.pick(FIRST_NAMES);
      const last = rng.pick(LAST_NAMES);
      name = `${first} ${last}`;
      const suffix = rng.pick(HANDLE_SUFFIX[category] ?? ['daily']);
      username = rng.chance(0.5) ? `${first}${suffix}` : `${first}.${last}${rng.chance(0.4) ? `_${suffix}` : ''}`;
      username = username.toLowerCase().replace(/[^a-z0-9._]/g, '');
      while (usernames.has(username)) username = `${username}${rng.int(1, 99)}`;
      followers = Math.round(Math.min(3_000_000, Math.max(800, rng.lognormal(Math.log(25000), 1.3))));
    }
    usernames.add(username);
    const accountType: AccountType = comp ? 'MEDIA_CREATOR' : rng.weighted({ MEDIA_CREATOR: 45, BUSINESS: 45, PERSONAL: 10 });
    const er = Math.max(0.8, Math.min(12, rng.float(2, 9) * Math.pow(25000 / followers, 0.15)));
    const p = basePersona(
      rng,
      {
        id: `pub_${String(i + 1).padStart(3, '0')}`,
        kind: 'public',
        name,
        igUsername: username,
        category,
        accountType,
        followersBase: followers,
        er: Math.round(er * 10) / 10,
        avgViews: Math.round(followers * rng.float(0.2, 0.6)),
        bio: `${category[0]?.toUpperCase()}${category.slice(1)} creator. Collabs via DM.`,
        postEveryHours: rng.float(18, 96),
        ageGated: !comp && rng.chance(0.02),
      },
      anchor,
    );
    p.nextPostAt = nowMs + rng.float(0, p.postEveryHours ?? 48) * HOUR;
    personas[p.id] = p;
    const forced = competitorTags.get(username) ?? [];
    const count = rng.int(12, 24);
    for (let j = 0; j < count; j++) {
      const m = buildMedia(p, j, {
        kind: kindMix(rng, 0.55),
        publishedAt: anchor - rng.float(0.1, 120) * DAY,
        extraGlobalTags: extraGlobal,
      });
      if (forced.length > 0 && rng.chance(0.7)) {
        m.hashtags = [...new Set([...m.hashtags, ...forced])];
        m.caption = `${m.caption} ${forced.map((t) => `#${t}`).join(' ')}`;
      }
      addMedia(m);
    }
    if (!comp && rng.chance(0.3)) {
      attachChannel(p, rng, username.replace(/[._]/g, ''), Math.round(followers * rng.float(0.2, 0.9)));
      const vcount = rng.int(6, 12);
      for (let j = 0; j < vcount; j++) addVideo(buildVideo(p, j, { short: rng.chance(0.35), publishedAt: anchor - rng.float(1, 300) * DAY }));
    }
  }

  return {
    version: 1,
    seed: config.seed,
    createdAt: nowMs,
    clock,
    personas,
    media,
    videos,
    codes: {},
    tokens: {
      [config.houseToken]: {
        token: config.houseToken,
        kind: 'fb_user',
        clientId: config.fbClients[0]?.id ?? 'plugin-fb-app',
        personaId: house.id,
        scopes: ['instagram_basic', 'instagram_manage_insights', 'pages_show_list', 'pages_read_engagement', 'business_management', 'public_profile'],
        issuedAt: nowMs,
        expiresAt: null,
        revoked: false,
        revokedReason: null,
        parent: null,
        subject: house.fbUserId,
      },
    },
    hashtags: [],
    hashtagNames: {},
    scenarios: [],
    webhooks: [],
    ytQuota: {},
    googleConsents: {},
    signingKeys: keys,
    counter: 0,
  };
}
