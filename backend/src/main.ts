import 'reflect-metadata';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Logger as NestLogger, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import fastifyCookie from '@fastify/cookie';
import fastifyHelmet from '@fastify/helmet';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { ConfigService } from './config/config.service.js';
import { CspBuilder } from './web/csp.js';
import { StaticWeb } from './web/static-web.js';
import { APP_NAME } from './common/app-name.js';

const EMIT_OPENAPI = process.argv.includes('--emit-openapi');
const RAW_BODY_PREFIXES = ['/v1/webhooks/'];

export function buildOpenApi(app: NestFastifyApplication, config: ConfigService): OpenAPIObject {
  const doc = new DocumentBuilder()
    .setTitle(`${APP_NAME} API`)
    .setDescription(`Managed influencer marketplace API (creators, brands, ${APP_NAME} admin). Money is integer paise; IDs are UUIDs.`)
    .setVersion('1.0.0')
    .addServer(config.get('PUBLIC_API_URL'))
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer')
    .addCookieAuth('__Host-velvet_at', { type: 'apiKey', in: 'cookie', name: '__Host-velvet_at' }, 'cookie')
    .addSecurityRequirements('bearer')
    .build();
  return cleanupOpenApiDoc(SwaggerModule.createDocument(app, doc, { deepScanRoutes: true }));
}

function writeOpenApi(doc: OpenAPIObject): string {
  const dir = path.resolve(import.meta.dirname, '..', 'openapi');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'openapi.json');
  writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`);
  return file;
}

export async function createApp(config: ConfigService = ConfigService.fromEnv()): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({
    trustProxy: true,
    bodyLimit: 2 * 1024 * 1024,
    requestIdHeader: 'x-request-id',
    routerOptions: { ignoreTrailingSlash: true, maxParamLength: 300 },
  });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    rawBody: true,
    bufferLogs: true,
    abortOnError: false,
  });
  app.useLogger(app.get(Logger));
  app.flushLogs();
  app.enableShutdownHooks();

  const fastify = app.getHttpAdapter().getInstance();
  await app.register(fastifyCookie as never);
  await app.register(fastifyHelmet as never, {
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    hsts: config.isProd ? { maxAge: 63_072_000, includeSubDomains: true, preload: true } : false,
  });
  fastify.addHook('onSend', async (req, reply, payload) => {
    if (!reply.hasHeader('content-security-policy')) {
      reply.header('Content-Security-Policy', req.url.startsWith('/docs') ? CspBuilder.docs() : CspBuilder.api());
    }
    if (req.url.startsWith('/v1/') && !reply.hasHeader('cache-control')) reply.header('Cache-Control', 'no-store');
    return payload;
  });
  fastify.addHook('preValidation', async (req) => {
    const raw = (req as { rawBody?: Buffer }).rawBody;
    if (raw && !RAW_BODY_PREFIXES.some((p) => req.url.startsWith(p))) delete (req as { rawBody?: Buffer }).rawBody;
  });

  const origins = config.allowedOrigins;
  app.enableCors({
    origin: (origin, cb) => cb(null, !origin || origins.includes(origin)),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Client', 'X-CSRF', 'X-Device-Id', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Idempotent-Replayed', 'Retry-After'],
    maxAge: 600,
  });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  return app;
}

async function bootstrap(): Promise<void> {
  const config = ConfigService.fromEnv();
  const app = await createApp(config);
  const fastify = app.getHttpAdapter().getInstance();

  const doc = buildOpenApi(app, config);
  if (EMIT_OPENAPI) {
    const file = writeOpenApi(doc);
    new NestLogger('OpenAPI').log(`Wrote ${file}`);
    await app.close();
    return;
  }
  if (config.get('SWAGGER_ENABLED')) {
    SwaggerModule.setup('docs', app, doc, { jsonDocumentUrl: 'docs/openapi.json', swaggerOptions: { persistAuthorization: true } });
    if (!config.isProd) {
      try {
        writeOpenApi(doc);
      } catch (err) {
        new NestLogger('OpenAPI').warn(`Could not write openapi.json: ${(err as Error).message}`);
      }
    }
  }

  await new StaticWeb(config).register(fastify as never);

  await app.listen({ port: config.get('PORT'), host: '0.0.0.0' });
  new NestLogger('Bootstrap').log(`${APP_NAME} API listening on :${config.get('PORT')} (${config.get('APP_ENV')}, ${config.get('CLOUD_PROVIDER')})`);
}

const isEntry = process.argv[1] ? import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href : false;
if (isEntry) {
  bootstrap().catch((err: unknown) => {
    console.error('Fatal bootstrap error', err);
    process.exit(1);
  });
}
