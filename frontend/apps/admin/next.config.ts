import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';
const apiDevOrigin = process.env.API_DEV_ORIGIN ?? 'http://localhost:8080';

const nextConfig: NextConfig = {
  output: 'export',
  basePath: '/admin',
  trailingSlash: true,
  images: { unoptimized: true, remotePatterns: [{ protocol: 'https', hostname: '**' }, { protocol: 'http', hostname: 'localhost' }] },
  reactStrictMode: true,
  transpilePackages: ['@velvet/ui', '@velvet/theme', '@velvet/api-client', '@velvet/web-auth', '@velvet/i18n'],
  env: {
    NEXT_PUBLIC_BASE_PATH: '/admin',
  },
  ...(isDev
    ? {
        skipTrailingSlashRedirect: true,
        async rewrites() {
          return [{ source: '/v1/:path*', destination: `${apiDevOrigin}/v1/:path*`, basePath: false as const }];
        },
      }
    : {}),
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
});
