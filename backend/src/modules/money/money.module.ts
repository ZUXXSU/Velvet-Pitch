import { Module } from '@nestjs/common';
import { MONEY_CONFIG, loadMoneyConfig } from './money.config.js';
import { AdminIntegrationsController, AdminMoneyController } from './admin-money.controllers.js';
import { CreatorMoneyController } from './creator-money.controller.js';
import { DiscrepancyService } from './discrepancy/discrepancy.service.js';
import { DocumentsService } from './documents/documents.service.js';
import { PdfRendererService } from './documents/pdf-renderer.service.js';
import { ExportsController } from './exports/exports.controller.js';
import { ExportsService } from './exports/exports.service.js';
import { FeeRulesService } from './fee-rules/fee-rules.service.js';
import { IntegrationSettingsService } from './integrations/integration-settings.service.js';
import { ProviderRouter } from './integrations/provider-router.js';
import { InvoicesService } from './invoices/invoices.service.js';
import { KycService } from './kyc/kyc.service.js';
import { MoneyJobsRegistrar } from './money-jobs.registrar.js';
import { AdminBillingController, BrandBillingController, PaymentsConfigController } from './payments/payments.controllers.js';
import { PaymentsService } from './payments/payments.service.js';
import { PayoutsService } from './payouts/payouts.service.js';
import { CashfreePayoutsProvider } from './providers/cashfree-payouts.provider.js';
import { CashfreePgGateway } from './providers/cashfree-pg.gateway.js';
import { CashfreeSecureIdProvider } from './providers/cashfree-secure-id.provider.js';
import { IdfyProvider } from './providers/idfy.provider.js';
import { RazorpayGateway } from './providers/razorpay.gateway.js';
import { RazorpayxPayouts } from './providers/razorpayx.payouts.js';
import { SignzyProvider } from './providers/signzy.provider.js';
import { MoneyNotifier } from './shared/money-notifier.service.js';
import { DigilockerCallbackController, WebhooksController } from './webhooks/webhooks.controller.js';
import { WebhooksService } from './webhooks/webhooks.service.js';

@Module({
  controllers: [
    PaymentsConfigController,
    BrandBillingController,
    AdminBillingController,
    AdminMoneyController,
    AdminIntegrationsController,
    CreatorMoneyController,
    ExportsController,
    WebhooksController,
    DigilockerCallbackController,
  ],
  providers: [
    { provide: MONEY_CONFIG, useFactory: () => loadMoneyConfig() },
    RazorpayGateway,
    RazorpayxPayouts,
    CashfreePgGateway,
    CashfreePayoutsProvider,
    CashfreeSecureIdProvider,
    SignzyProvider,
    IdfyProvider,
    IntegrationSettingsService,
    ProviderRouter,
    MoneyNotifier,
    PdfRendererService,
    DocumentsService,
    FeeRulesService,
    InvoicesService,
    PaymentsService,
    PayoutsService,
    DiscrepancyService,
    KycService,
    ExportsService,
    WebhooksService,
    MoneyJobsRegistrar,
  ],
  exports: [
    MONEY_CONFIG,
    PaymentsService,
    PayoutsService,
    InvoicesService,
    FeeRulesService,
    DiscrepancyService,
    KycService,
    DocumentsService,
    PdfRendererService,
    ExportsService,
    IntegrationSettingsService,
    ProviderRouter,
  ],
})
export class MoneyModule {}
