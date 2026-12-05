import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../common/decorators/public.decorator.js';
import { OptionalUser } from '../../../common/decorators/current-user.decorator.js';
import { ZodQuery } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { cursorQuerySchema, type CursorQuery } from '../pages/pages.schemas.js';
import { PublicService } from './public.service.js';

const PublicThrottle = () => Throttle({ default: { limit: 60, ttl: 60_000 } });

@ApiTags('public')
@Controller('creators/public')
export class PublicCreatorsController {
  constructor(private readonly svc: PublicService) {}

  @Public()
  @PublicThrottle()
  @Get(':handle')
  profile(@OptionalUser() user: AuthUser | undefined, @Param('handle') handle: string) {
    return this.svc.profile(user, handle);
  }

  @Public()
  @PublicThrottle()
  @Get(':handle/reviews')
  reviews(@Param('handle') handle: string, @Query(ZodQuery(cursorQuerySchema)) query: CursorQuery) {
    return this.svc.reviewsFor(handle, query);
  }
}

@ApiTags('public')
@Controller('share')
export class ShareController {
  constructor(private readonly svc: PublicService) {}

  @Public()
  @PublicThrottle()
  @Get(':kind/:id')
  share(@Param('kind') kind: string, @Param('id') id: string) {
    return this.svc.share(kind, id);
  }
}
