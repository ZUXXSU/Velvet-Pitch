import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService, type PrismaTx } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { CreditsService, type CreditBalance } from '../../marketplace/credits/credits.service.js';
import type { Channel } from './commerce.constants.js';
import { LedgerService } from './ledger.service.js';
import { StoreService } from './store.service.js';

type CreditPackRow = Prisma.CreditPackGetPayload<object>;

@Injectable()
export class CreditPacksService implements OnModuleInit {
  private creditsRef?: CreditsService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly store: StoreService,
    private readonly audit: AuditService,
    private readonly moduleRef: ModuleRef,
  ) {}

  onModuleInit(): void {
    this.store.onCreditPackPaid(async (tx, order, item) => {
      const creatorId = await this.creatorIdOf(tx, order.subjectId);
      await this.credits.purchase(tx, creatorId, item.credits ?? 0, `Bought: ${item.itemName}`, `credit_pack:order:${order.id}`, order.userId);
    });
  }

  private get credits(): CreditsService {
    this.creditsRef ??= this.moduleRef.get(CreditsService, { strict: false });
    return this.creditsRef;
  }

  toPack(c: CreditPackRow) {
    return {
      id: c.id,
      key: c.key,
      name: c.name,
      credits: c.credits,
      gemsPrice: c.gemsPrice,
      pricePaise: c.pricePaise,
      appleProductId: c.appleProductId ?? null,
      googleProductId: c.googleProductId ?? null,
      active: c.active,
      sort: c.sort,
    };
  }

  async catalog(audience: 'creator' | 'brand', channel: Channel = 'web') {
    if (audience !== 'creator') return [];
    const rows = await this.prisma.creditPack.findMany({ where: { active: true }, orderBy: { sort: 'asc' } });
    return rows.filter((c) => channel === 'web' || (channel === 'ios_iap' ? c.appleProductId : c.googleProductId)).map((c) => this.toPack(c));
  }

  private async creatorIdOf(tx: PrismaTx, userId: string): Promise<string> {
    const creator = await tx.creator.findFirst({ where: { userId }, select: { id: true } });
    if (!creator) throw AppError.forbidden('Only creators can buy credits');
    return creator.id;
  }

  async balanceFor(user: AuthUser): Promise<CreditBalance | null> {
    if (user.kind !== 'creator') return null;
    const creatorId = user.creatorId ?? (await this.creatorIdOf(this.prisma, user.userId));
    return this.credits.balance(creatorId);
  }

  async topup(user: AuthUser, body: { packKey: string; payWith: 'gems' }, idempotencyKey: string | undefined) {
    if (user.kind !== 'creator') throw AppError.forbidden('Only creators can buy credits');
    if (!idempotencyKey) throw AppError.badRequest('VALIDATION_FAILED', 'Idempotency-Key header is required');
    const pack = await this.prisma.creditPack.findFirst({ where: { key: body.packKey, active: true } });
    if (!pack) throw AppError.notFound('Credit pack');
    const s = { subjectType: 'user' as const, subjectId: user.userId };
    const key = `credits_topup:${user.userId}:${idempotencyKey}`;
    const result = await this.prisma.$transaction(async (tx) => {
      const creatorId = user.creatorId ?? (await this.creatorIdOf(tx, user.userId));
      const spent = await this.ledger.spend(tx, s, pack.gemsPrice, `Credits: ${pack.name}`, key, 'gems_spent', pack.id);
      const granted = await this.credits.purchase(tx, creatorId, pack.credits, `Bought: ${pack.name}`, `${key}:credits`, user.userId);
      const credits = await this.credits.balance(creatorId, tx);
      const gems = await this.ledger.balances(s.subjectType, s.subjectId, tx);
      return { duplicate: spent.duplicate || granted.duplicate, credits, gems };
    });
    if (!result.duplicate) {
      await this.audit.record({ actorId: user.userId, action: 'credits.topup', entityType: 'credit_pack', entityId: pack.id, data: { gems: pack.gemsPrice, credits: pack.credits } });
    }
    return { pack: this.toPack(pack), gemsSpent: pack.gemsPrice, creditsAdded: pack.credits, credits: result.credits, gems: result.gems };
  }

  async adminList() {
    return (await this.prisma.creditPack.findMany({ orderBy: { sort: 'asc' } })).map((c) => this.toPack(c));
  }

  async adminUpsert(admin: AuthUser, id: string | null, body: Record<string, unknown>) {
    const data = body as Prisma.CreditPackUncheckedCreateInput;
    const c = id ? await this.prisma.creditPack.update({ where: { id }, data }) : await this.prisma.creditPack.create({ data });
    await this.audit.record({ actorId: admin.userId, action: id ? 'store.credit_pack_update' : 'store.credit_pack_create', entityType: 'credit_pack', entityId: c.id, data: body });
    return this.toPack(c);
  }
}
