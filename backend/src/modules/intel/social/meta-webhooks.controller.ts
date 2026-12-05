import { Body, Controller, Get, HttpCode, Logger, Post, Query } from '@nestjs/common';
import { Public } from '../../../common/decorators/public.decorator.js';
import { AppError } from '../../../common/errors.js';
import { IntelConfig } from '../intel.config.js';
import { parseMetaSignedRequest, type MetaSignedRequest } from '../lib/signed.js';
import { SocialService } from './social.service.js';

function extractSignedRequest(body: unknown): string | null {
  if (typeof body === 'string') {
    const params = new URLSearchParams(body);
    return params.get('signed_request');
  }
  if (body && typeof body === 'object') {
    const v = (body as Record<string, unknown>)['signed_request'];
    return typeof v === 'string' ? v : null;
  }
  return null;
}

@Controller('webhooks/meta')
export class MetaWebhooksController {
  private readonly logger = new Logger(MetaWebhooksController.name);

  constructor(
    private readonly social: SocialService,
    private readonly config: IntelConfig,
  ) {}

  private verify(body: unknown): MetaSignedRequest {
    const sr = extractSignedRequest(body);
    if (!sr) throw new AppError('INVALID_SIGNED_REQUEST', 'signed_request missing', 400);
    const secrets = [...new Set([this.config.instagramAppSecret, this.config.metaAppSecret].filter(Boolean))];
    const parsed = parseMetaSignedRequest(sr, secrets);
    if (!parsed) throw new AppError('INVALID_SIGNED_REQUEST', 'signed_request signature invalid', 400);
    return parsed;
  }

  @Public()
  @Post('deauthorize')
  @HttpCode(200)
  async deauthorize(@Body() body: unknown): Promise<{ ok: true }> {
    const req = this.verify(body);
    const n = await this.social.metaDeauthorize(req);
    this.logger.log(`Meta deauthorize processed (${n} account(s))`);
    return { ok: true };
  }

  @Public()
  @Post('data-deletion')
  @HttpCode(200)
  async dataDeletion(@Body() body: unknown): Promise<{ url: string; confirmation_code: string }> {
    const req = this.verify(body);
    return this.social.metaDataDeletion(req);
  }

  @Public()
  @Get('data-deletion/status')
  status(@Query('code') code: string): ReturnType<SocialService['deletionStatus']> {
    if (!code || !/^[a-f0-9]{8,64}$/.test(code)) throw new AppError('VALIDATION_FAILED', 'Invalid code', 400);
    return this.social.deletionStatus(code);
  }
}
