import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { ConfigService } from '../../config/config.service.js';

export const newToken = (): string => randomBytes(18).toString('base64url');

@Injectable()
export class ToolSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  webBase(): string {
    return (process.env.WEB_BASE_URL?.trim() || this.config.get('PUBLIC_WEB_URL')).replace(/\/+$/, '');
  }

  apiBase(): string {
    return this.config.get('PUBLIC_API_URL').replace(/\/+$/, '');
  }

  async get(creatorId: string) {
    return this.prisma.creatorToolSettings.upsert({
      where: { creatorId },
      create: { creatorId, icsToken: newToken(), mediaKitToken: newToken() },
      update: {},
    });
  }
}
