import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ACHIEVEMENTS } from '../money/commerce/commerce.constants.js';
import { ACTIVE_STATUSES } from '../money/commerce/entitlements.service.js';

export interface Flair {
  pro: boolean;
  streak: number;
  achievements: { key: string; title: string }[];
}

const PRO_PLANS = ['creator_plus', 'creator_pro'];
const TITLES = new Map(ACHIEVEMENTS.filter((a) => a.audience === 'creator').map((a) => [a.key, a.title]));

@Injectable()
export class FlairService {
  constructor(private readonly prisma: PrismaService) {}

  async forCreators(creatorIds: string[]): Promise<Record<string, Flair>> {
    if (!creatorIds.length) return {};
    const creators = await this.prisma.creator.findMany({ where: { id: { in: creatorIds } }, select: { id: true, userId: true } });
    const userIds = creators.map((c) => c.userId);
    const [subs, streaks, achievements] = await Promise.all([
      this.prisma.subscription.findMany({
        where: { subjectType: 'user', subjectId: { in: userIds }, status: { in: [...ACTIVE_STATUSES] }, planKey: { in: PRO_PLANS } },
        select: { subjectId: true },
      }),
      this.prisma.streak.findMany({ where: { userId: { in: userIds } }, select: { userId: true, current: true, lastDay: true } }),
      this.prisma.userAchievement.findMany({ where: { userId: { in: userIds }, completedAt: { not: null } }, select: { userId: true, key: true } }),
    ]);
    const pro = new Set(subs.map((s) => s.subjectId));
    const cutoff = Date.now() - 2 * 86_400_000;
    const streakBy = new Map(streaks.map((s) => [s.userId, s.lastDay && s.lastDay.getTime() >= cutoff ? s.current : 0]));
    const out: Record<string, Flair> = {};
    for (const c of creators) {
      out[c.id] = {
        pro: pro.has(c.userId),
        streak: streakBy.get(c.userId) ?? 0,
        achievements: achievements.filter((a) => a.userId === c.userId && TITLES.has(a.key)).map((a) => ({ key: a.key, title: TITLES.get(a.key)! })),
      };
    }
    return out;
  }

  async forCreator(creatorId: string): Promise<Flair> {
    return (await this.forCreators([creatorId]))[creatorId] ?? { pro: false, streak: 0, achievements: [] };
  }
}
