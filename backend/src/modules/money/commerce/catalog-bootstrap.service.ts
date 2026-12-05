import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { DEFAULT_BOOST_PRODUCTS, DEFAULT_CREDIT_PACKS, DEFAULT_PACKS, DEFAULT_PLANS, PERIODS, periodPrice } from './commerce.constants.js';

@Injectable()
export class CatalogBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(CatalogBootstrapService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.ensure().catch((err: unknown) => this.logger.warn(`catalog bootstrap skipped: ${String(err)}`));
  }

  async ensure(): Promise<void> {
    for (const p of DEFAULT_PLANS) {
      const plan = await this.prisma.plan.upsert({
        where: { key: p.key },
        create: { key: p.key, audience: p.audience, name: p.name, rank: p.rank, trialDays: p.trialDays, entitlements: p.entitlements as unknown as Prisma.InputJsonValue, contactSales: p.contactSales ?? false },
        update: {},
      });
      if (p.monthlyPaise === 0) continue;
      for (const period of PERIODS) {
        const price = periodPrice(p.monthlyPaise, period);
        await this.prisma.planPrice.upsert({
          where: { planId_period: { planId: plan.id, period } },
          create: { planId: plan.id, period, ...price, appleProductId: `com.velvetpitch.app.${p.key}.${period}`, googleProductId: `${p.key}_${period}` },
          update: {},
        });
      }
    }
    for (const pack of DEFAULT_PACKS) {
      await this.prisma.gemPack.upsert({
        where: { key: pack.key },
        create: {
          key: pack.key,
          name: pack.name,
          gems: pack.gems,
          bonusPct: pack.bonusPct,
          pricePaise: pack.pricePaise,
          audience: pack.audience,
          sort: pack.sort,
          extras: 'extras' in pack ? (pack.extras as unknown as Prisma.InputJsonValue) : undefined,
          appleProductId: `com.velvetpitch.app.${pack.key}`,
          googleProductId: pack.key,
        },
        update: {},
      });
    }
    for (const c of DEFAULT_CREDIT_PACKS) {
      await this.prisma.creditPack.upsert({
        where: { key: c.key },
        create: { ...c, appleProductId: `com.velvetpitch.app.${c.key}`, googleProductId: c.key },
        update: {},
      });
    }
    for (const b of DEFAULT_BOOST_PRODUCTS) {
      await this.prisma.boostProduct.upsert({ where: { kind: b.kind }, create: { ...b, minBidGemsPerDay: b.minBidGemsPerDay ?? null }, update: {} });
    }
  }
}
