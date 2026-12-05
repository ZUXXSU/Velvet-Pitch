'use client';

import { ApiError, configureApiClient } from '@velvet/api-client';
import { I18nProvider, readStoredLocale } from '@velvet/i18n';
import { MotionRoot, Toaster } from '@velvet/ui';
import { AuthProvider } from '@velvet/web-auth';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { useState, type ReactNode } from 'react';
import { loginPathWithBase } from '@/lib/routes';
import { StepUpProvider } from './step-up';

configureApiClient({ baseUrl: '/v1', getLocale: () => readStoredLocale() });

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
    mutationCache: new MutationCache(),
  });
}

const ADMIN_PUBLIC_PATHS = ['/admin/forgot', '/admin/reset', '/admin/mfa', '/admin/invite'] as const;

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} themes={['light', 'dark']} storageKey="velvet-theme-mode" disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <NuqsAdapter>
            <AuthProvider allowedKinds={['admin']} loginPath={loginPathWithBase} publicPaths={ADMIN_PUBLIC_PATHS}>
              <StepUpProvider>
                {children}
                <Toaster />
              <MotionRoot />
              </StepUpProvider>
            </AuthProvider>
          </NuqsAdapter>
        </I18nProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
