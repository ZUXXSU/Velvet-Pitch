'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../http';
import { boostsApi, growthApi, storeApi, subscriptionApi, type StoreItem } from '../endpoints/growth';
import { paymentsApi } from '../endpoints/common';
import { openProviderCheckout } from './payments';
import type { BillingPeriod, BoostInput, BoostStatus, StoreCheckout, StoreOrder } from '../types';

export function useCatalog() {
  return useQuery({ queryKey: ['store', 'catalog'], queryFn: storeApi.catalog, staleTime: 60_000 });
}
export function useWallet() {
  return useQuery({ queryKey: ['store', 'wallet'], queryFn: storeApi.wallet });
}
export function useLedger() {
  return useInfiniteQuery({
    queryKey: ['store', 'ledger'],
    queryFn: ({ pageParam }) => storeApi.ledger({ cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (l) => l.meta.nextCursor,
  });
}
export function useStoreOrders() {
  return useQuery({ queryKey: ['store', 'orders'], queryFn: () => storeApi.orders({ limit: 20 }) });
}
export function useOffers() {
  return useQuery({ queryKey: ['store', 'offers'], queryFn: storeApi.offers, staleTime: 60_000 });
}
export function useTopupCredits() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ packKey, idempotencyKey }: { packKey: string; idempotencyKey: string }) => storeApi.topupCredits(packKey, idempotencyKey),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['store'] });
      void qc.invalidateQueries({ queryKey: ['creator'] });
    },
  });
}
export function useEntitlements(enabled = true) {
  return useQuery({ queryKey: ['entitlements'], queryFn: subscriptionApi.entitlements, enabled, staleTime: 60_000 });
}
export function useSubscription() {
  return useQuery({ queryKey: ['subscription'], queryFn: subscriptionApi.current });
}
export function useValidateCoupon() {
  return useMutation({ mutationFn: ({ code, item }: { code: string; item: StoreItem }) => storeApi.validateCoupon(code, item) });
}

async function pay(checkout: StoreCheckout, description: string, qc: ReturnType<typeof useQueryClient>): Promise<StoreOrder | null> {
  if (checkout.amountPaise === 0) return null;
  const config = await qc.fetchQuery({ queryKey: ['payments', 'config'], queryFn: paymentsApi.config, staleTime: 5 * 60_000 }).catch(() => undefined);
  const r = await openProviderCheckout(checkout, description, config);
  return storeApi.verify({ orderId: checkout.orderId, provider: checkout.provider, ...r });
}

export function useBuy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ item, couponCode, description }: { item: StoreItem; couponCode?: string; description: string }) => {
      const checkout = await storeApi.checkout(item, couponCode);
      return pay(checkout, description, qc);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['store'] });
      void qc.invalidateQueries({ queryKey: ['creator', 'credits'] });
    },
  });
}

export function useSubscribe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ planKey, period, couponCode, change }: { planKey: string; period: BillingPeriod; couponCode?: string; change?: boolean }) => {
      if (change) {
        const r = await subscriptionApi.change({ planKey, period });
        if (r.checkout) await pay(r.checkout, `${planKey} ${period}`, qc);
        return r.subscription;
      }
      const checkout = await subscriptionApi.checkout({ planKey, period, couponCode });
      await pay(checkout, `${planKey} ${period}`, qc);
      return subscriptionApi.current();
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['subscription'] });
      void qc.invalidateQueries({ queryKey: ['entitlements'] });
      void qc.invalidateQueries({ queryKey: ['store'] });
    },
  });
}

export function useSubscriptionActions() {
  const qc = useQueryClient();
  const done = () => {
    void qc.invalidateQueries({ queryKey: ['subscription'] });
    void qc.invalidateQueries({ queryKey: ['entitlements'] });
  };
  return {
    cancel: useMutation({ mutationFn: (reason?: string) => subscriptionApi.cancel(reason), onSuccess: done }),
    resume: useMutation({ mutationFn: () => subscriptionApi.resume(), onSuccess: done }),
    pause: useMutation({ mutationFn: (cycles: number) => subscriptionApi.pause(cycles), onSuccess: done }),
  };
}

export function useBoostProducts() {
  return useQuery({ queryKey: ['boosts', 'products'], queryFn: boostsApi.products, staleTime: 5 * 60_000 });
}
export function useBoosts(status?: BoostStatus) {
  return useQuery({ queryKey: ['boosts', 'list', status], queryFn: async () => (await boostsApi.list(status)).data });
}
export function useBoostAnalytics(boostId: string | null | undefined) {
  return useQuery({ queryKey: ['boosts', 'analytics', boostId], queryFn: () => boostsApi.analytics(boostId as string), enabled: !!boostId, refetchInterval: 30_000 });
}
export function useCreateBoost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: BoostInput) => boostsApi.create(b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['boosts'] });
      void qc.invalidateQueries({ queryKey: ['store', 'wallet'] });
    },
  });
}
export function useCancelBoost() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (boostId: string) => boostsApi.cancel(boostId), onSuccess: () => void qc.invalidateQueries({ queryKey: ['boosts'] }) });
}

export function useReferral() {
  return useQuery({ queryKey: ['growth', 'referral'], queryFn: growthApi.referral });
}
export function useRedeemReferral() {
  return useMutation({ mutationFn: (code: string) => growthApi.redeem(code) });
}
export function useCheckIn() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: growthApi.checkIn, onSuccess: (d) => {
    qc.setQueryData(['growth', 'streak'], d);
    void qc.invalidateQueries({ queryKey: ['store', 'wallet'] });
  } });
}
export function useAchievements() {
  return useQuery({ queryKey: ['growth', 'achievements'], queryFn: growthApi.achievements });
}
export function useClaimAchievement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => growthApi.claim(key),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['growth', 'achievements'] });
      void qc.invalidateQueries({ queryKey: ['store', 'wallet'] });
    },
  });
}
export function useLeaderboard(q: { category?: string; period?: '30d' | '90d' | 'all' } = {}) {
  return useQuery({ queryKey: ['growth', 'leaderboard', q], queryFn: () => growthApi.leaderboard({ ...q, limit: 50 }) });
}

export function isPaywallError(e: unknown): e is ApiError {
  return e instanceof ApiError && e.status === 402 && e.code === 'ENTITLEMENT_REQUIRED';
}
