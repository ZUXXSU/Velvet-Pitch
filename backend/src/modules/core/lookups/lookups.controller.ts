import { Controller, Get, Header } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { lookupsSchema } from '@velvet/shared';
import { Public } from '../../../common/decorators/public.decorator.js';
import { Serialize } from '../../../common/decorators/serialize.decorator.js';
import { LookupsService } from './lookups.service.js';

@ApiTags('meta')
@Controller('meta')
export class LookupsController {
  constructor(private readonly lookups: LookupsService) {}

  @Public()
  @Get('lookups')
  @Header('Cache-Control', 'public, max-age=300')
  @Serialize(lookupsSchema)
  get() {
    return this.lookups.get();
  }
}
