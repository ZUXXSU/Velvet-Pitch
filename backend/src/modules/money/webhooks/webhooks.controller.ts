import { Controller, Get, Headers, HttpCode, Inject, Param, Post, Query, Redirect } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator.js';
import { RawBody } from '../../../common/decorators/raw-body.decorator.js';
import { AppError } from '../../../common/errors.js';
import { MONEY_CONFIG, type MoneyConfig } from '../money.config.js';
import { KycService } from '../kyc/kyc.service.js';
import { WebhooksService } from './webhooks.service.js';

type Hdrs = Record<string, string | string[] | undefined>;
const KYC_VENDORS = new Set(['cashfree', 'signzy', 'idfy']);

@ApiExcludeController()
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post('razorpay')
  @HttpCode(200)
  razorpay(@RawBody() raw: Buffer, @Headers() headers: Hdrs) {
    return this.webhooks.receive('razorpay', raw, headers);
  }

  @Post('razorpayx')
  @HttpCode(200)
  razorpayx(@RawBody() raw: Buffer, @Headers() headers: Hdrs) {
    return this.webhooks.receive('razorpayx', raw, headers);
  }

  @Post('cashfree')
  @HttpCode(200)
  cashfree(@RawBody() raw: Buffer, @Headers() headers: Hdrs) {
    return this.webhooks.receive('cashfree', raw, headers);
  }

  @Post('cashfree-payouts')
  @HttpCode(200)
  cashfreePayouts(@RawBody() raw: Buffer, @Headers() headers: Hdrs) {
    return this.webhooks.receive('cashfree_payouts', raw, headers);
  }

  @Post('kyc/:provider')
  @HttpCode(200)
  kyc(@Param('provider') provider: string, @RawBody() raw: Buffer, @Headers() headers: Hdrs) {
    if (!KYC_VENDORS.has(provider)) throw new AppError('NOT_FOUND', 'Unknown KYC provider', 404);
    return this.webhooks.receive(`kyc:${provider}`, raw, headers);
  }
}

@ApiExcludeController()
@Public()
@Controller('kyc/digilocker')
export class DigilockerCallbackController {
  constructor(
    private readonly kyc: KycService,
    @Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig,
  ) {}

  @Get('callback')
  @Redirect()
  async callback(@Query('state') state?: string) {
    const web = (this.cfg.publicWebUrl ?? '').replace(/\/$/, '');
    if (!state || state.length > 100) return { url: `${web}/kyc/?digilocker=failed`, statusCode: 302 };
    const result = await this.kyc.completeDigilocker({ state }).catch(() => ({ status: 'failed' as const }));
    return { url: `${web}/kyc/?digilocker=${result.status}`, statusCode: 302 };
  }
}
