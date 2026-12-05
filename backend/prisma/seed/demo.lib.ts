import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  ApplicationStatus,
  BrandRole,
  CampaignStatus,
  CampaignType,
  ContentType,
  CreatorTier,
  KycStatus,
} from '@velvet/shared';
import type { Prisma, PrismaClient } from '../../src/generated/prisma/client.js';
import type { ConfigService } from '../../src/config/config.service.js';
import type { CryptoService } from '../../src/infra/crypto/crypto.service.js';

export const SEED_ROOT_NAMESPACE = '6f1c2b0e-5d0a-4c7e-9b8a-2d3f4e5a6b7c';
export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;
export const MINUTE_MS = 60_000;
export const DEFAULT_DEMO_PASSWORD = 'Velvet@12345';

export type Db = PrismaClient;
export type Json = Prisma.InputJsonValue;

export function json(value: unknown): Json {
  return value as Json;
}

function uuidBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ''), 'hex');
}

export function uuidV5(namespace: string, name: string): string {
  const hash = createHash('sha1').update(uuidBytes(namespace)).update(name, 'utf8').digest();
  const b = Buffer.from(hash.subarray(0, 16));
  b[6] = (b[6] ?? 0) & 0x0f | 0x50;
  b[8] = (b[8] ?? 0) & 0x3f | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const nsCache = new Map<string, string>();

export function uid(ns: string, key: string): string {
  let nsId = nsCache.get(ns);
  if (!nsId) {
    nsId = uuidV5(SEED_ROOT_NAMESPACE, ns);
    nsCache.set(ns, nsId);
  }
  return uuidV5(nsId, key);
}

export interface Rng {
  next(): number;
  int(min: number, max: number): number;
  float(min: number, max: number): number;
  chance(p: number): boolean;
  pick<T>(items: readonly T[]): T;
  weighted<T>(items: ReadonlyArray<readonly [T, number]>): T;
  shuffle<T>(items: readonly T[]): T[];
  sample<T>(items: readonly T[], n: number): T[];
  normal(mean: number, sd: number): number;
  digits(length: number): string;
  hex(length: number): string;
}

export function makeRng(seed: string): Rng {
  const digest = createHash('sha256').update(`velvet-demo:${seed}`).digest();
  let a = digest.readUInt32LE(0) ^ digest.readUInt32LE(8);
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const int = (min: number, max: number): number => Math.floor(next() * (max - min + 1)) + min;
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
  const shuffle = <T>(items: readonly T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = out[i] as T;
      out[i] = out[j] as T;
      out[j] = tmp;
    }
    return out;
  };
  return {
    next,
    int,
    float: (min, max) => next() * (max - min) + min,
    chance: (p) => next() < p,
    pick,
    weighted: <T>(items: ReadonlyArray<readonly [T, number]>): T => {
      const total = items.reduce((s, [, w]) => s + Math.max(0, w), 0);
      let r = next() * total;
      for (const [item, w] of items) {
        r -= Math.max(0, w);
        if (r <= 0) return item;
      }
      return (items[items.length - 1] as readonly [T, number])[0];
    },
    shuffle,
    sample: <T>(items: readonly T[], n: number): T[] => shuffle(items).slice(0, Math.max(0, n)),
    normal: (mean, sd) => {
      const u = Math.max(next(), 1e-9);
      const v = next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    digits: (length) => {
      let s = '';
      for (let i = 0; i < length; i++) s += String(Math.floor(next() * 10));
      return s;
    },
    hex: (length) => {
      let s = '';
      for (let i = 0; i < length; i++) s += Math.floor(next() * 16).toString(16);
      return s;
    },
  };
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * HOUR_MS);
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTE_MS);
}

export function dateOnly(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function istMonthStart(anchor: Date, offsetMonths = 0): Date {
  const ist = new Date(anchor.getTime() + 5.5 * HOUR_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + offsetMonths, 1));
}

export function resolveAnchor(): Date {
  const raw = process.env.SEED_DEMO_ANCHOR?.trim();
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return new Date(`${raw}T00:00:00.000Z`);
  return dateOnly(new Date());
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function demoEnabled(config: ConfigService): boolean {
  if (config.isProd) return false;
  const raw = process.env.SEED_DEMO?.trim().toLowerCase();
  if (raw === 'true' || raw === '1' || raw === 'yes') return true;
  if (raw === 'false' || raw === '0' || raw === 'no') return false;
  return config.isDev;
}

export function demoPassword(config: ConfigService): string {
  const supplied = process.env.SEED_DEMO_PASSWORD?.trim();
  if (supplied) return supplied;
  if (config.isDev) return DEFAULT_DEMO_PASSWORD;
  throw new Error('SEED_DEMO_PASSWORD is required when seeding demo data outside dev/test');
}

export function readMockJson<T>(dir: string, file: string): T | undefined {
  const p = path.join(dir, file);
  if (!existsSync(p)) return undefined;
  return JSON.parse(readFileSync(p, 'utf8')) as T;
}

export interface MockCreator {
  id: string;
  name: string;
  handle: string;
  avatar: string | null;
  cover: string | null;
  category: string;
  tier: CreatorTier;
  followers: number;
  engagement: number;
  avgViews: number;
  trustScore: number;
  premium: boolean;
  city: string;
  state: string;
  cityTier: number;
  languages: string[];
  yearsExperience: number;
  rate: number;
  socials: { instagram: string | null; youtube: string | null };
  bio: string | null;
  collabs: number;
}

export interface MockBrand {
  id: string;
  name: string;
  logo: string | null;
  cover: string | null;
  category: string;
  gst: string;
  city: string;
  verified: boolean;
  rating: number | null;
}

export interface MockTeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface MockBundle {
  creators: MockCreator[];
  brands: MockBrand[];
  team: MockTeamMember[];
  sessionBrandId: string;
  sessionCreatorId: string;
}

export function loadMocks(dir: string): MockBundle {
  const creators = readMockJson<{ creators: MockCreator[] }>(dir, 'creators.json')?.creators ?? [];
  const brands = readMockJson<{ brands: MockBrand[] }>(dir, 'brands.json')?.brands ?? [];
  const team = readMockJson<{ team: MockTeamMember[] }>(dir, 'team.json')?.team ?? [];
  const session = readMockJson<{ creatorId: string; brandId: string }>(dir, 'session.json') ?? { creatorId: 'c_04', brandId: 'b_01' };
  return { creators, brands, team, sessionBrandId: session.brandId, sessionCreatorId: session.creatorId };
}

export interface DemoCreator {
  key: string;
  id: string;
  userId: string;
  mock: boolean;
  name: string;
  handle: string;
  handleBare: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  category: string;
  tier: CreatorTier;
  followers: number;
  engagement: number;
  avgViews: number;
  trustScore: number | null;
  premium: boolean;
  city: string;
  state: string;
  cityTier: number;
  languages: string[];
  yearsExperience: number;
  ratePaise: bigint;
  igUsername: string;
  ytUsername: string | null;
  bio: string;
  collabs: number;
  email: string;
  phone: string;
  kycStatus: KycStatus;
  accountStatus: 'active' | 'pending' | 'suspended';
  createdAt: Date;
  accountIds: { instagram: string; youtube: string | null };
}

export interface DemoMember {
  userId: string;
  name: string;
  email: string;
  role: BrandRole;
}

export interface DemoBrand {
  key: string;
  id: string;
  name: string;
  legalName: string;
  category: string;
  city: string;
  state: string;
  stateCode: string;
  gstin: string;
  verified: boolean;
  owner: DemoMember;
  members: DemoMember[];
}

export interface DemoStaff {
  role: string;
  userId: string;
  email: string;
  name: string;
}

export interface DemoCriteria {
  category: string | null;
  tiers: CreatorTier[];
  languages: string[];
  locations: string[];
  anyLocation: boolean;
  minEngagement: number | null;
  minFollowers: number | null;
}

export interface DemoCampaign {
  key: string;
  id: string;
  brand: DemoBrand;
  title: string;
  type: CampaignType;
  contentType: ContentType;
  status: CampaignStatus;
  budgetPaise: bigint | null;
  productValuePaise: bigint | null;
  slots: number;
  creditCost: number;
  deadline: Date;
  createdAt: Date;
  publishedAt: Date | null;
  pausedAt: Date | null;
  closedAt: Date | null;
  managed: boolean;
  criteria: DemoCriteria;
  deliverables: Array<{ label: string; contentType: ContentType | null; quantity: number | null }>;
  guidelines: string;
  delegation: { delegateToVelvet: boolean; autoApprove: boolean; minEngagement: number | null; minFollowers: number | null; minTrustScore: number | null } | null;
}

export interface DemoEvent {
  event: string;
  status: ApplicationStatus | null;
  at: Date;
  actorType: 'creator' | 'brand_member' | 'system' | 'admin';
  actorId: string | null;
  note: string | null;
}

export interface DemoApplication {
  key: string;
  id: string;
  campaign: DemoCampaign;
  creator: DemoCreator;
  status: ApplicationStatus;
  appliedAt: Date;
  decidedAt: Date | null;
  decidedById: string | null;
  completedAt: Date | null;
  withdrawnAt: Date | null;
  autoApproved: boolean;
  note: string | null;
  reason: string | null;
  liveLink: string | null;
  postedAt: Date | null;
  creditCost: number;
  events: DemoEvent[];
}

export interface DemoCtx {
  db: Db;
  crypto: CryptoService;
  config: ConfigService;
  passwordHash: string;
  anchor: Date;
  mockDir: string;
  mocks: MockBundle;
  creators: DemoCreator[];
  brands: DemoBrand[];
  staff: Record<string, DemoStaff>;
  campaigns: DemoCampaign[];
  applications: DemoApplication[];
  superAdminUserId: string | null;
  log: (section: string, rows: number) => void;
}

export async function insertChunks<T>(rows: readonly T[], size: number, write: (batch: T[]) => Promise<unknown>): Promise<void> {
  for (const batch of chunk(rows, size)) {
    await write(batch);
  }
}
