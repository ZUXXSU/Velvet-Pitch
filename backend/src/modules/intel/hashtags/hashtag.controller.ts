import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { KindsGuard } from '../../../common/guards/kinds.guard.js';
import { PermissionsGuard } from '../../../common/guards/permissions.guard.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { parseInput } from '../lib/validate.js';
import { HashtagService, type HashtagResearchResult, type HashtagsDto } from './hashtag.service.js';

const researchSchema = z.object({ tag: z.string().trim().min(1).max(100) });
const houseAccountSchema = z.object({
  label: z.string().trim().min(1).max(100),
  igUserId: z.string().trim().regex(/^\d{5,30}$/),
  username: z.string().trim().min(1).max(100),
  accessToken: z.string().min(20).max(4096),
  tokenExpiresAt: z.string().datetime().nullable().optional(),
});

@Controller('creator/hashtags')
@Kinds('creator')
@UseGuards(KindsGuard)
export class CreatorHashtagController {
  constructor(private readonly hashtags: HashtagService) {}

  @Get()
  get(@CurrentUser() user: AuthUser): Promise<HashtagsDto> {
    return this.hashtags.creatorHashtags(user.creatorId);
  }
}

@Controller('admin/intel')
@Kinds('admin')
@UseGuards(KindsGuard, PermissionsGuard)
export class AdminHashtagController {
  constructor(private readonly hashtags: HashtagService) {}

  @Get('hashtags/budget')
  @RequirePermissions('report.read')
  budget(): ReturnType<HashtagService['budget']> {
    return this.hashtags.budget();
  }

  @Post('hashtags/search')
  @HttpCode(200)
  @RequirePermissions('report.read')
  research(@Body() body: unknown, @CurrentUser() user: AuthUser): Promise<HashtagResearchResult> {
    const { tag } = parseInput(researchSchema, body);
    return this.hashtags.research(tag, user.userId);
  }

  @Post('house-accounts')
  @RequirePermissions('role.manage')
  addHouseAccount(@Body() body: unknown): ReturnType<HashtagService['addHouseAccount']> {
    const input = parseInput(houseAccountSchema, body);
    return this.hashtags.addHouseAccount(input);
  }
}
