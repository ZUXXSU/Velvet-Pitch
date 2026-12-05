import { Body, Controller, Delete, Get, Header, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { deviceRegisterBodySchema, meSchema, type DeviceRegisterBody } from '@velvet/shared';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Serialize } from '../../../common/decorators/serialize.decorator.js';
import { ZodBody } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { MeService } from './me.service.js';

const deviceRemoveBodySchema = z.object({ token: z.string().min(10).max(4096) });

@ApiTags('me')
@Controller('me')
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @Serialize(meSchema)
  get(@CurrentUser() user: AuthUser) {
    return this.me.build(user.userId, user.brandId);
  }

  @Get('session')
  @Header('Cache-Control', 'no-store')
  session(@CurrentUser() user: AuthUser) {
    return this.me.session(user.userId, user.brandId);
  }

  @Post('devices')
  @HttpCode(200)
  registerDevice(@CurrentUser() user: AuthUser, @Body(ZodBody(deviceRegisterBodySchema)) body: DeviceRegisterBody) {
    return this.me.registerDevice(user, body);
  }

  @Delete('devices')
  @HttpCode(200)
  removeDevice(@CurrentUser() user: AuthUser, @Body(ZodBody(deviceRemoveBodySchema)) body: { token: string }) {
    return this.me.removeDevice(user, body.token);
  }
}
