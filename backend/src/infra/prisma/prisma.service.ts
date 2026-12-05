import { Injectable, Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { ConfigService } from '../../config/config.service.js';
import { CryptoService } from '../crypto/crypto.service.js';
import { createEncryptionExtension } from './encryption.extension.js';

export function createBasePrismaClient(config: ConfigService, options: { omit?: Prisma.GlobalOmitConfig } = {}) {
  const adapter = new PrismaPg({ connectionString: config.get('DATABASE_URL') });
  return new PrismaClient({
    adapter,
    log: config.isDev ? [{ emit: 'event', level: 'warn' }, { emit: 'event', level: 'error' }] : [{ emit: 'event', level: 'error' }],
    transactionOptions: { maxWait: 5_000, timeout: 15_000 },
    ...options,
  });
}

function buildClient(config: ConfigService, crypto: CryptoService) {
  const logger = new Logger('Prisma');
  const base = createBasePrismaClient(config);
  (base as unknown as { $on: (e: string, cb: (ev: { message: string }) => void) => void }).$on('error', (e) => logger.error(e.message));
  (base as unknown as { $on: (e: string, cb: (ev: { message: string }) => void) => void }).$on('warn', (e) => logger.warn(e.message));
  return base.$extends(createEncryptionExtension(crypto)).$extends({
    name: 'velvet-lifecycle',
    client: {
      async onModuleDestroy() {
        await base.$disconnect();
      },
    },
  });
}

export type PrismaServiceClient = ReturnType<typeof buildClient>;
export type PrismaTx = Parameters<Parameters<PrismaServiceClient['$transaction']>[0]>[0];

export interface PrismaService extends PrismaServiceClient {}

@Injectable()
export class PrismaService {
  constructor(config: ConfigService, crypto: CryptoService) {
    return buildClient(config, crypto) as unknown as PrismaService;
  }
}
