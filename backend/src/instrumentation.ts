import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';

const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim();
const appInsights = process.env.APPLICATIONINSIGHTS_CONNECTION_STRING?.trim();
const sentryDsn = process.env.SENTRY_DSN?.trim();
const serviceName = process.env.OTEL_SERVICE_NAME?.trim() || (process.argv.some((a) => a.includes('worker')) ? 'velvet-worker' : 'velvet-api');
const environment = process.env.APP_ENV ?? 'dev';

const instrumentations = [
  getNodeAutoInstrumentations({
    '@opentelemetry/instrumentation-fs': { enabled: false },
    '@opentelemetry/instrumentation-dns': { enabled: false },
    '@opentelemetry/instrumentation-net': { enabled: false },
    '@opentelemetry/instrumentation-http': {
      ignoreIncomingRequestHook: (req) => Boolean(req.url?.startsWith('/health') || req.url?.includes('/_next/static/')),
    },
  }),
];

let shutdown: (() => Promise<void>) | null = null;

if (appInsights) {
  const { useAzureMonitor, shutdownAzureMonitor } = await import('@azure/monitor-opentelemetry');
  useAzureMonitor({
    azureMonitorExporterOptions: { connectionString: appInsights },
    resource: resourceFromAttributes({ [ATTR_SERVICE_NAME]: serviceName, 'deployment.environment': environment }),
    instrumentationOptions: { http: { enabled: true }, postgreSql: { enabled: true }, redis4: { enabled: true } },
  });
  shutdown = () => shutdownAzureMonitor();
} else if (endpoint) {
  const base = endpoint.replace(/\/$/, '');
  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
      [ATTR_SERVICE_VERSION]: process.env.npm_package_version ?? '0.1.0',
      'deployment.environment': environment,
    }),
    traceExporter: new OTLPTraceExporter({ url: `${base}/v1/traces` }),
    metricReader: new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter({ url: `${base}/v1/metrics` }), exportIntervalMillis: 60_000 }),
    instrumentations,
  });
  sdk.start();
  shutdown = () => sdk.shutdown();
}

if (sentryDsn) {
  const Sentry = await import('@sentry/node');
  Sentry.init({
    dsn: sentryDsn,
    environment,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    skipOpenTelemetrySetup: true,
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers.cookie;
        }
      }
      if (event.user) event.user = { id: event.user.id };
      return event;
    },
  });
}

if (shutdown) {
  const stop = shutdown;
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      stop().catch(() => undefined);
    });
  }
}
