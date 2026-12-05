import type { PrismaService } from '../../src/infra/prisma/prisma.service.js';

type SeedClient = Pick<PrismaService, 'integrationSetting' | 'feeRule'>;

export const MONEY_INTEGRATION_DEFAULTS = [
  { capability: 'brand_checkout', primaryProvider: 'razorpay', fallbackProvider: 'cashfree' },
  { capability: 'payment_links', primaryProvider: 'razorpay', fallbackProvider: 'cashfree' },
  { capability: 'virtual_accounts', primaryProvider: 'razorpay', fallbackProvider: null },
  { capability: 'refunds', primaryProvider: 'razorpay', fallbackProvider: null },
  { capability: 'payouts', primaryProvider: 'razorpay', fallbackProvider: null },
  { capability: 'bank_verification', primaryProvider: 'cashfree', fallbackProvider: 'razorpay' },
  { capability: 'kyc_pan', primaryProvider: 'cashfree', fallbackProvider: null },
  { capability: 'kyc_gstin', primaryProvider: 'cashfree', fallbackProvider: null },
  { capability: 'kyc_digilocker', primaryProvider: 'cashfree', fallbackProvider: null },
] as const;

export const MONEY_FEE_DEFAULTS = [
  { scope: 'brand_agency', campaignType: 'paid', name: 'Agency fee (paid)', mode: 'percent', percentBps: 1300, params: {} },
  { scope: 'brand_agency', campaignType: 'barter', name: 'Agency fee (barter)', mode: 'percent', percentBps: 1000, params: {} },
  { scope: 'creator_payout', campaignType: null, name: 'Creator payout commission', mode: 'percent', percentBps: 1000, params: {} },
  { scope: 'gst', campaignType: null, name: 'GST', mode: 'percent', percentBps: 1800, params: { sac: '998361' } },
  { scope: 'tds', campaignType: null, name: 'TDS 194J', mode: 'percent', percentBps: 1000, params: { section: '194J', inoperativeRateBps: 2000, thresholdPaise: '5000000' } },
] as const;

export async function seedMoney(prisma: SeedClient): Promise<void> {
  for (const d of MONEY_INTEGRATION_DEFAULTS) {
    await prisma.integrationSetting.upsert({
      where: { capability: d.capability },
      create: { capability: d.capability, enabled: true, primaryProvider: d.primaryProvider, fallbackProvider: d.fallbackProvider, mode: 'test', config: {} },
      update: {},
    });
  }
  for (const f of MONEY_FEE_DEFAULTS) {
    const existing = await prisma.feeRule.findFirst({ where: { scope: f.scope, campaignType: f.campaignType, brandId: null, active: true, effectiveTo: null } });
    if (existing) continue;
    await prisma.feeRule.create({
      data: { scope: f.scope, campaignType: f.campaignType, name: f.name, mode: f.mode, percentBps: f.percentBps, params: f.params, version: 1, active: true },
    });
  }
}
