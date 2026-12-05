import { Module } from '@nestjs/common';
import { MarketplaceModule } from '../marketplace/marketplace.module.js';
import { MoneyModule } from '../money/money.module.js';
import { CommerceModule } from '../money/commerce/commerce.module.js';
import { BrandToolsController } from './brandtools.controller.js';
import { AgencyService } from './agency.service.js';
import { RoiService } from './roi.service.js';
import { TemplatesService } from './templates.service.js';

@Module({
  imports: [MarketplaceModule, MoneyModule, CommerceModule],
  controllers: [BrandToolsController],
  providers: [TemplatesService, RoiService, AgencyService],
})
export class BrandToolsModule {}
