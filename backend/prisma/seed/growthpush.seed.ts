import { uid, type Db } from './demo.lib.js';

const DAY = 86_400_000;
const IST = 330 * 60_000;

function month(d: Date): string {
  return new Date(d.getTime() + IST).toISOString().slice(0, 7);
}

export async function seedGrowthPush(db: Db, log: (section: string, rows: number) => void, anchor = new Date()): Promise<void> {
  for (const inv of [
    { kind: 'campaign_boost', slotsPerDay: 12, impressionsPerSlotPerDay: 5000, perViewerDailyCap: 3, active: true },
    { kind: 'page_boost', slotsPerDay: 8, impressionsPerSlotPerDay: 3000, perViewerDailyCap: 3, active: true },
  ]) {
    await db.sponsoredInventory.upsert({ where: { kind: inv.kind }, create: inv, update: {} });
  }
  log('sponsored_inventory', 2);

  const y = anchor.getUTCFullYear();
  const offers = [
    { key: 'festive_eoss', kind: 'limited_time', title: 'End of Season Sale: 25% bonus gems', body: 'Stock up before the year ends — every gem pack carries extra bonus gems.', audience: 'all', startsAt: new Date(anchor.getTime() - 3 * DAY), endsAt: new Date(anchor.getTime() + 12 * DAY) },
    { key: 'festive_holi', kind: 'limited_time', title: 'Holi colours: 20% off Plus', body: 'Celebrate Holi with 20% off your first month of Plus or Growth.', audience: 'all', startsAt: new Date(Date.UTC(y + 1, 2, 1)), endsAt: new Date(Date.UTC(y + 1, 2, 8)) },
    { key: 'festive_diwali', kind: 'limited_time', title: 'Diwali dhamaka: double bonus gems', body: 'Light up your campaigns — double bonus gems on every pack this Diwali.', audience: 'all', startsAt: new Date(Date.UTC(y + 1, 9, 25)), endsAt: new Date(Date.UTC(y + 1, 10, 5)) },
  ];
  for (const o of offers) await db.offer.upsert({ where: { key: o.key }, create: o, update: {} });
  log('festive_offers', offers.length);

  const festive = [
    { key: 'eoss-2026', name: 'End of Season Sale', theme: 'eoss', audience: 'all', startsAt: offers[0]!.startsAt, endsAt: offers[0]!.endsAt, bannerTitle: 'End of Season Sale is live', bannerBody: 'Bonus gems on every pack and sponsored slots at their best rates — until the year closes.', ctaLabel: 'Shop the sale', ctaLink: '/store', accent: '#E0457B', accentSecondary: '#F7B267', emoji: '🛍️', offerKey: 'festive_eoss', priority: 10 },
    { key: 'holi-2027', name: 'Holi 2027', theme: 'holi', audience: 'all', startsAt: offers[1]!.startsAt, endsAt: offers[1]!.endsAt, bannerTitle: 'Happy Holi!', bannerBody: 'Splash some colour on your feed — 20% off Plus and Growth this week.', ctaLabel: 'Claim offer', ctaLink: '/store', accent: '#9B5DE5', accentSecondary: '#00BBF9', emoji: '🎨', offerKey: 'festive_holi', priority: 5 },
    { key: 'diwali-2027', name: 'Diwali 2027', theme: 'diwali', audience: 'all', startsAt: offers[2]!.startsAt, endsAt: offers[2]!.endsAt, bannerTitle: 'Shubh Deepavali', bannerBody: 'Double bonus gems on every pack — make this festive season your biggest yet.', ctaLabel: 'Light it up', ctaLink: '/store', accent: '#F59E0B', accentSecondary: '#DC2626', emoji: '🪔', offerKey: 'festive_diwali', priority: 8 },
  ];
  for (const f of festive) await db.festiveCampaign.upsert({ where: { key: f.key }, create: f, update: {} });
  log('festive_campaigns', festive.length);

  const cur = month(anchor);
  const prizes = [
    { rank: 1, gems: 1500 },
    { rank: 2, gems: 750 },
    { rank: 3, gems: 400 },
    ...[4, 5, 6, 7, 8, 9, 10].map((rank) => ({ rank, gems: 120 })),
  ];
  for (const p of prizes) await db.referralPrize.upsert({ where: { month_rank: { month: cur, rank: p.rank } }, create: { month: cur, ...p }, update: {} });
  log('referral_prizes', prizes.length);

  const users = await db.user.findMany({ where: { kind: { in: ['creator', 'brand_member'] }, deletedAt: null }, orderBy: { createdAt: 'asc' }, take: 40, select: { id: true } });
  const taken = new Set((await db.referral.findMany({ select: { refereeId: true } })).map((r) => r.refereeId));
  const referrers = users.slice(0, 5);
  const pool = users.slice(5).filter((u) => !taken.has(u.id));
  const plan = [6, 4, 3, 2, 1];
  let n = 0;
  const start = new Date(Date.UTC(Number(cur.slice(0, 4)), Number(cur.slice(5, 7)) - 1, 1) - IST);
  const seeded = await db.referral.count({ where: { referrerId: { in: referrers.map((r) => r.id) }, createdAt: { gte: start } } });
  for (const [i, r] of (seeded ? [] : referrers).entries()) {
    for (let k = 0; k < (plan[i] ?? 0) && pool.length; k++) {
      const referee = pool.shift()!;
      const at = new Date(Math.min(anchor.getTime() - DAY, start.getTime() + (n + 1) * 3_600_000 * 7));
      await db.referral.upsert({
        where: { refereeId: referee.id },
        create: { id: uid('growthpush-referral', referee.id), referrerId: r.id, refereeId: referee.id, status: 'rewarded', rewardedAt: at, createdAt: at },
        update: {},
      });
      n++;
    }
  }
  log('leaderboard_referrals', n);

  for (const u of users.slice(0, 3)) {
    await db.pushPreference.upsert({ where: { userId: u.id }, create: { userId: u.id, categories: { marketing: false } }, update: {} });
  }
  log('push_preferences', Math.min(3, users.length));
}
