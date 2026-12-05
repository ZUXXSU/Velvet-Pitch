import { http } from '../http';
import type {
  Achievement,
  BillingPeriod,
  Boost,
  BoostAnalytics,
  BoostInput,
  BoostProduct,
  BoostStatus,
  Coupon,
  CursorList,
  EntitlementsView,
  GemPack,
  LeaderboardRow,
  LedgerRow,
  ListResponse,
  Offer,
  PageSummary,
  Paywall,
  Plan,
  ReferralInfo,
  RevenueReport,
  StoreCatalog,
  StoreCheckout,
  StoreItemType,
  StoreOrder,
  StreakState,
  Subscription,
  BoostKind,
} from '../types';

const id = (v: string) => encodeURIComponent(v);
type Cursor = { cursor?: string | null; limit?: number };
export interface StoreItem {
  type: StoreItemType;
  id: string;
  period?: BillingPeriod;
}

export const storeApi = {
  catalog: () => http.get<StoreCatalog>('/store/catalog', { channel: 'web' }),
  wallet: () => http.get<import('../types').Wallet>('/wallet'),
  ledger: (q: Cursor = {}) => http.get<CursorList<LedgerRow>>('/wallet/ledger', { ...q }),
  checkout: (item: StoreItem, couponCode?: string) => http.post<StoreCheckout>('/store/checkout', { item, couponCode: couponCode || undefined, channel: 'web' }),
  verify: (body: { orderId: string; provider: string; paymentId?: string; signature?: string }) => http.post<StoreOrder>('/store/checkout/verify', body),
  orders: (q: Cursor = {}) => http.get<CursorList<StoreOrder>>('/store/orders', { ...q }),
  validateCoupon: (code: string, item: StoreItem) => http.post<{ valid: boolean; discountPaise: number; reason?: string }>('/store/coupons/validate', { code, item }),
  offers: () => http.get<Offer[]>('/offers'),
  topupCredits: (packKey: string, idempotencyKey: string) =>
    http.post<import('../types').CreditTopup>('/credits/topup', { packKey, payWith: 'gems' }, { headers: { 'Idempotency-Key': idempotencyKey } }),
};

export const subscriptionApi = {
  entitlements: () => http.get<EntitlementsView>('/entitlements'),
  paywall: (feature: string) => http.get<Paywall | { locked: false }>(`/paywall/${id(feature)}`),
  current: () => http.get<Subscription | null>('/subscription'),
  checkout: (body: { planKey: string; period: BillingPeriod; couponCode?: string }) => http.post<StoreCheckout>('/subscription/checkout', body),
  change: (body: { planKey: string; period: BillingPeriod }) =>
    http.post<{ subscription: Subscription; proration: { creditPaise: number; chargePaise: number }; checkout?: StoreCheckout }>('/subscription/change', body),
  cancel: (reason?: string) => http.post<Subscription>('/subscription/cancel', reason ? { reason } : {}),
  resume: () => http.post<Subscription>('/subscription/resume', {}),
  pause: (cycles: number) => http.post<Subscription>('/subscription/pause', { cycles }),
};

export const boostsApi = {
  products: () => http.get<BoostProduct[]>('/boosts/products'),
  create: (body: BoostInput) => http.post<Boost>('/boosts', body),
  list: (status?: BoostStatus) => http.get<{ data: Boost[] }>('/boosts', { status }),
  cancel: (boostId: string) => http.post<Boost>(`/boosts/${id(boostId)}/cancel`),
  analytics: (boostId: string) => http.get<BoostAnalytics>(`/boosts/${id(boostId)}/analytics`),
  event: (boostId: string, type: 'click' | 'conversion') => http.post<unknown>(`/boosts/${id(boostId)}/events`, { type }),
  suggestedPages: (limit = 10) => http.get<(PageSummary & { sponsored?: boolean })[]>('/pages/suggested', { limit }),
};

export const growthApi = {
  referral: () => http.get<ReferralInfo>('/referrals/me'),
  redeem: (code: string) => http.post<unknown>('/referrals/redeem', { code }),
  checkIn: () => http.post<StreakState>('/streaks/check-in'),
  achievements: () => http.get<Achievement[]>('/achievements'),
  claim: (key: string) => http.post<{ rewardGems: number }>(`/achievements/${id(key)}/claim`),
  leaderboard: (q: { category?: string; period?: '30d' | '90d' | 'all'; limit?: number } = {}) => http.get<LeaderboardRow[]>('/leaderboards/creators', { ...q }),
};

type Q = Record<string, string | number | boolean | undefined>;
export const adminStoreApi = {
  plans: () => http.get<Plan[] | ListResponse<Plan>>('/admin/store/plans'),
  createPlan: (body: Partial<Plan>) => http.post<Plan>('/admin/store/plans', body),
  updatePlan: (planId: string, body: Partial<Plan>) => http.patch<Plan>(`/admin/store/plans/${id(planId)}`, body),
  setPrices: (planId: string, prices: { period: BillingPeriod; pricePaise: number; active?: boolean }[]) => http.put<Plan>(`/admin/store/plans/${id(planId)}/prices`, prices),
  packs: () => http.get<GemPack[] | ListResponse<GemPack>>('/admin/store/packs'),
  createPack: (body: Partial<GemPack>) => http.post<GemPack>('/admin/store/packs', body),
  updatePack: (packId: string, body: Partial<GemPack>) => http.patch<GemPack>(`/admin/store/packs/${id(packId)}`, body),
  coupons: () => http.get<Coupon[] | ListResponse<Coupon>>('/admin/store/coupons'),
  createCoupon: (body: Partial<Coupon>) => http.post<Coupon>('/admin/store/coupons', body),
  updateCoupon: (couponId: string, body: Partial<Coupon>) => http.patch<Coupon>(`/admin/store/coupons/${id(couponId)}`, body),
  offers: () => http.get<Offer[] | ListResponse<Offer>>('/admin/store/offers'),
  boostProducts: () => http.get<BoostProduct[]>('/admin/store/boost-products'),
  updateBoostProduct: (kind: BoostKind, body: Partial<BoostProduct>) => http.put<BoostProduct>(`/admin/store/boost-products/${id(kind)}`, body),
  orders: (q: Q = {}) => http.get<ListResponse<StoreOrder>>('/admin/store/orders', q),
  refund: (orderId: string, body: { reason: string; amountPaise?: number; force?: boolean }) => http.post<StoreOrder>(`/admin/store/orders/${id(orderId)}/refund`, body),
  grantGems: (body: { subjectType: 'user' | 'brand'; subjectId: string; amount: number; reason: string; promo: true }) => http.post<unknown>('/admin/store/gems/grant', body),
  subscriptions: (q: Q = {}) => http.get<ListResponse<Subscription & { subjectName?: string }>>('/admin/store/subscriptions', q),
  revenue: (range: '30d' | '90d' | '12m' = '30d') => http.get<RevenueReport>('/admin/revenue', { range }),
};

export function listOf<T>(r: T[] | ListResponse<T> | undefined): T[] {
  if (!r) return [];
  return Array.isArray(r) ? r : r.data;
}
