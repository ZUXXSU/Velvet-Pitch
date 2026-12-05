'use client';

import { ApiError, configureApiClient } from '@velvet/api-client';
import { I18nProvider, readStoredLocale } from '@velvet/i18n';
import { MotionRoot, Toaster } from '@velvet/ui';
import { AuthProvider } from '@velvet/web-auth';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { paywallFromError, showPaywall } from '@/features/growth/paywall-host';
import { useState, type ReactNode } from 'react';

configureApiClient({ baseUrl: '/v1', getLocale: () => readStoredLocale() });

function openPaywall(error: unknown) {
  const p = paywallFromError(error);
  if (p) showPaywall(p);
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, error) => {
          if (error instanceof ApiError && error.status > 0 && error.status < 500) return false;
          return count < 2;
        },
      },
      mutations: { retry: false },
    },
    mutationCache: new MutationCache({ onError: openPaywall }),
    queryCache: new QueryCache({ onError: openPaywall }),
  });
}

const BRAND_PUBLIC_PATHS = ['/', '/legal', '/signup', '/forgot', '/reset', '/verify-otp', '/mfa', '/invite', '/p', '/pricing', '/welcome'] as const;

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} themes={['light', 'dark']} storageKey="velvet-theme-mode" disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <NuqsAdapter>
            <AuthProvider allowedKinds={['brand_member', 'creator']} loginPath="/login/" publicPaths={BRAND_PUBLIC_PATHS}>
              {children}
              <Toaster />
              <MotionRoot />
            </AuthProvider>
          </NuqsAdapter>
        </I18nProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
