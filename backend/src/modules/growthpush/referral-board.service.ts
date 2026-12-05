import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { LedgerService } from '../money/commerce/ledger.service.js';
import { NotificationService } from '../core/notifications/notification.service.js';

const IST = 330 * 60_000;
export const DEFAULT_PRIZES = [
  { rank: 1, gems: 1000 },
  { rank: 2, gems: 500 },
  { rank: 3, gems: 250 },
  ...[4, 5, 6, 7, 8, 9, 10].map((rank) => ({ rank, gems: 100 })),
];

export function monthOf(d = new Date()): string {
  return new Date(d.getTime() + IST).toISOString().slice(0, 7);
}

export function previousMonth(d = new Date()): string {
  const [y, m] = monthOf(d).split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return { start: new Date(Date.UTC(y, m - 1, 1) - IST), end: new Date(Date.UTC(y, m, 1) - IST) };
}

@Injectable()
export class ReferralBoardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationService,
  ) {}

  async prizes(month: string) {
    const rows = await this.prisma.referralPrize.findMany({ where: { month }, orderBy: { rank: 'asc' } });
    return rows.length ? rows.map((r) => ({ rank: r.rank, gems: r.gems })) : DEFAULT_PRIZES;
  }

  private async ranking(month: string) {
    const { start, end } = monthRange(month);
    const groups = await this.prisma.referral.groupBy({
      by: ['referrerId'],
      where: { status: 'rewarded', flagged: false, createdAt: { gte: start, lt: end } },
      _count: { _all: true },
      _max: { rewardedAt: true },
    });
    return groups
      .map((g) => ({ userId: g.referrerId, referrals: g._count._all, last: g._max.rewardedAt?.getTime() ?? 0 }))
      .sort((a, b) => b.referrals - a.referrals || a.last - b.last)
      .map((g, i) => ({ ...g, rank: i + 1 }));
  }

  async leaderboard(q: { month?: string; limit: number }, user?: AuthUser) {
    const month = q.month ?? monthOf();
    const [ranked, prizes, awards] = await Promise.all([this.ranking(month), this.prizes(month), this.prisma.referralAward.count({ where: { month } })]);
    const top = ranked.slice(0, q.limit);
    const users = await this.prisma.user.findMany({ where: { id: { in: top.map((t) => t.userId) } }, select: { id: true, name: true, avatarUrl: true, kind: true } });
    const byId = new Map(users.map((u) => [u.id, u]));
    const prize = new Map(prizes.map((p) => [p.rank, p.gems]));
    const mine = user ? ranked.find((r) => r.userId === user.userId) : undefined;
    return {
      month,
      endsAt: monthRange(month).end.toISOString(),
      awarded: awards > 0,
      prizes,
      entries: top
        .filter((t) => byId.has(t.userId))
        .map((t) => {
          const u = byId.get(t.userId)!;
          return { rank: t.rank, user: { id: u.id, name: u.name, avatarUrl: u.avatarUrl, kind: u.kind }, referrals: t.referrals, prizeGems: prize.get(t.rank) ?? 0 };
        }),
      me: user ? { rank: mine?.rank ?? null, referrals: mine?.referrals ?? 0 } : null,
    };
  }

  async adminGet(month: string) {
    const [prizes, awards] = await Promise.all([this.prizes(month), this.prisma.referralAward.findMany({ where: { month }, orderBy: { rank: 'asc' } })]);
    const users = await this.prisma.user.findMany({ where: { id: { in: awards.map((a) => a.userId) } }, select: { id: true, name: true } });
    const names = new Map(users.map((u) => [u.id, u.name]));
    return { month, prizes, awards: awards.map((a) => ({ rank: a.rank, userId: a.userId, name: names.get(a.userId) ?? '', gems: a.gems, referrals: a.referrals, awardedAt: a.awardedAt.toISOString() })) };
  }

  async setPrizes(month: string, prizes: { rank: number; gems: number }[]) {
    const ranks = new Set(prizes.map((p) => p.rank));
    if (ranks.size !== prizes.length) throw AppError.badRequest('VALIDATION_FAILED', 'Duplicate rank');
    await this.prisma.$transaction([this.prisma.referralPrize.deleteMany({ where: { month } }), this.prisma.referralPrize.createMany({ data: prizes.map((p) => ({ month, ...p })) })]);
    return this.adminGet(month);
  }

  async award(month: string, now = new Date()) {
    if (monthRange(month).end > now) throw AppError.badRequest('MONTH_NOT_OVER', 'The month has not ended yet');
    const [ranked, prizes] = await Promise.all([this.ranking(month), this.prizes(month)]);
    let awarded = 0;
    for (const p of prizes) {
      const winner = ranked.find((r) => r.rank === p.rank);
      if (!winner || p.gems <= 0) continue;
      const created = await this.prisma.$transaction(async (tx) => {
        if (await tx.referralAward.findUnique({ where: { month_rank: { month, rank: p.rank } } })) return false;
        await this.ledger.creditPromo(tx, { subjectType: 'user', subjectId: winner.userId }, p.gems, 'referral_prize', `Referral leaderboard #${p.rank} (${month})`, `ref-prize:${month}:${p.rank}`);
        await tx.referralAward.create({ data: { month, rank: p.rank, userId: winner.userId, referrals: winner.referrals, gems: p.gems } });
        return true;
      });
      if (created) {
        awarded++;
        await this.notifications.notify(winner.userId, { type: 'credits', title: `You placed #${p.rank} on the referral leaderboard`, body: `${p.gems} gems have been added to your wallet.`, deepLink: '/referrals/leaderboard', data: { category: 'money' } });
      }
    }
    return { awarded, ...(await this.adminGet(month)) };
  }
}
