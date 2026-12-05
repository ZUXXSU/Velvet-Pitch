import { Controller, Get, Header, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { jobSchema } from '@velvet/shared';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Serialize } from '../../../common/decorators/serialize.decorator.js';
import { UuidParam } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { JobsService } from './jobs.service.js';

@ApiTags('jobs')
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @Serialize(jobSchema)
  get(@Param('id', UuidParam()) id: string, @CurrentUser() user: AuthUser) {
    return this.jobs.get(id, user);
  }
}
