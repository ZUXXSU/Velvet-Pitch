import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { toJson, type AgencyFeeRule, type TdsRule } from '../domain/money-math.js';
import type { FeeRulesUpdateInput } from '../dto/schemas.js';

type Scope = 'creator_payout' | 'brand_agency' | 'gst' | 'tds';
type CampaignKind = 'paid' | 'barter';

interface RuleRow {
  id: string;
  scope: string;
  name: string;
  mode: string;
  percentBps: number;
  flatPaise: bigint;
  minProductValuePaise: bigint | null;
  minPaise: bigint | null;
  maxPaise: bigint | null;
  campaignType: string | null;
  brandId: string | null;
  params: unknown;
  version: number;
  effectiveFrom: Date;
}

export const FEE_DEFAULTS = {
  agencyPaidBps: 1300,
  agencyBarterBps: 1000,
  creatorPayoutBps: 1000,
  gstBps: 1800,
  sac: '998361',
  tds: { section: '194J', rateBps: 1000, inoperativeRateBps: 2000, thresholdPaise: 5_000_000n } satisfies TdsRule,
} as const;

export interface RuleLimitsView {
  minPaise: number | null;
  maxPaise: number | null;
  active: boolean;
}

export interface FeeRulesView {
  agencyPaid: { percentBps: number; version: number; effectiveFrom?: string } & RuleLimitsView;
  agencyBarter: { mode: 'percent' | 'flat'; percentBps: number; flatPaise: number; minProductValuePaise: number; version: number; effectiveFrom?: string } & RuleLimitsView;
  creatorPayout: { percentBps: number; version: number; effectiveFrom?: string } & RuleLimitsView;
  gst: { percentBps: number; sac: string; version: number; effectiveFrom?: string };
  tds: { section: string; percentBps: number; inoperativeRateBps: number; thresholdPaise: number; version: number; effectiveFrom?: string };
  brandId?: string;
}

function ruleEnabled(r: RuleRow | null): boolean {
  const params = (r?.params ?? {}) as { enabled?: unknown };
  return params.enabled !== false;
}

function limitsView(r: RuleRow | null): RuleLimitsView {
  return {
    minPaise: r?.minPaise != null ? Number(r.minPaise) : null,
    maxPaise: r?.maxPaise != null ? Number(r.maxPaise) : null,
    active: ruleEnabled(r),
  };
}

function toLimit(v: number | null | undefined, current: bigint | null | undefined): bigint | null {
  if (v === undefined) return current ?? null;
  return v === null ? null : BigInt(v);
}

@Injectable()
export class FeeRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async active(scope: Scope, campaignType: CampaignKind | null, brandId?: string | null): Promise<RuleRow | null> {
    const base = { scope, active: true, effectiveTo: null, campaignType } as const;
    if (brandId) {
      const override = await this.prisma.feeRule.findFirst({ where: { ...base, brandId }, orderBy: { effectiveFrom: 'desc' } });
      if (override) return override as RuleRow;
    }
    const global = await this.prisma.feeRule.findFirst({ where: { ...base, brandId: null }, orderBy: { effectiveFrom: 'desc' } });
    return (global as RuleRow | null) ?? null;
  }

  async agencyRule(type: CampaignKind, brandId?: string | null): Promise<AgencyFeeRule & { fallbackBps: number }> {
    const r = await this.active('brand_agency', type, brandId);
    const limits = { minPaise: r?.minPaise ?? null, maxPaise: r?.maxPaise ?? null, enabled: ruleEnabled(r) };
    if (type === 'paid') return { mode: 'percent', bps: r?.percentBps ?? FEE_DEFAULTS.agencyPaidBps, fallbackBps: FEE_DEFAULTS.agencyPaidBps, ...limits };
    return {
      ...limits,
      mode: r?.mode === 'flat' ? 'flat' : 'percent',
      bps: r && r.mode !== 'flat' ? r.percentBps : FEE_DEFAULTS.agencyBarterBps,
      flatPaise: r?.mode === 'flat' ? r.flatPaise : null,
      minProductValuePaise: r?.minProductValuePaise ?? null,
      fallbackBps: r && r.mode !== 'flat' ? r.percentBps : FEE_DEFAULTS.agencyBarterBps,
    };
  }

  async creatorCommissionBps(brandId?: string | null): Promise<number> {
    return (await this.creatorCommissionRule(brandId)).bps;
  }

  async creatorCommissionRule(brandId?: string | null): Promise<{ bps: number; minPaise: bigint | null; maxPaise: bigint | null }> {
    const r = await this.active('creator_payout', null, brandId);
    if (!ruleEnabled(r)) return { bps: 0, minPaise: null, maxPaise: null };
    return { bps: r?.percentBps ?? FEE_DEFAULTS.creatorPayoutBps, minPaise: r?.minPaise ?? null, maxPaise: r?.maxPaise ?? null };
  }

  async gst(): Promise<{ rateBps: number; sac: string }> {
    const r = await this.active('gst', null);
    const params = (r?.params ?? {}) as { sac?: string };
    return { rateBps: r?.percentBps ?? FEE_DEFAULTS.gstBps, sac: params.sac ?? FEE_DEFAULTS.sac };
  }

  async tds(): Promise<TdsRule> {
    const r = await this.active('tds', null);
    if (!r) return { ...FEE_DEFAULTS.tds };
    const p = (r.params ?? {}) as { section?: string; inoperativeRateBps?: number; thresholdPaise?: string | number };
    return {
      section: p.section ?? FEE_DEFAULTS.tds.section,
      rateBps: r.percentBps,
      inoperativeRateBps: p.inoperativeRateBps ?? FEE_DEFAULTS.tds.inoperativeRateBps,
      thresholdPaise: p.thresholdPaise !== undefined ? BigInt(p.thresholdPaise) : FEE_DEFAULTS.tds.thresholdPaise,
    };
  }

  async view(brandId?: string): Promise<FeeRulesView> {
    const [paid, barter, creator, gstRow, tdsRow] = await Promise.all([
      this.active('brand_agency', 'paid', brandId),
      this.active('brand_agency', 'barter', brandId),
      this.active('creator_payout', null, brandId),
      this.active('gst', null),
      this.active('tds', null),
    ]);
    const tdsRule = await this.tds();
    const gst = await this.gst();
    const iso = (r: RuleRow | null) => r?.effectiveFrom.toISOString();
    return {
      agencyPaid: { percentBps: paid?.percentBps ?? FEE_DEFAULTS.agencyPaidBps, version: paid?.version ?? 0, effectiveFrom: iso(paid), ...limitsView(paid) },
      agencyBarter: {
        mode: barter?.mode === 'flat' ? 'flat' : 'percent',
        percentBps: barter && barter.mode !== 'flat' ? barter.percentBps : FEE_DEFAULTS.agencyBarterBps,
        flatPaise: Number(barter?.flatPaise ?? 0n),
        minProductValuePaise: Number(barter?.minProductValuePaise ?? 0n),
        version: barter?.version ?? 0,
        effectiveFrom: iso(barter),
        ...limitsView(barter),
      },
      creatorPayout: { percentBps: creator?.percentBps ?? FEE_DEFAULTS.creatorPayoutBps, version: creator?.version ?? 0, effectiveFrom: iso(creator), ...limitsView(creator) },
      gst: { percentBps: gst.rateBps, sac: gst.sac, version: gstRow?.version ?? 0, effectiveFrom: iso(gstRow) },
      tds: {
        section: tdsRule.section,
        percentBps: tdsRule.rateBps,
        inoperativeRateBps: tdsRule.inoperativeRateBps,
        thresholdPaise: Number(tdsRule.thresholdPaise),
        version: tdsRow?.version ?? 0,
        effectiveFrom: iso(tdsRow),
      },
      brandId,
    };
  }

  async update(input: FeeRulesUpdateInput, actorId: string, ip?: string): Promise<FeeRulesView> {
    const before = await this.view(input.brandId);
    const brandId = input.brandId ?? null;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const replace = async (
        scope: Scope,
        campaignType: CampaignKind | null,
        name: string,
        data: { mode?: string; percentBps?: number; flatPaise?: bigint; minProductValuePaise?: bigint | null; params?: unknown; limits?: { minPaise?: number | null; maxPaise?: number | null; active?: boolean } },
        ruleBrandId: string | null,
      ) => {
        const current = await tx.feeRule.findFirst({
          where: { scope, campaignType, brandId: ruleBrandId, active: true, effectiveTo: null },
          orderBy: { effectiveFrom: 'desc' },
        });
        const currentParams = (current?.params ?? {}) as { enabled?: unknown };
        const enabled = data.limits?.active ?? currentParams.enabled !== false;
        const minPaise = toLimit(data.limits?.minPaise, current?.minPaise);
        const maxPaise = toLimit(data.limits?.maxPaise, current?.maxPaise);
        if (minPaise !== null && maxPaise !== null && minPaise > maxPaise) {
          throw new AppError('VALIDATION_FAILED', `${name}: minPaise must not exceed maxPaise`, 400);
        }
        const params = { ...((data.params ?? {}) as Record<string, unknown>), ...(data.limits ? { enabled } : currentParams.enabled === false ? { enabled: false } : {}) };
        if (current) await tx.feeRule.update({ where: { id: current.id }, data: { active: false, effectiveTo: now } });
        await tx.feeRule.create({
          data: {
            scope,
            campaignType,
            brandId: ruleBrandId,
            name,
            mode: data.mode ?? 'percent',
            percentBps: data.percentBps ?? 0,
            flatPaise: data.flatPaise ?? 0n,
            minProductValuePaise: data.minProductValuePaise ?? null,
            minPaise,
            maxPaise,
            params: toJson(params),
            version: (current?.version ?? 0) + 1,
            effectiveFrom: now,
            active: true,
            createdById: actorId,
          },
        });
      };
      if (input.agencyPaid) await replace('brand_agency', 'paid', 'Agency fee (paid)', { percentBps: input.agencyPaid.percentBps, limits: input.agencyPaid }, brandId);
      if (input.agencyBarter) {
        const b = input.agencyBarter;
        await replace(
          'brand_agency',
          'barter',
          'Agency fee (barter)',
          {
            mode: b.mode,
            percentBps: b.mode === 'percent' ? b.percentBps : (b.percentBps ?? FEE_DEFAULTS.agencyBarterBps),
            flatPaise: b.flatPaise !== undefined ? BigInt(b.flatPaise) : 0n,
            minProductValuePaise: b.minProductValuePaise !== undefined ? BigInt(b.minProductValuePaise) : null,
            limits: b,
          },
          brandId,
        );
      }
      if (input.creatorPayout) await replace('creator_payout', null, 'Creator payout commission', { percentBps: input.creatorPayout.percentBps, limits: input.creatorPayout }, brandId);
      if (input.gst) await replace('gst', null, 'GST', { percentBps: input.gst.percentBps, params: { sac: input.gst.sac ?? before.gst.sac } }, null);
      if (input.tds) {
        await replace(
          'tds',
          null,
          `TDS ${input.tds.section}`,
          { percentBps: input.tds.percentBps, params: { section: input.tds.section, inoperativeRateBps: input.tds.inoperativeRateBps, thresholdPaise: String(input.tds.thresholdPaise) } },
          null,
        );
      }
    });
    const after = await this.view(input.brandId);
    await this.audit.record({ actorId, action: 'fee_rule.update', entityType: 'fee_rules', entityId: input.brandId ?? 'global', before, after, ip });
    return after;
  }
}
