import { Controller, Delete, Get, Headers, HttpCode, Param, Post, Query, Redirect, UseGuards } from '@nestjs/common';
import { Public } from '../../../common/decorators/public.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { KindsGuard } from '../../../common/guards/kinds.guard.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { assertPlatform, SocialService, type SocialAccountDto } from './social.service.js';

@Controller()
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get('creator/socials')
  @Kinds('creator')
  @UseGuards(KindsGuard)
  list(@CurrentUser() user: AuthUser): Promise<SocialAccountDto[]> {
    return this.social.list(user.creatorId);
  }

  @Post('creator/socials/:platform/connect')
  @HttpCode(200)
  @Kinds('creator')
  @UseGuards(KindsGuard)
  connect(
    @CurrentUser() user: AuthUser,
    @Param('platform') platform: string,
    @Headers('x-client') xClient?: string,
  ): { authUrl: string } {
    return this.social.connect(user.creatorId, user.userId, assertPlatform(platform), xClient === 'web' ? 'web' : 'app');
  }

  @Delete('creator/socials/:platform')
  @Kinds('creator')
  @UseGuards(KindsGuard)
  disconnect(@CurrentUser() user: AuthUser, @Param('platform') platform: string): Promise<{ ok: true }> {
    return this.social.disconnect(user.creatorId, assertPlatform(platform));
  }

  @Public()
  @Get('social/:platform/callback')
  @Redirect()
  async callback(
    @Param('platform') platform: string,
    @Query() query: Record<string, string | undefined>,
  ): Promise<{ url: string; statusCode: number }> {
    const url = await this.social.handleCallback(assertPlatform(platform), {
      code: query['code'],
      state: query['state'],
      error: query['error'],
      error_reason: query['error_reason'],
      error_description: query['error_description'],
    });
    return { url, statusCode: 302 };
  }
}
