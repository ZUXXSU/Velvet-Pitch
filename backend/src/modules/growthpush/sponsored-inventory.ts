import { AppError } from '../../common/errors.js';
import type { PrismaService } from '../../infra/prisma/prisma.service.js';

const DAY = 86_400_000;
export const DEFAULT_INVENTORY = { slotsPerDay: 12, impressionsPerSlotPerDay: 5000, perViewerDailyCap: 3, active: true };
export type Placement = 'feed' | 'search' | 'suggested';

type Db = Pick<PrismaService, 'sponsoredInventory' | 'boost' | 'boostDaily' | 'sponsoredDaily'>;

export function utcDay(d = new Date()): Date {
  return new Date(d.toISOString().slice(0, 10));
}

export async function inventoryFor(db: Db, kind: string) {
  const row = await db.sponsoredInventory.findUnique({ where: { kind } });
  return row ? { kind, slotsPerDay: row.slotsPerDay, impressionsPerSlotPerDay: row.impressionsPerSlotPerDay, perViewerDailyCap: row.perViewerDailyCap, active: row.active, configured: true } : { kind, ...DEFAULT_INVENTORY, configured: false };
}

export async function bookedPerDay(db: Db, kind: string, from: Date, days: number) {
  const start = utcDay(from);
  const end = new Date(start.getTime() + days * DAY);
  const boosts = await db.boost.findMany({ where: { kind, status: { in: ['active', 'scheduled', 'queued'] }, startsAt: { lt: end }, endsAt: { gt: start } }, select: { startsAt: true, endsAt: true } });
  return Array.from({ length: days }, (_, i) => {
    const ds = new Date(start.getTime() + i * DAY);
    const de = new Date(ds.getTime() + DAY);
    return { date: ds.toISOString().slice(0, 10), booked: boosts.filter((b) => b.startsAt < de && b.endsAt > ds).length };
  });
}

export async function assertInventory(db: Db, kind: string, startsAt: Date, endsAt: Date): Promise<void> {
  if (kind !== 'campaign_boost' && kind !== 'page_boost') return;
  const inv = await inventoryFor(db, kind);
  if (!inv.configured || !inv.active) return;
  const days = Math.max(1, Math.ceil((endsAt.getTime() - utcDay(startsAt).getTime()) / DAY));
  for (const d of await bookedPerDay(db, kind, startsAt, days)) {
    if (d.booked >= inv.slotsPerDay) throw new AppError('SOLD_OUT', `Sponsored slots are sold out on ${d.date}`, 409, { date: d.date });
  }
}

export async function exhaustedToday(db: Db, kind: string, boostIds: string[]): Promise<{ cap: number; exhausted: Set<string> }> {
  const inv = await inventoryFor(db, kind);
  if (!boostIds.length) return { cap: inv.perViewerDailyCap, exhausted: new Set() };
  const rows = await db.boostDaily.findMany({ where: { boostId: { in: boostIds }, date: utcDay() }, select: { boostId: true, impressions: true } });
  return { cap: inv.perViewerDailyCap, exhausted: new Set(rows.filter((r) => r.impressions >= inv.impressionsPerSlotPerDay).map((r) => r.boostId)) };
}

export async function trackPlacement(db: Db, boostId: string, placement: Placement, field: 'impressions' | 'clicks' | 'conversions', n = 1): Promise<void> {
  const date = utcDay();
  await db.sponsoredDaily.upsert({ where: { boostId_date_placement: { boostId, date, placement } }, create: { boostId, date, placement, [field]: n }, update: { [field]: { increment: n } } }).catch(() => undefined);
}
