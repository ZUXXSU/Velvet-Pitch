import { Body, Controller, Get, Header, HttpCode, Patch, Post, Query, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser, OptionalUser } from '../../common/decorators/current-user.decorator.js';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { ZodBody, ZodQuery } from '../../common/zod.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { TelemetryService } from './telemetry.service.js';
import {
  clientErrorBodySchema,
  clientErrorQuerySchema,
  localeBodySchema,
  type ClientErrorBody,
  type ClientErrorQuery,
  type LocaleBody,
} from './platform.schemas.js';

export const APP_LINK_PATHS = ['/c/*', '/p/*', '/posts/*', '/campaigns/*', '/creator/campaigns/*', '/messages/*', '/creator/messages/*'];
export const IOS_APP_ID = 'KMB8X25NUH.com.velvetpitch.app';
export const ANDROID_PACKAGE = 'com.velvetpitch.app';

@ApiTags('platform')
@Public()
@Controller({ path: '.well-known', version: VERSION_NEUTRAL })
export class WellKnownController {
  @Get('apple-app-site-association')
  @Header('Content-Type', 'application/json')
  @Header('Cache-Control', 'public, max-age=3600')
  aasa() {
    return {
      applinks: { apps: [], details: [{ appID: IOS_APP_ID, appIDs: [IOS_APP_ID], paths: APP_LINK_PATHS, components: APP_LINK_PATHS.map((p) => ({ '/': p })) }] },
      webcredentials: { apps: [IOS_APP_ID] },
    };
  }

  @Get('assetlinks.json')
  @Header('Cache-Control', 'public, max-age=3600')
  assetlinks() {
    const fingerprints = String(process.env.ANDROID_CERT_SHA256 ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return [
      {
        relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
        target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: fingerprints },
      },
    ];
  }
}

@ApiTags('platform')
@Controller()
export class PlatformController {
  constructor(
    private readonly telemetry: TelemetryService,
    private readonly prisma: PrismaService,
  ) {}

  @Kinds('creator', 'brand_member', 'admin')
  @Get('me/locale')
  @Header('Cache-Control', 'no-store')
  async getLocale(@CurrentUser() user: AuthUser) {
    const row = await this.prisma.user.findUnique({ where: { id: user.userId }, select: { locale: true } });
    return { locale: row?.locale ?? 'en' };
  }

  @Kinds('creator', 'brand_member', 'admin')
  @Patch('me/locale')
  async setLocale(@CurrentUser() user: AuthUser, @Body(ZodBody(localeBodySchema)) body: LocaleBody) {
    await this.prisma.user.update({ where: { id: user.userId }, data: { locale: body.locale } });
    return { locale: body.locale };
  }

  @Public()
  @Post('telemetry/errors')
  @HttpCode(202)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  report(@Body(ZodBody(clientErrorBodySchema)) body: ClientErrorBody, @OptionalUser() user?: AuthUser) {
    return this.telemetry.record(body, user?.userId);
  }

  @Kinds('admin')
  @RequirePermissions('audit.read')
  @Get('admin/system/errors')
  errors(@Query(ZodQuery(clientErrorQuerySchema)) query: ClientErrorQuery) {
    return this.telemetry.list(query);
  }
}
