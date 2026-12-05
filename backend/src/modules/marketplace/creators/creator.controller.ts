import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  blockBrandBodySchema,
  creatorProfileUpdateBodySchema,
  creatorSettingsUpdateBodySchema,
  portfolioItemCreateBodySchema,
  portfolioItemUpdateBodySchema,
  type BlockBrandBody,
  type CreatorProfileUpdateBody,
  type CreatorSettingsUpdateBody,
  type PortfolioItemCreateBody,
  type PortfolioItemUpdateBody,
} from '@velvet/shared';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodBody } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { PortfolioService } from '../portfolio/portfolio.service.js';
import { CreatorsService } from './creators.service.js';

@ApiTags('creator')
@Kinds('creator')
@Controller('creator')
export class CreatorController {
  constructor(
    private readonly creators: CreatorsService,
    private readonly portfolio: PortfolioService,
  ) {}

  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.creators.getProfile(user);
  }

  @Patch('profile')
  updateProfile(@CurrentUser() user: AuthUser, @Body(ZodBody(creatorProfileUpdateBodySchema)) body: CreatorProfileUpdateBody) {
    return this.creators.updateProfile(user, body);
  }

  @Get('settings')
  settings(@CurrentUser() user: AuthUser) {
    return this.creators.getSettings(user);
  }

  @Put('settings')
  updateSettings(@CurrentUser() user: AuthUser, @Body(ZodBody(creatorSettingsUpdateBodySchema)) body: CreatorSettingsUpdateBody) {
    return this.creators.updateSettings(user, body);
  }

  @Get('blocked-brands')
  blockedBrands(@CurrentUser() user: AuthUser) {
    return this.creators.listBlockedBrands(user);
  }

  @Post('blocked-brands')
  @HttpCode(200)
  blockBrand(@CurrentUser() user: AuthUser, @Body(ZodBody(blockBrandBodySchema)) body: BlockBrandBody) {
    return this.creators.blockBrand(user, body);
  }

  @Delete('blocked-brands/:brandId')
  unblockBrand(@CurrentUser() user: AuthUser, @Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.creators.unblockBrand(user, brandId);
  }

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.creators.dashboard(user);
  }

  @Get('credits')
  credits(@CurrentUser() user: AuthUser) {
    return this.creators.getCredits(user);
  }

  @Get('portfolio')
  listPortfolio(@CurrentUser() user: AuthUser) {
    return this.portfolio.listMine(user);
  }

  @Post('portfolio')
  createPortfolio(@CurrentUser() user: AuthUser, @Body(ZodBody(portfolioItemCreateBodySchema)) body: PortfolioItemCreateBody) {
    return this.portfolio.create(user, body);
  }

  @Patch('portfolio/:id')
  updatePortfolio(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(ZodBody(portfolioItemUpdateBodySchema)) body: PortfolioItemUpdateBody,
  ) {
    return this.portfolio.update(user, id, body);
  }

  @Delete('portfolio/:id')
  deletePortfolio(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.portfolio.remove(user, id);
  }
}

@ApiTags('creator')
@Controller('portfolio-templates')
export class PortfolioTemplatesController {
  constructor(private readonly portfolio: PortfolioService) {}

  @Get()
  templates() {
    return this.portfolio.templates();
  }
}
