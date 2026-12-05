import { Body, Controller, Header, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { presignBodySchema, presignResponseSchema, type PresignBody } from '@velvet/shared';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Serialize } from '../../../common/decorators/serialize.decorator.js';
import { ZodBody } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { UploadsService } from './uploads.service.js';

@ApiTags('uploads')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post('presign')
  @Header('Cache-Control', 'no-store')
  @Serialize(presignResponseSchema)
  presign(@CurrentUser() user: AuthUser, @Body(ZodBody(presignBodySchema)) body: PresignBody) {
    return this.uploads.presign(user, body);
  }
}
