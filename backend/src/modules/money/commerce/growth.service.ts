import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { NotificationService } from '../../core/notifications/notification.service.js';
import { ACHIEVEMENTS, REFEREE_GEMS, REFERRER_GEMS, STREAK_DAILY_GEMS, STREAK_MILESTONES } from './commerce.constants.js';
import { LedgerService } from './ledger.service.js';
import { subjectOf, type Subject } from './subject.js';

const DAY = 86_400_000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function istDay(now = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

export function nextStreak(state: { current: number; longest: number; lastDay: Date | null }, today: Date): { current: number; longest: number; already: boolean } {
  if (state.lastDay && state.lastDay.getTime() === today.getTime()) return { current: state.current, longest: state.longest, already: true };
  const continued = state.lastDay && today.getTime() - state.lastDay.getTime() === DAY;
  const current = continued ? state.current + 1 : 1;
  return { current, longest: Math.max(state.longest, current), already: false };
}

export function streakReward(current: number): number {
  return STREAK_DAILY_GEMS + (STREAK_MILESTONES[current] ?? 0);
}

export function referralCode(): string {
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

@Injectable()
export class GrowthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  private subjectForUser(userId: string, kind: string, brandId?: string | null): Subject {
    if (kind === 'brand_member' && brandId) return { subjectType: 'brand', subjectId: brandId, audience: 'brand' };
    return { subjectType: 'user', subjectId: userId, audience: 'creator' };
  }

  async myCode(userId: string): Promise<string> {
    const existing = await this.prisma.referralCode.findUnique({ where: { userId } });
    if (existing) return existing.code;
    for (let i = 0; i < 5; i++) {
      try {
        return (await this.prisma.referralCode.create({ data: { userId, code: referralCode() } })).code;
      } catch {
        continue;
      }
    }
    throw new AppError('CODE_UNAVAILABLE', 'Could not create a referral code, try again', 503);
  }

  async referrals(user: AuthUser, publicUrl: string) {
    await this.settleReferrals(user.userId);
    const code = await this.myCode(user.userId);
    const rows = await this.prisma.referral.findMany({ where: { referrerId: user.userId }, select: { status: true } });
    return {
      code,
      link: `${publicUrl.replace(/\/$/, '')}/r/${code}`,
      invited: rows.length,
      rewarded: rows.filter((r) => r.status === 'rewarded').length,
      pendingRewards: rows.filter((r) => r.status === 'pending').length * REFERRER_GEMS,
      rewards: { referrerGems: REFERRER_GEMS, refereeGems: REFEREE_GEMS },
    };
  }

  async redeem(user: AuthUser, code: string) {
    const owner = await this.prisma.referralCode.findUnique({ where: { code: code.trim().toUpperCase() } });
    if (!owner) throw AppError.notFound('Referral code');
    if (owner.userId === user.userId) throw AppError.badRequest('SELF_REFERRAL', 'You cannot use your own code');
    const me = await this.prisma.user.findUniqueOrThrow({ where: { id: user.userId }, select: { createdAt: true } });
    if (Date.now() - me.createdAt.getTime() > 7 * DAY) throw AppError.conflict('REFERRAL_WINDOW_CLOSED', 'Referral codes can be used within 7 days of signing up');
    const existing = await this.prisma.referral.findUnique({ where: { refereeId: user.userId } });
    if (existing) throw AppError.conflict('ALREADY_REFERRED', 'You already used a referral code');
    const sameDevice = await this.prisma.authSession.findFirst({
      where: { userId: owner.userId, deviceId: { not: null, in: (await this.prisma.authSession.findMany({ where: { userId: user.userId, deviceId: { not: null } }, select: { deviceId: true } })).map((d) => d.deviceId!) } },
      select: { id: true },
    });
    const r = await this.prisma.referral.create({ data: { referrerId: owner.userId, refereeId: user.userId, flagged: Boolean(sameDevice) } });
    await this.audit.record({ actorId: user.userId, action: 'referral.redeem', entityType: 'referral', entityId: r.id, data: { flagged: Boolean(sameDevice) } });
    await this.settleReferrals(owner.userId);
    return { redeemed: true, status: r.status };
  }

  private async qualifies(refereeId: string): Promise<boolean> {
    const u = await this.prisma.user.findUnique({ where: { id: refereeId }, select: { kind: true, creator: { select: { id: true } }, brandMembers: { select: { brandId: true } } } });
    if (!u) return false;
    if (u.creator) return (await this.prisma.application.count({ where: { creatorId: u.creator.id } })) > 0;
    const brandIds = u.brandMembers.map((m) => m.brandId);
    if (!brandIds.length) return false;
    const [orders, campaigns] = await Promise.all([
      this.prisma.storeOrder.count({ where: { subjectType: 'brand', subjectId: { in: brandIds }, status: 'paid' } }),
      this.prisma.campaign.count({ where: { brandId: { in: brandIds }, publishedAt: { not: null } } }),
    ]);
    return orders + campaigns > 0;
  }

  async settleReferrals(referrerId?: string): Promise<number> {
    const pending = await this.prisma.referral.findMany({ where: { status: 'pending', flagged: false, ...(referrerId ? { referrerId } : {}) }, take: 500 });
    let n = 0;
    for (const r of pending) {
      if (!(await this.qualifies(r.refereeId))) continue;
      const [referrer, referee] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: r.referrerId }, select: { kind: true, brandMembers: { where: { removedAt: null }, take: 1, select: { brandId: true } } } }),
        this.prisma.user.findUnique({ where: { id: r.refereeId }, select: { kind: true, brandMembers: { where: { removedAt: null }, take: 1, select: { brandId: true } } } }),
      ]);
      if (!referrer || !referee) continue;
      await this.prisma.$transaction(async (tx) => {
        await this.ledger.creditPromo(tx, this.subjectForUser(r.referrerId, referrer.kind, referrer.brandMembers[0]?.brandId), REFERRER_GEMS, 'referral', 'Referral reward', `referral:${r.id}:referrer`);
        await this.ledger.creditPromo(tx, this.subjectForUser(r.refereeId, referee.kind, referee.brandMembers[0]?.brandId), REFEREE_GEMS, 'referral', 'Welcome referral reward', `referral:${r.id}:referee`);
        await tx.referral.update({ where: { id: r.id }, data: { status: 'rewarded', rewardedAt: new Date() } });
      });
      await this.notifications.notify(r.referrerId, { type: 'credits', title: 'Referral reward', body: `You earned ${REFERRER_GEMS} gems. Thanks for spreading the word!`, deepLink: '/wallet' });
      n++;
    }
    return n;
  }

  async checkIn(user: AuthUser) {
    const s = subjectOf(user);
    const today = istDay();
    const state = (await this.prisma.streak.findUnique({ where: { userId: user.userId } })) ?? { current: 0, longest: 0, lastDay: null };
    const next = nextStreak(state, today);
    const milestones = Object.keys(STREAK_MILESTONES).map(Number).sort((a, b) => a - b);
    const nextMilestone = milestones.find((m) => m > next.current) ?? null;
    if (next.already) return { current: next.current, longest: next.longest, todayReward: 0, alreadyCheckedIn: true, nextMilestone };
    const reward = streakReward(next.current);
    await this.prisma.$transaction(async (tx) => {
      await tx.streak.upsert({ where: { userId: user.userId }, create: { userId: user.userId, current: next.current, longest: next.longest, lastDay: today }, update: { current: next.current, longest: next.longest, lastDay: today } });
      await this.ledger.creditPromo(tx, s, reward, 'streak', `Day ${next.current} streak`, `streak:${user.userId}:${today.toISOString().slice(0, 10)}`, 30);
    });
    return { current: next.current, longest: next.longest, todayReward: reward, alreadyCheckedIn: false, nextMilestone };
  }

  private async progress(user: AuthUser): Promise<Record<string, number>> {
    if (user.kind === 'creator' && user.creatorId) {
      const c = await this.prisma.creator.findUnique({ where: { id: user.creatorId }, select: { bio: true, city: true, kycStatus: true, languages: { select: { languageCode: true }, take: 1 } } });
      const [apps, done, social, reviews] = await Promise.all([
        this.prisma.application.count({ where: { creatorId: user.creatorId } }),
        this.prisma.application.count({ where: { creatorId: user.creatorId, status: 'completed' } }),
        this.prisma.socialAccount.count({ where: { creatorId: user.creatorId, platform: 'instagram' } }).catch(() => 0),
        this.prisma.review.count({ where: { reviewerUserId: user.userId } }),
      ]);
      return {
        complete_profile: c?.bio && c.city && c.languages.length ? 1 : 0,
        connect_instagram: social ? 1 : 0,
        first_application: Math.min(1, apps),
        first_completed: Math.min(1, done),
        five_completed: Math.min(5, done),
        kyc_verified: c?.kycStatus === 'verified' ? 1 : 0,
        first_review: Math.min(1, reviews),
      };
    }
    const brandId = user.brandId;
    if (!brandId) return {};
    const b = await this.prisma.brand.findUnique({ where: { id: brandId }, select: { logoUrl: true, website: true, about: true } });
    const [published, hires, reviews, pages] = await Promise.all([
      this.prisma.campaign.count({ where: { brandId, publishedAt: { not: null } } }),
      this.prisma.application.count({ where: { campaign: { brandId }, status: { in: ['shortlisted', 'content_submitted', 'live', 'completed'] } } }),
      this.prisma.review.count({ where: { brandId, direction: 'brand_to_creator' } }),
      this.prisma.brandPageAccount.count({ where: { brandId, role: 'owner' } }),
    ]);
    return {
      complete_profile: (b?.website ? 1 : 0) && (b?.about ? 1 : 0),
      first_campaign: Math.min(1, published),
      first_hire: Math.min(1, hires),
      first_review: Math.min(1, reviews),
      create_page: Math.min(1, pages),
    };
  }

  async achievements(user: AuthUser) {
    const audience = user.kind === 'brand_member' ? 'brand' : 'creator';
    const progress = await this.progress(user);
    const saved = new Map((await this.prisma.userAchievement.findMany({ where: { userId: user.userId } })).map((a) => [a.key, a]));
    const out = [];
    for (const def of ACHIEVEMENTS.filter((a) => a.audience === audience)) {
      const p = progress[def.key] ?? 0;
      let row = saved.get(def.key);
      if (p >= def.target && !row?.completedAt) {
        row = await this.prisma.userAchievement.upsert({ where: { userId_key: { userId: user.userId, key: def.key } }, create: { userId: user.userId, key: def.key, completedAt: new Date() }, update: { completedAt: new Date() } });
      }
      out.push({ key: def.key, title: def.title, description: def.description, progress: Math.min(p, def.target), target: def.target, rewardGems: def.rewardGems, completedAt: row?.completedAt?.toISOString() ?? null, claimedAt: row?.claimedAt?.toISOString() ?? null });
    }
    return out;
  }

  async claim(user: AuthUser, key: string) {
    const list = await this.achievements(user);
    const a = list.find((x) => x.key === key);
    if (!a) throw AppError.notFound('Achievement');
    if (!a.completedAt) throw AppError.conflict('NOT_COMPLETED', 'Finish this mission first');
    if (a.claimedAt) throw AppError.conflict('ALREADY_CLAIMED', 'Reward already claimed');
    const s = subjectOf(user);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.userAchievement.updateMany({ where: { userId: user.userId, key, claimedAt: null }, data: { claimedAt: new Date() } });
      if (!res.count) throw AppError.conflict('ALREADY_CLAIMED', 'Reward already claimed');
      await this.ledger.creditPromo(tx, s, a.rewardGems, 'achievement', a.title, `achievement:${user.userId}:${key}`);
    });
    return { rewardGems: a.rewardGems };
  }

  async leaderboard(query: { category?: string; period: '30d' | '90d' | 'all'; limit: number }) {
    const since = query.period === 'all' ? null : new Date(Date.now() - (query.period === '30d' ? 30 : 90) * DAY);
    const grouped = await this.prisma.application.groupBy({
      by: ['creatorId'],
      where: { status: 'completed', ...(since ? { completedAt: { gte: since } } : {}), creator: { isTest: false, status: 'active', terminatedAt: null, ...(query.category ? { categoryKey: query.category } : {}) } },
      _count: { _all: true },
    });
    const ratings = await this.prisma.review.groupBy({
      by: ['creatorId'],
      where: { direction: 'brand_to_creator', revealedAt: { not: null }, removedAt: null, creatorId: { in: grouped.map((g) => g.creatorId) } },
      _avg: { overall: true },
      _count: { _all: true },
    });
    const ratingOf = new Map(ratings.map((r) => [r.creatorId, { avg: r._avg.overall ?? 0, n: r._count._all }]));
    const scored = grouped
      .map((g) => {
        const r = ratingOf.get(g.creatorId);
        return { creatorId: g.creatorId, completed: g._count._all, avgRating: r ? Math.round(r.avg * 100) / 100 : null, score: g._count._all * 10 + (r ? r.avg * Math.min(10, r.n) : 0) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, query.limit);
    const creators = new Map((await this.prisma.creator.findMany({ where: { id: { in: scored.map((s) => s.creatorId) } }, select: { id: true, name: true, handle: true, avatarUrl: true, tier: true, badgeTier: true } })).map((c) => [c.id, c]));
    return scored.map((s, i) => ({ rank: i + 1, creator: creators.get(s.creatorId)!, score: Math.round(s.score * 100) / 100, completed: s.completed, avgRating: s.avgRating }));
  }

  async offers(user: AuthUser) {
    const s = subjectOf(user);
    const now = new Date();
    const rows = await this.prisma.offer.findMany({ where: { active: true, audience: { in: ['all', s.audience] }, OR: [{ endsAt: null }, { endsAt: { gt: now } }], AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }] } });
    const [paid, lastPaid, ended, abandoned] = await Promise.all([
      this.prisma.storeOrder.count({ where: { subjectType: s.subjectType, subjectId: s.subjectId, status: 'paid' } }),
      this.prisma.storeOrder.findFirst({ where: { subjectType: s.subjectType, subjectId: s.subjectId, status: 'paid' }, orderBy: { paidAt: 'desc' }, select: { paidAt: true } }),
      this.prisma.subscription.findFirst({ where: { subjectType: s.subjectType, subjectId: s.subjectId, status: { in: ['canceled', 'expired'] }, endedAt: { lte: new Date(now.getTime() - 14 * DAY) } }, select: { id: true } }),
      this.prisma.storeOrder.count({ where: { subjectType: s.subjectType, subjectId: s.subjectId, status: { in: ['created', 'abandoned'] }, createdAt: { lt: new Date(now.getTime() - 3_600_000), gt: new Date(now.getTime() - 7 * DAY) } } }),
    ]);
    const active = await this.prisma.subscription.count({ where: { subjectType: s.subjectType, subjectId: s.subjectId, status: { in: ['trialing', 'active', 'past_due', 'grace'] } } });
    const churned = !active && (Boolean(ended) || (lastPaid?.paidAt ? now.getTime() - lastPaid.paidAt.getTime() > 60 * DAY : false));
    return rows
      .filter((o) => o.kind === 'limited_time' || (o.kind === 'first_purchase' && paid === 0) || (o.kind === 'win_back' && churned) || (o.kind === 'abandoned_checkout' && abandoned > 0))
      .map((o) => ({ id: o.id, key: o.key, kind: o.kind, title: o.title, body: o.body, couponCode: o.couponCode ?? null, packKey: o.packKey ?? null, planKey: o.planKey ?? null, endsAt: o.endsAt?.toISOString() ?? null }));
  }
}
