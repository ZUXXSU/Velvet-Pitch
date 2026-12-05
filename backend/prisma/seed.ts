import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  ADMIN_ROLES,
  ADMIN_ROLE_LABELS,
  ADMIN_ROLE_PERMISSIONS,
  BRAND_ROLES,
  BRAND_ROLE_LABELS,
  BRAND_ROLE_PERMISSIONS,
  BRAND_SCOPE_CONDITIONS,
  PERMISSIONS,
  TIER_RANGES,
  computePayout,
  parsePermission,
  trustBandFor,
  type ApplicationStatus,
  type BrandRole,
  type CampaignStatus,
  type CampaignType,
  type ContentType,
  type CreatorTier,
  type CreditReason,
  type InvoiceStatus,
  type NotificationType,
  type PayoutStatus,
  type PermissionKey,
} from '@velvet/shared';
import { PrismaClient, Prisma } from '../src/generated/prisma/client.js';
import { ConfigService } from '../src/config/config.service.js';
import { CryptoService } from '../src/infra/crypto/crypto.service.js';
import { createKmsService } from '../src/infra/cloud/kms/kms.factory.js';
import { seedPrivacy } from './seed/privacy.seed.js';
import { seedMoney } from './seed/money.seed.js';
import { demoEnabled, seedDemoDataset } from './seed/demo.seed.js';
import { seedNetwork } from './seed/network.seed.js';

interface MockCategories {
  categories: { key: string; label: string; emoji: string }[];
  tiers: { key: CreatorTier; label: string; range: string }[];
  languages: string[];
  cities: { city: string; state: string; tier: number }[];
}
interface MockBrand {
  id: string;
  name: string;
  logo: string | null;
  cover: string | null;
  category: string;
  gst: string;
  city: string;
  verified: boolean;
  campaigns: number;
  rating: number | null;
}
interface MockCreator {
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
  socials: { instagram: string | null; youtube: string | null; tiktok?: string | null };
  bio: string | null;
  collabs: number;
  portfolio: string[];
}
interface MockPortfolioItem {
  id: string;
  creatorId: string;
  brand: string;
  title: string;
  cover: string | null;
  link: string;
  type: ContentType;
  views: number | null;
  likes: number | null;
}
interface MockCampaign {
  id: string;
  brandId: string;
  title: string;
  cover: string | null;
  type: CampaignType;
  budget: number | null;
  productValue: number | null;
  deliverables: string[];
  contentType: ContentType;
  slots: number;
  slotsFilled: number;
  deadline: string;
  criteria: { category?: string; tier: CreatorTier[]; language: string[]; location: string[]; minEngagement?: number };
  guidelines: string;
  status: CampaignStatus;
  creditCost: number;
  applicants: number;
  createdAt: string;
}
interface MockApplication {
  id: string;
  campaignId: string;
  creatorId: string;
  status: ApplicationStatus;
  appliedAt: string;
  note?: string;
  reason?: string;
  creditCost: number;
  liveLink?: string;
  metrics?: { views: number; likes: number; comments: number };
  payoutStatus?: PayoutStatus;
  payoutAmount?: number;
  timeline: { at: string; event: string }[];
}
interface MockCredits {
  balance: number;
  monthlyFree: number;
  usedThisMonth: number;
  resetsOn: string;
  history: { id: string; at: string; delta: number; reason: string }[];
}
interface MockInvoice {
  id: string;
  creatorId: string;
  brand: string;
  campaignId: string | null;
  issuedAt: string;
  amount: number;
  gst: number;
  total: number;
  status: InvoiceStatus;
  pdf: string | null;
}
interface MockNotification {
  id: string;
  at: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
}
interface MockPayouts {
  summary: unknown;
  upcoming: { id: string; campaign: string; amount: number; expectedAt: string; status: PayoutStatus }[];
  history: { id: string; campaign: string; amount: number; paidAt: string; utr: string; status: PayoutStatus }[];
}
interface MockTemplate {
  id: string;
  name: string;
  preview: string | null;
  accent: string;
  layout: string;
  font: string;
}
interface MockTeam {
  team: { id: string; name: string; email: string; role: string; avatar: string | null; lastActive: string }[];
  pendingInvites: { email: string; role: string; sentAt: string }[];
}
interface MockSession {
  creatorId: string;
  brandId: string;
}

const SEED_ROOT_NAMESPACE = '6f1c2b0e-5d0a-4c7e-9b8a-2d3f4e5a6b7c';

function uuidBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ''), 'hex');
}

function uuidV5(namespace: string, name: string): string {
  const hash = createHash('sha1').update(uuidBytes(namespace)).update(name, 'utf8').digest();
  const b = Buffer.from(hash.subarray(0, 16));
  b[6] = (b[6]! & 0x0f) | 0x50;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const nsCache = new Map<string, string>();
function uuidFrom(ns: string, id: string): string {
  let nsId = nsCache.get(ns);
  if (!nsId) {
    nsId = uuidV5(SEED_ROOT_NAMESPACE, ns);
    nsCache.set(ns, nsId);
  }
  return uuidV5(nsId, id);
}

function toDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T00:00:00.000Z`);
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(value)) return new Date(value);
  return new Date(`${value}+05:30`);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function rupeesToPaiseBig(rupees: number | null | undefined): bigint | null {
  if (rupees === null || rupees === undefined) return null;
  return BigInt(Math.round(rupees * 100));
}

function istMonthStart(offsetMonths = 0): Date {
  const nowIst = new Date(Date.now() + 5.5 * 3_600_000);
  return new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth() + offsetMonths, 1));
}

function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

function maskPhone(e164: string): string {
  const digits = e164.replace(/\D/g, '').slice(-10);
  return `+91 ${digits.slice(0, 2)}******${digits.slice(-2)}`;
}

const LANGUAGE_CODES: Record<string, string> = {
  English: 'en',
  Hindi: 'hi',
  Marathi: 'mr',
  Tamil: 'ta',
  Telugu: 'te',
  Kannada: 'kn',
  Bengali: 'bn',
  Malayalam: 'ml',
  Gujarati: 'gu',
  Punjabi: 'pa',
  Odia: 'or',
  Assamese: 'as',
  Urdu: 'ur',
};

function langCode(name: string): string | undefined {
  return LANGUAGE_CODES[name] ?? (Object.values(LANGUAGE_CODES).includes(name) ? name : undefined);
}

const EVENT_STATUS: Record<string, ApplicationStatus | undefined> = {
  applied: 'applied',
  'under review': 'under_review',
  shortlisted: 'shortlisted',
  rejected: 'rejected',
  withdrawn: 'withdrawn',
  'content submitted': 'content_submitted',
  'live tracking on': 'live',
  live: 'live',
  'metrics collected': 'live',
  'payout released': 'completed',
  completed: 'completed',
};

function brandRoleFromLabel(label: string): BrandRole {
  const key = label.trim().toLowerCase().replace(/\s+/g, '_');
  if ((BRAND_ROLES as readonly string[]).includes(key)) return key as BrandRole;
  throw new Error(`Unknown brand role label "${label}"`);
}

function creditReasonFor(label: string): { reason: CreditReason; label: string } {
  const l = label.toLowerCase();
  if (l.startsWith('monthly free')) return { reason: 'monthly_free', label };
  if (l.startsWith('applied')) return { reason: 'application_spend', label };
  if (l.startsWith('top-up') || l.startsWith('top up')) return { reason: 'bonus', label: 'Bonus credits' };
  if (l.startsWith('refund')) return { reason: 'refund', label };
  return { reason: 'admin_adjust', label };
}

function platformFromUrl(url: string): 'instagram' | 'youtube' {
  return /youtu\.?be/i.test(url) ? 'youtube' : 'instagram';
}

function shortcodeFromUrl(url: string): string | null {
  const ig = /instagram\.com\/(?:p|reel|tv)\/([^/?#]+)/i.exec(url);
  if (ig?.[1]) return ig[1];
  const yt = /[?&]v=([^&#]+)/.exec(url) ?? /youtu\.be\/([^/?#]+)/.exec(url);
  return yt?.[1] ?? null;
}

function syntheticUtr(seed: string): string {
  const n = BigInt(`0x${createHash('sha1').update(seed).digest('hex').slice(0, 12)}`) % 10_000_000_000n;
  return `UTRSEED${n.toString().padStart(10, '0')}`;
}

const config = ConfigService.fromEnv();
const crypto = new CryptoService(createKmsService(config), config);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.get('DATABASE_URL') }) });

const MOCK_DIR = process.env.SEED_MOCK_DIR
  ? path.resolve(process.env.SEED_MOCK_DIR)
  : path.resolve(import.meta.dirname, '../../velvet_pitch_app/assets/mock');
const SEED_DEMO = demoEnabled(config);
const MONTHLY_FREE = Number.parseInt(process.env.MONTHLY_FREE_CREDITS ?? '', 10) || config.get('MONTHLY_FREE_CREDITS') || 100;
const ARGON_OPTS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

const mockAvailable = existsSync(MOCK_DIR);

function readMock<T>(file: string): T | undefined {
  const p = path.join(MOCK_DIR, file);
  if (!existsSync(p)) {
    console.warn(`  ! mock file missing: ${file}`);
    return undefined;
  }
  return JSON.parse(readFileSync(p, 'utf8')) as T;
}

const summary: Record<string, number> = {};
function count(section: string, n = 1) {
  summary[section] = (summary[section] ?? 0) + n;
}

const failures: string[] = [];
async function section(name: string, fn: () => Promise<void>) {
  const started = Date.now();
  try {
    await fn();
    console.log(`✓ ${name} (${Date.now() - started} ms)`);
  } catch (err) {
    failures.push(name);
    console.error(`✗ ${name} failed:`, err);
  }
}

const FALLBACK_CATEGORIES: MockCategories['categories'] = [
  { key: 'fashion', label: 'Fashion', emoji: '👗' },
  { key: 'beauty', label: 'Beauty', emoji: '💄' },
  { key: 'tech', label: 'Tech', emoji: '💻' },
  { key: 'food', label: 'Food', emoji: '🍜' },
  { key: 'fitness', label: 'Fitness', emoji: '🏋️' },
  { key: 'travel', label: 'Travel', emoji: '✈️' },
  { key: 'gaming', label: 'Gaming', emoji: '🎮' },
  { key: 'finance', label: 'Finance', emoji: '💸' },
  { key: 'parenting', label: 'Parenting', emoji: '🧸' },
  { key: 'automotive', label: 'Automotive', emoji: '🚗' },
  { key: 'lifestyle', label: 'Lifestyle', emoji: '🌿' },
  { key: 'education', label: 'Education', emoji: '📚' },
];

const TIER_LABELS: Record<CreatorTier, string> = {
  nano: 'Nano',
  micro: 'Micro',
  macro: 'Macro',
  mega: 'Mega',
  celebrity: 'Celebrity',
};

async function seedReference() {
  const lookups = mockAvailable ? readMock<MockCategories>('categories.json') : undefined;

  const categories = lookups?.categories ?? FALLBACK_CATEGORIES;
  for (const [position, c] of categories.entries()) {
    await prisma.category.upsert({
      where: { key: c.key },
      create: { key: c.key, label: c.label, emoji: c.emoji, position },
      update: { label: c.label, emoji: c.emoji, position, active: true },
    });
    count('categories');
  }

  const tierKeys = Object.keys(TIER_RANGES) as CreatorTier[];
  for (const [position, key] of tierKeys.entries()) {
    const range = TIER_RANGES[key];
    const label = lookups?.tiers.find((t) => t.key === key)?.label ?? TIER_LABELS[key];
    await prisma.tier.upsert({
      where: { key },
      create: { key, label, minFollowers: range.min, maxFollowers: range.max, position },
      update: { label, minFollowers: range.min, maxFollowers: range.max, position },
    });
    count('tiers');
  }

  const languageNames = [...new Set([...(lookups?.languages ?? []), ...Object.keys(LANGUAGE_CODES)])];
  for (const [position, name] of languageNames.entries()) {
    const code = langCode(name);
    if (!code) {
      console.warn(`  ! unknown language "${name}" skipped`);
      continue;
    }
    await prisma.language.upsert({
      where: { code },
      create: { code, label: name, position },
      update: { label: name, position, active: true },
    });
    count('languages');
  }

  for (const c of lookups?.cities ?? []) {
    await prisma.city.upsert({
      where: { name_state: { name: c.city, state: c.state } },
      create: { id: uuidFrom('city', `${c.city}|${c.state}`), name: c.city, state: c.state, tier: c.tier },
      update: { tier: c.tier, active: true },
    });
    count('cities');
  }
}

type DesiredGrant = { permissionKey: PermissionKey; conditions: Record<string, unknown> | null };

async function syncRole(
  scope: 'admin' | 'brand',
  key: string,
  name: string,
  description: string,
  grants: DesiredGrant[],
): Promise<string> {
  const role = await prisma.role.upsert({
    where: { scope_key: { scope, key } },
    create: { id: uuidFrom(`role:${scope}`, key), scope, key, name, description, isSystem: true, version: 1 },
    update: { name, description, isSystem: true, deletedAt: null },
    include: { permissions: true },
  });

  const desired = new Map(grants.map((g) => [g.permissionKey, g]));
  const existing = new Map(role.permissions.map((rp) => [rp.permissionKey, rp]));
  let changed = false;

  const extras = [...existing.keys()].filter((k) => !desired.has(k as PermissionKey));
  if (extras.length) {
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permissionKey: { in: extras } } });
    changed = true;
  }

  for (const grant of desired.values()) {
    const cur = existing.get(grant.permissionKey);
    const desiredJson = JSON.stringify(grant.conditions ?? null);
    if (!cur) {
      await prisma.rolePermission.create({
        data: {
          roleId: role.id,
          permissionKey: grant.permissionKey,
          ...(grant.conditions ? { conditions: grant.conditions as Prisma.InputJsonValue } : {}),
        },
      });
      changed = true;
    } else if (JSON.stringify(cur.conditions ?? null) !== desiredJson || cur.inverted || cur.fields.length) {
      await prisma.rolePermission.update({
        where: { roleId_permissionKey: { roleId: role.id, permissionKey: grant.permissionKey } },
        data: {
          conditions: grant.conditions ? (grant.conditions as Prisma.InputJsonValue) : Prisma.DbNull,
          inverted: false,
          fields: [],
        },
      });
      changed = true;
    }
  }

  if (changed && role.permissions.length > 0) {
    await prisma.role.update({ where: { id: role.id }, data: { version: { increment: 1 } } });
    count('roles_version_bumped');
  }
  count(`roles_${scope}`);
  count('role_permissions', grants.length);
  return role.id;
}

async function seedRbac() {
  for (const p of PERMISSIONS) {
    const data = {
      resource: p.resource,
      action: p.action,
      label: p.label,
      description: p.description,
      scopes: [...p.scopes],
      sensitive: p.sensitive,
    };
    await prisma.permission.upsert({ where: { key: p.key }, create: { key: p.key, ...data }, update: data });
    count('permissions');
  }

  for (const roleKey of ADMIN_ROLES) {
    const label = ADMIN_ROLE_LABELS[roleKey];
    await syncRole(
      'admin',
      roleKey,
      label.name,
      label.description,
      ADMIN_ROLE_PERMISSIONS[roleKey].map((permissionKey) => ({ permissionKey, conditions: null })),
    );
  }

  for (const roleKey of BRAND_ROLES) {
    const label = BRAND_ROLE_LABELS[roleKey];
    await syncRole(
      'brand',
      roleKey,
      label.name,
      label.description,
      BRAND_ROLE_PERMISSIONS[roleKey].map((permissionKey) => ({
        permissionKey,
        conditions: BRAND_SCOPE_CONDITIONS[parsePermission(permissionKey).resource] ?? null,
      })),
    );
  }
}

async function seedSuperAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@velvetpitch.com').trim().toLowerCase();
  const name = process.env.SEED_ADMIN_NAME?.trim() || 'Velvet Pitch Super Admin';
  const suppliedPassword = process.env.SEED_ADMIN_PASSWORD?.trim();

  const existing = await prisma.user.findUnique({ where: { email } });
  let generatedPassword: string | undefined;
  let passwordHash: string | undefined;
  if (suppliedPassword) {
    passwordHash = await argon2.hash(suppliedPassword, ARGON_OPTS);
  } else if (!existing) {
    generatedPassword = crypto.randomToken(18);
    passwordHash = await argon2.hash(generatedPassword, ARGON_OPTS);
  }

  const user = await prisma.user.upsert({
    where: { email },
    create: {
      id: uuidFrom('user:admin', email),
      kind: 'admin',
      status: 'active',
      name,
      email,
      emailHash: crypto.blindIndexEmail(email),
      emailVerifiedAt: new Date(),
      passwordHash: passwordHash ?? null,
      passwordChangedAt: new Date(),
      mfaEnabled: false,
    },
    update: {
      kind: 'admin',
      name,
      emailHash: crypto.blindIndexEmail(email),
      ...(passwordHash ? { passwordHash, passwordChangedAt: new Date() } : {}),
    },
  });

  await prisma.staffProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, title: 'Super admin', department: 'Platform', mfaRequired: true },
    update: { disabledAt: null, mfaRequired: true },
  });

  const role = await prisma.role.findUniqueOrThrow({ where: { scope_key: { scope: 'admin', key: 'super_admin' } } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    create: { userId: user.id, roleId: role.id },
    update: {},
  });
  count('admin_users');

  const totpSecret = process.env.SEED_ADMIN_TOTP_SECRET?.trim();
  if (totpSecret) {
    if (process.env.APP_ENV === 'prod') throw new Error('SEED_ADMIN_TOTP_SECRET is not allowed when APP_ENV=prod');
    if (!/^[A-Z2-7]{16,64}$/.test(totpSecret)) throw new Error('SEED_ADMIN_TOTP_SECRET must be a base32 string (A-Z, 2-7), 16 to 64 chars');
    await prisma.user.update({ where: { id: user.id }, data: { mfaEnabled: true, mfaTotpSecretEnc: await crypto.encrypt(totpSecret) } });
  }

  if (generatedPassword) {
    console.log('');
    console.log('  ┌──────────────────────────────────────────────────────────────┐');
    console.log(`  │ Super admin created: ${email}`);
    console.log(`  │ Initial password (shown once): ${generatedPassword}`);
    console.log('  │ MFA (TOTP / passkey) enrolment is required on first login.');
    console.log('  └──────────────────────────────────────────────────────────────┘');
    console.log('');
  }
}

async function seedConfig() {
  const templates = mockAvailable
    ? (readMock<{ templates: MockTemplate[] }>('portfolio_templates.json')?.templates ?? [])
    : [];
  for (const [position, t] of templates.entries()) {
    const data = { name: t.name, previewUrl: t.preview, accent: t.accent, layout: t.layout, font: t.font, position, active: true };
    await prisma.portfolioTemplate.upsert({
      where: { key: t.id },
      create: { id: uuidFrom('portfolio_template', t.id), key: t.id, ...data },
      update: data,
    });
    count('portfolio_templates');
  }
}

interface DemoContext {
  session: MockSession;
  brandIdMap: Map<string, string>;
  brandNameMap: Map<string, string>;
  creatorIdMap: Map<string, string>;
  creatorUserIdMap: Map<string, string>;
  campaignIdMap: Map<string, string>;
  campaignTitles: Map<string, string>;
  brandOwnerUserId?: string;
}

async function seedBrands(ctx: DemoContext) {
  const brands = readMock<{ brands: MockBrand[] }>('brands.json')?.brands ?? [];
  for (const b of brands) {
    const id = uuidFrom('brand', b.id);
    const gstin = b.gst.toUpperCase();
    const data = {
      name: b.name,
      categoryKey: b.category,
      city: b.city,
      logoUrl: b.logo,
      coverUrl: b.cover,
      verified: b.verified,
      verifiedAt: b.verified ? new Date() : null,
      rating: b.rating,
      status: 'active' as const,
      stateCode: gstin.slice(0, 2),
      handles: [b.name.toLowerCase().replace(/[^a-z0-9]/g, '')],
    };
    await prisma.brand.upsert({ where: { id }, create: { id, gstin, ...data }, update: data });
    ctx.brandIdMap.set(b.id, id);
    ctx.brandNameMap.set(b.name.toLowerCase(), id);
    count('brands');
  }
}

async function seedTeam(ctx: DemoContext) {
  const team = readMock<MockTeam>('team.json');
  const brandId = ctx.brandIdMap.get(ctx.session.brandId);
  if (!team || !brandId) return;
  const demoPassword = process.env.SEED_DEMO_PASSWORD?.trim();
  const passwordHash = demoPassword ? await argon2.hash(demoPassword, ARGON_OPTS) : undefined;

  for (const m of team.team) {
    const email = m.email.trim().toLowerCase();
    const role = brandRoleFromLabel(m.role);
    const lastActiveAt = toDate(m.lastActive);
    const user = await prisma.user.upsert({
      where: { email },
      create: {
        id: uuidFrom('user:brand', email),
        kind: 'brand_member',
        status: 'active',
        name: m.name,
        email,
        emailHash: crypto.blindIndexEmail(email),
        emailVerifiedAt: new Date(),
        avatarUrl: m.avatar,
        lastActiveAt,
        ...(passwordHash ? { passwordHash, passwordChangedAt: new Date() } : {}),
      },
      update: {
        name: m.name,
        avatarUrl: m.avatar,
        lastActiveAt,
        ...(passwordHash ? { passwordHash } : {}),
      },
    });
    await prisma.brandMember.upsert({
      where: { brandId_userId: { brandId, userId: user.id } },
      create: { id: uuidFrom('brand_member', `${brandId}:${email}`), brandId, userId: user.id, role, lastActiveAt },
      update: { role, lastActiveAt, removedAt: null },
    });
    if (role === 'owner') ctx.brandOwnerUserId = user.id;
    count('brand_members');
  }

  for (const inv of team.pendingInvites) {
    const email = inv.email.trim().toLowerCase();
    const sentAt = toDate(inv.sentAt);
    const expiresAt = addDays(sentAt, 7);
    const id = uuidFrom('brand_invite', `${brandId}:${email}`);
    const exists = await prisma.brandInvite.findUnique({ where: { id } });
    if (!exists) {
      await prisma.brandInvite.create({
        data: {
          id,
          brandId,
          email,
          role: brandRoleFromLabel(inv.role),
          tokenHash: crypto.sha256(crypto.randomToken(32)),
          status: expiresAt.getTime() < Date.now() ? 'expired' : 'pending',
          invitedById: ctx.brandOwnerUserId ?? null,
          sentAt,
          expiresAt,
        },
      });
    }
    count('brand_invites');
  }
}

async function seedCreators(ctx: DemoContext) {
  const data = readMock<{ creators: MockCreator[]; portfolio: MockPortfolioItem[] }>('creators.json');
  if (!data) return;
  const credits = readMock<MockCredits>('credits.json');
  const monthStart = istMonthStart(0);
  const nextMonthStart = istMonthStart(1);

  for (const [index, c] of data.creators.entries()) {
    const userId = uuidFrom('user:creator', c.id);
    const creatorId = uuidFrom('creator', c.id);
    const handleBare = c.handle.replace(/^@/, '').toLowerCase();
    const email = `${handleBare}@example.com`;
    const whatsapp = `+9190000000${String(index + 1).padStart(2, '0')}`;
    const isSessionCreator = c.id === ctx.session.creatorId;

    await prisma.user.upsert({
      where: { id: userId },
      create: {
        id: userId,
        kind: 'creator',
        status: 'active',
        name: c.name,
        emailHash: crypto.blindIndexEmail(email),
        phoneHash: crypto.blindIndexPhone(whatsapp),
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
        avatarUrl: c.avatar,
      },
      update: { name: c.name, avatarUrl: c.avatar },
    });

    const creatorData = {
      name: c.name,
      handle: `@${handleBare}`,
      bio: c.bio,
      avatarUrl: c.avatar,
      coverUrl: c.cover,
      categoryKey: c.category,
      tier: c.tier,
      city: c.city,
      state: c.state,
      cityTier: c.cityTier,
      followers: c.followers,
      engagementRate: c.engagement,
      avgViews: c.avgViews,
      trustScore: c.trustScore,
      trustBand: trustBandFor(c.trustScore),
      premium: c.premium,
      yearsExperience: c.yearsExperience,
      ratePaise: rupeesToPaiseBig(c.rate),
      kycStatus: (isSessionCreator ? 'verified' : 'not_started') as 'verified' | 'not_started',
      status: 'active' as const,
      onboardingStage: 'complete' as const,
      collabs: c.collabs,
    };
    await prisma.creator.upsert({
      where: { id: creatorId },
      create: { id: creatorId, userId, ...creatorData },
      update: creatorData,
    });
    ctx.creatorIdMap.set(c.id, creatorId);
    ctx.creatorUserIdMap.set(c.id, userId);
    count('creators');

    const contact = await prisma.creatorContact.findUnique({ where: { creatorId } });
    if (!contact) {
      await prisma.creatorContact.create({
        data: {
          creatorId,
          emailEnc: await crypto.encrypt(email),
          phoneEnc: await crypto.encrypt(whatsapp),
          whatsappEnc: await crypto.encrypt(whatsapp),
          emailHash: crypto.blindIndexEmail(email),
          phoneHash: crypto.blindIndexPhone(whatsapp),
          whatsappHash: crypto.blindIndexPhone(whatsapp),
          emailMasked: maskEmail(email),
          phoneMasked: maskPhone(whatsapp),
        },
      });
      count('creator_contacts');
    }

    const codes = c.languages.map(langCode).filter((x): x is string => Boolean(x));
    if (codes.length) {
      await prisma.creatorLanguage.createMany({
        data: codes.map((languageCode) => ({ creatorId, languageCode })),
        skipDuplicates: true,
      });
    }

    const socials: [('instagram' | 'youtube'), string | null][] = [
      ['instagram', c.socials.instagram],
      ['youtube', c.socials.youtube],
    ];
    for (const [platform, username] of socials) {
      if (!username) continue;
      const profileUrl = platform === 'instagram' ? `https://instagram.com/${username}` : `https://youtube.com/@${username}`;
      await prisma.socialAccount.upsert({
        where: { creatorId_platform: { creatorId, platform } },
        create: {
          id: uuidFrom('social_account', `${c.id}:${platform}`),
          creatorId,
          platform,
          username,
          connected: true,
          status: 'active',
          followers: platform === 'instagram' ? c.followers : null,
          profileUrl,
          connectedAt: new Date(),
          lastSyncedAt: new Date(),
        },
        update: { username, followers: platform === 'instagram' ? c.followers : undefined, profileUrl },
      });
      count('social_accounts');
    }

    const walletId = uuidFrom('credit_wallet', c.id);
    if (isSessionCreator && credits) {
      const resetsOn = toDate(credits.resetsOn);
      const periodStart = new Date(Date.UTC(resetsOn.getUTCFullYear(), resetsOn.getUTCMonth() - 1, 1));
      await prisma.creditWallet.upsert({
        where: { creatorId },
        create: {
          id: walletId,
          creatorId,
          balance: credits.balance,
          monthlyFree: credits.monthlyFree || MONTHLY_FREE,
          usedThisMonth: credits.usedThisMonth,
          periodStart,
          resetsOn,
        },
        update: {},
      });
      const wallet = await prisma.creditWallet.findUniqueOrThrow({ where: { creatorId } });
      const history = [...credits.history].sort((a, b) => toDate(a.at).getTime() - toDate(b.at).getTime());
      let running = credits.balance - history.reduce((sum, h) => sum + h.delta, 0);
      for (const h of history) {
        running += h.delta;
        const idempotencyKey = `seed:${h.id}`;
        const exists = await prisma.creditLedger.findUnique({ where: { idempotencyKey } });
        if (exists) continue;
        const { reason, label } = creditReasonFor(h.reason);
        await prisma.creditLedger.create({
          data: {
            id: uuidFrom('credit_ledger', h.id),
            walletId: wallet.id,
            delta: h.delta,
            reason,
            label,
            balanceAfter: running,
            idempotencyKey,
            createdAt: toDate(h.at),
          },
        });
        count('credit_ledger');
      }
    } else {
      await prisma.creditWallet.upsert({
        where: { creatorId },
        create: {
          id: walletId,
          creatorId,
          balance: MONTHLY_FREE,
          monthlyFree: MONTHLY_FREE,
          usedThisMonth: 0,
          periodStart: monthStart,
          resetsOn: nextMonthStart,
        },
        update: {},
      });
      const wallet = await prisma.creditWallet.findUniqueOrThrow({ where: { creatorId } });
      const idempotencyKey = `seed:monthly:${c.id}`;
      const exists = await prisma.creditLedger.findUnique({ where: { idempotencyKey } });
      if (!exists) {
        await prisma.creditLedger.create({
          data: {
            id: uuidFrom('credit_ledger', `monthly:${c.id}`),
            walletId: wallet.id,
            delta: MONTHLY_FREE,
            reason: 'monthly_free',
            label: 'Monthly free allocation',
            balanceAfter: wallet.balance,
            idempotencyKey,
            createdAt: monthStart,
          },
        });
        count('credit_ledger');
      }
    }
    count('credit_wallets');

    await prisma.trustScore.upsert({
      where: { id: uuidFrom('trust_score', c.id) },
      create: {
        id: uuidFrom('trust_score', c.id),
        creatorId,
        score: c.trustScore,
        band: trustBandFor(c.trustScore),
        confidence: 0.5,
        components: [],
        caps: [],
        version: 'seed',
      },
      update: { score: c.trustScore, band: trustBandFor(c.trustScore) },
    });
    count('trust_scores');
  }

  const byCreator = new Map<string, MockPortfolioItem[]>();
  for (const p of data.portfolio) {
    const list = byCreator.get(p.creatorId) ?? [];
    list.push(p);
    byCreator.set(p.creatorId, list);
  }
  for (const c of data.creators) {
    const creatorId = ctx.creatorIdMap.get(c.id);
    if (!creatorId) continue;
    const items = byCreator.get(c.id) ?? [];
    const order = new Map(c.portfolio.map((pid, i) => [pid, i]));
    for (const p of items) {
      const id = uuidFrom('portfolio_item', p.id);
      const itemData = {
        brandName: p.brand,
        title: p.title,
        type: p.type,
        coverUrl: p.cover,
        link: p.link,
        views: p.views,
        likes: p.likes,
        position: order.get(p.id) ?? items.indexOf(p),
      };
      await prisma.portfolioItem.upsert({ where: { id }, create: { id, creatorId, ...itemData }, update: itemData });
      count('portfolio_items');
    }
  }
}

async function seedCampaigns(ctx: DemoContext) {
  const campaigns = readMock<{ campaigns: MockCampaign[] }>('campaigns.json')?.campaigns ?? [];
  for (const cmp of campaigns) {
    const brandId = ctx.brandIdMap.get(cmp.brandId);
    if (!brandId) {
      console.warn(`  ! campaign ${cmp.id}: unknown brand ${cmp.brandId}, skipped`);
      continue;
    }
    const id = uuidFrom('campaign', cmp.id);
    const createdAt = toDate(cmp.createdAt);
    const data = {
      brandId,
      title: cmp.title,
      coverUrl: cmp.cover,
      type: cmp.type,
      contentType: cmp.contentType,
      budgetPaise: rupeesToPaiseBig(cmp.budget),
      productValuePaise: rupeesToPaiseBig(cmp.productValue),
      slots: cmp.slots,
      slotsFilled: cmp.slotsFilled,
      applicantsCount: cmp.applicants,
      deadline: toDate(cmp.deadline),
      guidelines: cmp.guidelines,
      status: cmp.status,
      creditCost: cmp.creditCost,
      publishedAt: cmp.status === 'live' || cmp.status === 'completed' ? createdAt : null,
      closedAt: cmp.status === 'completed' ? toDate(cmp.deadline) : null,
    };
    await prisma.campaign.upsert({ where: { id }, create: { id, createdAt, ...data }, update: data });
    ctx.campaignIdMap.set(cmp.id, id);
    ctx.campaignTitles.set(cmp.id, cmp.title);
    count('campaigns');

    await prisma.campaignDeliverable.deleteMany({ where: { campaignId: id } });
    await prisma.campaignDeliverable.createMany({
      data: cmp.deliverables.map((label, position) => ({
        id: uuidFrom('campaign_deliverable', `${cmp.id}:${position}`),
        campaignId: id,
        label,
        quantity: Number.parseInt(label, 10) || null,
        position,
      })),
    });
    count('campaign_deliverables', cmp.deliverables.length);

    const anyLocation = cmp.criteria.location.some((l) => l.toLowerCase() === 'any');
    const criteriaData = {
      categoryKey: cmp.criteria.category ?? null,
      minEngagement: cmp.criteria.minEngagement ?? null,
      anyLocation,
    };
    await prisma.campaignCriteria.upsert({
      where: { campaignId: id },
      create: { campaignId: id, ...criteriaData },
      update: criteriaData,
    });

    await prisma.campaignCriteriaTier.deleteMany({ where: { campaignId: id } });
    await prisma.campaignCriteriaTier.createMany({
      data: cmp.criteria.tier.map((tier) => ({ campaignId: id, tier })),
      skipDuplicates: true,
    });

    const langs = cmp.criteria.language.map(langCode).filter((x): x is string => Boolean(x));
    await prisma.campaignCriteriaLanguage.deleteMany({ where: { campaignId: id } });
    await prisma.campaignCriteriaLanguage.createMany({
      data: langs.map((languageCode) => ({ campaignId: id, languageCode })),
      skipDuplicates: true,
    });

    await prisma.campaignCriteriaLocation.deleteMany({ where: { campaignId: id } });
    await prisma.campaignCriteriaLocation.createMany({
      data: cmp.criteria.location.filter((l) => l.toLowerCase() !== 'any').map((cityName) => ({ campaignId: id, cityName })),
      skipDuplicates: true,
    });

    await prisma.delegationRule.upsert({
      where: { campaignId: id },
      create: { campaignId: id, delegateToVelvet: false, autoApprove: false },
      update: {},
    });
  }
}

async function seedApplications(ctx: DemoContext) {
  const apps = readMock<{ applications: MockApplication[] }>('applications.json')?.applications ?? [];
  const seenPairs = new Set<string>();

  for (const a of apps) {
    const campaignId = ctx.campaignIdMap.get(a.campaignId);
    const creatorId = ctx.creatorIdMap.get(a.creatorId);
    if (!campaignId || !creatorId) {
      console.warn(`  ! application ${a.id}: unknown campaign/creator, skipped`);
      continue;
    }
    const pair = `${campaignId}:${creatorId}`;
    if (seenPairs.has(pair)) {
      console.warn(`  ! application ${a.id}: duplicate (campaign, creator) pair, skipped`);
      count('applications_skipped_duplicate');
      continue;
    }
    seenPairs.add(pair);

    const id = uuidFrom('application', a.id);
    const events = a.timeline.map((t) => ({ ...t, status: EVENT_STATUS[t.event.trim().toLowerCase()] }));
    const decided = [...events].reverse().find((e) => e.status === 'shortlisted' || e.status === 'rejected');
    const completedEvent = [...events].reverse().find((e) => e.status === 'completed');
    const data = {
      status: a.status,
      note: a.note ?? null,
      creditCost: a.creditCost,
      reason: a.reason ?? null,
      liveLink: a.liveLink ?? null,
      appliedAt: toDate(a.appliedAt),
      decidedAt: decided ? toDate(decided.at) : null,
      completedAt: a.status === 'completed' && completedEvent ? toDate(completedEvent.at) : null,
    };
    await prisma.application.upsert({
      where: { id },
      create: { id, campaignId, creatorId, ...data },
      update: data,
    });
    count('applications');

    await prisma.applicationEvent.createMany({
      data: events.map((e, i) => ({
        id: uuidFrom('application_event', `${a.id}:${i}`),
        applicationId: id,
        event: e.event,
        status: e.status ?? null,
        actorType: 'system',
        at: toDate(e.at),
      })),
      skipDuplicates: true,
    });
    count('application_events', events.length);

    if (a.liveLink) {
      const trackedId = uuidFrom('tracked_post', a.id);
      const platform = platformFromUrl(a.liveLink);
      const liveEvent = events.find((e) => e.status === 'content_submitted' || e.status === 'live');
      const trackedData = {
        url: a.liveLink,
        platform,
        shortcode: shortcodeFromUrl(a.liveLink),
        status: (a.status === 'completed' ? 'completed' : 'tracking') as 'completed' | 'tracking',
        postedAt: liveEvent ? toDate(liveEvent.at) : null,
        matchedAt: liveEvent ? toDate(liveEvent.at) : null,
        lastPolledAt: new Date(),
        nextPollAt: a.status === 'completed' ? null : addDays(new Date(), 0.25),
      };
      await prisma.trackedPost.upsert({
        where: { id: trackedId },
        create: { id: trackedId, applicationId: id, creatorId, campaignId, ...trackedData },
        update: trackedData,
      });
      count('tracked_posts');

      if (a.metrics) {
        const { views, likes, comments } = a.metrics;
        const engagementRate = views > 0 ? Math.round(((likes + comments) / views) * 10_000) / 100 : 0;
        const snapId = uuidFrom('post_metric_snapshot', a.id);
        await prisma.postMetricSnapshot.upsert({
          where: { id: snapId },
          create: { id: snapId, trackedPostId: trackedId, views, likes, comments, engagementRate },
          update: { views, likes, comments, engagementRate },
        });
        count('post_metric_snapshots');
      }
    }

    if (a.payoutStatus && a.payoutAmount) {
      const gross = BigInt(Math.round(a.payoutAmount * 100));
      const split = computePayout(gross, 1000, 100);
      const paidEvent = events.find((e) => e.status === 'completed');
      const idempotencyKey = `seed:payout:${a.id}`;
      const payoutData = {
        status: a.payoutStatus,
        grossPaise: split.grossPaise,
        commissionPaise: split.commissionPaise,
        tdsPaise: split.tdsPaise,
        netPaise: split.netPaise,
        paidAt: a.payoutStatus === 'paid' && paidEvent ? toDate(paidEvent.at) : null,
        utr: a.payoutStatus === 'paid' ? syntheticUtr(a.id) : null,
      };
      await prisma.payout.upsert({
        where: { idempotencyKey },
        create: {
          id: uuidFrom('payout', a.id),
          creatorId,
          applicationId: id,
          campaignId,
          campaignTitle: ctx.campaignTitles.get(a.campaignId) ?? 'Campaign',
          idempotencyKey,
          ...payoutData,
        },
        update: payoutData,
      });
      count('payouts');
    }
  }
}

async function seedPayouts(ctx: DemoContext) {
  const payouts = readMock<MockPayouts>('payouts.json');
  const creatorId = ctx.creatorIdMap.get(ctx.session.creatorId);
  if (!payouts || !creatorId) return;

  const matchCampaign = (title: string): string | null => {
    const t = title.toLowerCase();
    for (const [mockId, campaignTitle] of ctx.campaignTitles) {
      const ct = campaignTitle.toLowerCase();
      if (ct === t || ct.startsWith(t) || t.startsWith(ct.split(' — ')[0] ?? ct)) return ctx.campaignIdMap.get(mockId) ?? null;
    }
    return null;
  };

  for (const po of payouts.upcoming) {
    const split = computePayout(BigInt(Math.round(po.amount * 100)), 1000, 100);
    const idempotencyKey = `seed:payout:${po.id}`;
    const data = {
      status: po.status,
      expectedAt: toDate(po.expectedAt),
      grossPaise: split.grossPaise,
      commissionPaise: split.commissionPaise,
      tdsPaise: split.tdsPaise,
      netPaise: split.netPaise,
    };
    await prisma.payout.upsert({
      where: { idempotencyKey },
      create: {
        id: uuidFrom('payout', po.id),
        creatorId,
        campaignId: matchCampaign(po.campaign),
        campaignTitle: po.campaign,
        idempotencyKey,
        ...data,
      },
      update: data,
    });
    count('payouts');
  }

  for (const po of payouts.history) {
    const split = computePayout(BigInt(Math.round(po.amount * 100)), 1000, 100);
    const idempotencyKey = `seed:payout:${po.id}`;
    const paidAt = toDate(po.paidAt);
    const data = {
      status: po.status,
      paidAt,
      expectedAt: paidAt,
      utr: po.utr,
      grossPaise: split.grossPaise,
      commissionPaise: split.commissionPaise,
      tdsPaise: split.tdsPaise,
      netPaise: split.netPaise,
    };
    await prisma.payout.upsert({
      where: { idempotencyKey },
      create: {
        id: uuidFrom('payout', po.id),
        creatorId,
        campaignId: matchCampaign(po.campaign),
        campaignTitle: po.campaign,
        idempotencyKey,
        ...data,
      },
      update: data,
    });
    count('payouts');
  }
}

async function seedInvoices(ctx: DemoContext) {
  const invoices = readMock<{ invoices: MockInvoice[] }>('invoices.json')?.invoices ?? [];
  for (const inv of invoices) {
    const creatorId = ctx.creatorIdMap.get(inv.creatorId) ?? null;
    const brandId = ctx.brandNameMap.get(inv.brand.toLowerCase()) ?? null;
    const campaignId = inv.campaignId ? (ctx.campaignIdMap.get(inv.campaignId) ?? null) : null;
    const number = inv.id.toUpperCase().replace(/_/g, '-');
    const amountPaise = BigInt(Math.round(inv.amount * 100));
    const gstPaise = BigInt(Math.round(inv.gst * 100));
    const totalPaise = BigInt(Math.round(inv.total * 100));
    const brand = brandId ? await prisma.brand.findUnique({ where: { id: brandId }, select: { gstin: true, stateCode: true } }) : null;
    const issuedAt = toDate(inv.issuedAt);
    const data = {
      kind: 'creator' as const,
      creatorId,
      brandId,
      brandName: inv.brand,
      campaignId,
      issuedAt,
      dueAt: addDays(issuedAt, 15),
      amountPaise,
      gstPaise,
      totalPaise,
      status: inv.status,
      recipientGstin: brand?.gstin ?? null,
      placeOfSupply: brand?.stateCode ?? null,
      sacCode: '998361',
      lineItems: [
        {
          description: `Content creation services — ${inv.brand}`,
          sacCode: '998361',
          quantity: 1,
          amountPaise: Number(amountPaise),
          gstRateBps: 1800,
          gstPaise: Number(gstPaise),
        },
      ] satisfies Prisma.InputJsonValue,
      paidAt: inv.status === 'paid' ? addDays(issuedAt, 10) : null,
    };
    const issuerKey = creatorId ? `creator:${creatorId}` : 'velvet';
    await prisma.invoice.upsert({
      where: { issuerKey_number: { issuerKey, number } },
      create: { id: uuidFrom('invoice', inv.id), issuerKey, number, ...data },
      update: data,
    });
    count('invoices');
  }
}

async function seedNotifications(ctx: DemoContext) {
  const notifs = readMock<{ creator: MockNotification[]; brand: MockNotification[] }>('notifications.json');
  if (!notifs) return;
  const targets: [string | undefined, MockNotification[]][] = [
    [ctx.creatorUserIdMap.get(ctx.session.creatorId), notifs.creator],
    [ctx.brandOwnerUserId, notifs.brand],
  ];
  for (const [userId, list] of targets) {
    if (!userId) continue;
    for (const n of list) {
      const id = uuidFrom('notification', n.id);
      const at = toDate(n.at);
      const data = { type: n.type, title: n.title, body: n.body, readAt: n.read ? at : null };
      await prisma.notification.upsert({
        where: { id },
        create: { id, userId, createdAt: at, ...data },
        update: data,
      });
      count('notifications');
    }
  }
}

async function seedDemo() {
  const session = readMock<MockSession>('session.json') ?? { creatorId: 'c_04', brandId: 'b_01' };
  const ctx: DemoContext = {
    session,
    brandIdMap: new Map(),
    brandNameMap: new Map(),
    creatorIdMap: new Map(),
    creatorUserIdMap: new Map(),
    campaignIdMap: new Map(),
    campaignTitles: new Map(),
  };
  await section('demo: brands', () => seedBrands(ctx));
  await section('demo: team', () => seedTeam(ctx));
  await section('demo: creators', () => seedCreators(ctx));
  await section('demo: campaigns', () => seedCampaigns(ctx));
  await section('demo: applications', () => seedApplications(ctx));
  await section('demo: payouts', () => seedPayouts(ctx));
  await section('demo: invoices', () => seedInvoices(ctx));
  await section('demo: notifications', () => seedNotifications(ctx));
}

async function main() {
  console.log(`Seeding Velvet Pitch (APP_ENV=${config.get('APP_ENV')}, CLOUD_PROVIDER=${config.get('CLOUD_PROVIDER')})`);
  console.log(`  mock dir: ${MOCK_DIR} ${mockAvailable ? '' : '(missing — reference data + admin only)'}`);

  await section('reference data', seedReference);
  await section('rbac', seedRbac);
  await section('super admin', seedSuperAdmin);
  await section('privacy (notices, consent purposes, retention, processors)', () => seedPrivacy(prisma as never));
  await section('money (fee rules, integrations)', () => seedMoney(prisma as never));
  await section('portfolio templates', seedConfig);

  if (!SEED_DEMO) {
    console.log('  SEED_DEMO=false — demo data skipped');
  } else if (!mockAvailable) {
    console.log('  mock dir missing — demo data skipped');
  } else if (config.isProd) {
    console.log('  APP_ENV=prod — demo data skipped');
  } else {
    await seedDemo();
    await section('demo: extended dataset', () => seedDemoDataset({ db: prisma, crypto, config, mockDir: MOCK_DIR }));
    await section('demo: network & stories', async () => void (await seedNetwork(prisma as never)));
  }

  console.log('\nSeed summary');
  console.table(Object.entries(summary).map(([section, rows]) => ({ section, rows })));
  if (failures.length) {
    console.error(`Seed finished with ${failures.length} failed section(s): ${failures.join(', ')}`);
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (err) {
  console.error('Seed failed:', err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
