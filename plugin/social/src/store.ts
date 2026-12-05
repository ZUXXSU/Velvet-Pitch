import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from './config.ts';
import { generateSigningKey } from './lib/jwt.ts';
import { rngFor } from './lib/prng.ts';
import { Clock, type ClockState, HOUR } from './lib/time.ts';
import { buildState } from './seed/build.ts';
import { buildMedia, buildVideo, type NewMediaOpts, type NewVideoOpts } from './seed/factory.ts';
import type { Media, Persona, RequestLogEntry, State, Token, Video } from './types.ts';

function initialClock(): ClockState {
  const start = config.clockStart ? Date.parse(config.clockStart) : NaN;
  return {
    anchorVirtual: Number.isFinite(start) ? start : Date.now(),
    anchorReal: Date.now(),
    scale: config.clockMode === 'real' ? 1 : Math.max(0, config.timeScale),
  };
}

export type StoreListener = (event: { type: string; data: unknown }) => void;

export class Store {
  state: State;
  clock: Clock;
  requestLog: RequestLogEntry[] = [];
  private reqSeq = 0;
  private dirty = false;
  private listeners: StoreListener[] = [];
  private personaByAny = new Map<string, Persona>();
  private personaByUser = new Map<string, Persona>();
  private personaByChannel = new Map<string, Persona>();
  private personaBySub = new Map<string, Persona>();
  private personaByPage = new Map<string, Persona>();
  private mediaByOwner = new Map<string, Media[]>();
  private mediaByCode = new Map<string, Media>();
  private mediaByTagIdx = new Map<string, Set<string>>();
  private videosByChannel = new Map<string, Video[]>();
  private videoAlias = new Map<string, Video>();

  constructor() {
    const clockState = initialClock();
    this.clock = new Clock(clockState);
    const loaded = this.loadSnapshot();
    if (loaded) {
      this.state = loaded;
      this.clock.load(loaded.clock);
    } else {
      this.state = buildState(this.clock.now(), [generateSigningKey(Date.now())], clockState);
      this.dirty = true;
    }
    this.rebuildIndexes();
  }

  now(): number {
    return this.clock.now();
  }

  on(listener: StoreListener): void {
    this.listeners.push(listener);
  }

  emit(type: string, data: unknown): void {
    for (const l of this.listeners) {
      try {
        l({ type, data });
      } catch {
        continue;
      }
    }
  }

  touch(): void {
    this.dirty = true;
  }

  reset(): void {
    const keys = this.state.signingKeys;
    const clockState = initialClock();
    this.clock.load(clockState);
    this.state = buildState(this.clock.now(), keys, clockState);
    this.requestLog = [];
    this.rebuildIndexes();
    this.dirty = true;
    this.save();
    this.emit('reset', { at: this.now() });
  }

  private loadSnapshot(): State | null {
    if (config.stateMode !== 'snapshot' || !existsSync(config.stateFile)) return null;
    try {
      const parsed = JSON.parse(readFileSync(config.stateFile, 'utf8')) as State;
      if (parsed.version !== 1 || parsed.seed !== config.seed || !parsed.personas) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  save(force = false): void {
    if (config.stateMode !== 'snapshot') return;
    if (!this.dirty && !force) return;
    this.state.clock = this.clock.toJSON();
    try {
      mkdirSync(dirname(config.stateFile), { recursive: true });
      const tmp = `${config.stateFile}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.state));
      renameSync(tmp, config.stateFile);
      this.dirty = false;
    } catch (e) {
      process.stderr.write(`social: snapshot save failed: ${(e as Error).message}\n`);
    }
  }

  rebuildIndexes(): void {
    this.personaByAny.clear();
    this.personaByUser.clear();
    this.personaByChannel.clear();
    this.personaBySub.clear();
    this.personaByPage.clear();
    this.mediaByOwner.clear();
    this.mediaByCode.clear();
    this.mediaByTagIdx.clear();
    this.videosByChannel.clear();
    this.videoAlias.clear();
    for (const p of Object.values(this.state.personas)) this.indexPersona(p);
    for (const m of Object.values(this.state.media)) this.indexMedia(m);
    for (const list of this.mediaByOwner.values()) list.sort((a, b) => b.publishedAt - a.publishedAt);
    for (const v of Object.values(this.state.videos)) this.indexVideo(v);
    for (const list of this.videosByChannel.values()) list.sort((a, b) => b.publishedAt - a.publishedAt);
  }

  indexPersona(p: Persona): void {
    this.personaByAny.set(p.id, p);
    this.personaByAny.set(p.igUserId, p);
    this.personaByAny.set(p.appScopedId, p);
    this.personaByAny.set(p.fbUserId, p);
    this.personaByUser.set(p.igUsername.toLowerCase(), p);
    this.personaBySub.set(p.googleSub, p);
    if (p.pageId) this.personaByPage.set(p.pageId, p);
    if (p.yt) {
      this.personaByChannel.set(p.yt.channelId, p);
      this.personaByChannel.set(p.yt.handle.toLowerCase(), p);
      this.personaByChannel.set(p.yt.uploadsPlaylistId, p);
    }
  }

  private indexMedia(m: Media): void {
    const list = this.mediaByOwner.get(m.ownerId) ?? [];
    list.push(m);
    this.mediaByOwner.set(m.ownerId, list);
    this.mediaByCode.set(m.shortcode, m);
    for (const a of m.aliases) this.mediaByCode.set(a, m);
    for (const t of m.hashtags) {
      const set = this.mediaByTagIdx.get(t) ?? new Set<string>();
      set.add(m.id);
      this.mediaByTagIdx.set(t, set);
    }
  }

  private indexVideo(v: Video): void {
    const list = this.videosByChannel.get(v.channelPersonaId) ?? [];
    list.push(v);
    this.videosByChannel.set(v.channelPersonaId, list);
    for (const a of v.aliases) this.videoAlias.set(a, v);
  }

  persona(id: string | null | undefined): Persona | undefined {
    if (!id) return undefined;
    return this.personaByAny.get(id);
  }

  personaByUsername(username: string): Persona | undefined {
    return this.personaByUser.get(username.replace(/^@/, '').toLowerCase());
  }

  personaByChannelRef(ref: string): Persona | undefined {
    return this.personaByChannel.get(ref) ?? this.personaByChannel.get(ref.toLowerCase());
  }

  personaByGoogleSub(sub: string): Persona | undefined {
    return this.personaBySub.get(sub);
  }

  personaByPageId(id: string): Persona | undefined {
    return this.personaByPage.get(id);
  }

  personas(kind?: string): Persona[] {
    const all = Object.values(this.state.personas);
    return kind ? all.filter((p) => p.kind === kind) : all;
  }

  mediaOf(personaId: string): Media[] {
    return this.mediaByOwner.get(personaId) ?? [];
  }

  media(id: string): Media | undefined {
    return this.state.media[id];
  }

  mediaByShortcode(code: string): Media | undefined {
    return this.mediaByCode.get(code);
  }

  mediaByTag(tag: string): Media[] {
    const ids = this.mediaByTagIdx.get(tag);
    if (!ids) return [];
    const out: Media[] = [];
    for (const id of ids) {
      const m = this.state.media[id];
      if (m) out.push(m);
    }
    return out;
  }

  videosOf(personaId: string): Video[] {
    return this.videosByChannel.get(personaId) ?? [];
  }

  video(idOrAlias: string): Video | undefined {
    return this.state.videos[idOrAlias] ?? this.videoAlias.get(idOrAlias);
  }

  allVideos(): Video[] {
    return Object.values(this.state.videos);
  }

  addMedia(p: Persona, opts: NewMediaOpts): Media {
    this.state.counter += 1;
    const m = buildMedia(p, `n${this.state.counter}`, opts);
    while (this.state.media[m.id]) m.id = `${m.id.slice(0, -1)}${(Number(m.id.slice(-1)) + 1) % 10}`;
    this.state.media[m.id] = m;
    this.indexMedia(m);
    this.mediaByOwner.get(p.id)?.sort((a, b) => b.publishedAt - a.publishedAt);
    this.touch();
    this.emit('media.created', { id: m.id, personaId: p.id, shortcode: m.shortcode });
    return m;
  }

  addVideo(p: Persona, opts: NewVideoOpts): Video {
    this.state.counter += 1;
    const v = buildVideo(p, `n${this.state.counter}`, opts);
    this.state.videos[v.id] = v;
    this.indexVideo(v);
    this.videosByChannel.get(p.id)?.sort((a, b) => b.publishedAt - a.publishedAt);
    this.touch();
    this.emit('video.created', { id: v.id, personaId: p.id });
    return v;
  }

  reindexMediaTags(m: Media, oldTags: string[]): void {
    for (const t of oldTags) this.mediaByTagIdx.get(t)?.delete(m.id);
    for (const t of m.hashtags) {
      const set = this.mediaByTagIdx.get(t) ?? new Set<string>();
      set.add(m.id);
      this.mediaByTagIdx.set(t, set);
    }
  }

  nextId(prefix: string): string {
    this.state.counter += 1;
    return `${prefix}_${this.state.counter.toString(36)}`;
  }

  token(raw: string | null | undefined): Token | undefined {
    if (!raw) return undefined;
    return this.state.tokens[raw];
  }

  addToken(t: Token): Token {
    this.state.tokens[t.token] = t;
    this.touch();
    return t;
  }

  pruneTokens(): void {
    const now = this.now();
    const horizon = now - 14 * 24 * HOUR;
    for (const [k, t] of Object.entries(this.state.tokens)) {
      if (k === config.houseToken) continue;
      if (t.expiresAt !== null && t.expiresAt < horizon) delete this.state.tokens[k];
    }
    for (const [k, c] of Object.entries(this.state.codes)) if (c.expiresAt < now - HOUR) delete this.state.codes[k];
  }

  materializePublicPosts(): number {
    const now = this.now();
    let created = 0;
    for (const p of Object.values(this.state.personas)) {
      if (p.kind !== 'public' || p.postEveryHours === null || p.nextPostAt === null || p.nextPostAt > now) continue;
      const every = p.postEveryHours * HOUR;
      const backlog = Math.floor((now - p.nextPostAt) / every) + 1;
      let at = backlog > 10 ? now - 9 * every : p.nextPostAt;
      let i = 0;
      while (at <= now && i < 10) {
        const rng = rngFor('autopost', p.id, Math.floor(at / HOUR));
        this.addMedia(p, { kind: rng.chance(0.55) ? 'reel' : rng.chance(0.3) ? 'carousel' : 'post', publishedAt: at });
        at += every * rng.float(0.5, 1.5);
        i++;
        created++;
      }
      p.nextPostAt = Math.max(at, now + HOUR);
    }
    if (created > 0) this.touch();
    return created;
  }

  logRequest(entry: Omit<RequestLogEntry, 'id'>): RequestLogEntry {
    this.reqSeq += 1;
    const full = { id: this.reqSeq, ...entry };
    this.requestLog.push(full);
    if (this.requestLog.length > config.requestLogSize) this.requestLog.splice(0, this.requestLog.length - config.requestLogSize);
    this.emit('request', full);
    return full;
  }
}
