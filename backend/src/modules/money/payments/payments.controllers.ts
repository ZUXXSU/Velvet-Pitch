import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { RequireStepUp } from '../../../common/decorators/step-up.decorator.js';
import { KindsGuard } from '../../../common/guards/kinds.guard.js';
import { PermissionsGuard } from '../../../common/guards/permissions.guard.js';
import { StepUpGuard } from '../../../common/guards/step-up.guard.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { UuidParam, ZodBody, ZodQuery } from '../../../common/zod.js';
import { requireBrand } from '../dto/mappers.js';
import {
  adminCreateInvoiceSchema,
  adminCreditNoteSchema,
  invoiceListQuerySchema,
  paymentLinkSchema,
  paymentVerifySchema,
  type InvoiceListQuery,
  type PaymentVerifyInput,
} from '../dto/schemas.js';
import { DocumentsService } from '../documents/documents.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('payments')
@Controller('payments')
export class PaymentsConfigController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Get('config')
  config() {
    return this.payments.publicConfig();
  }
}

@ApiTags('brand-billing')
@Controller('brand')
@Kinds('brand_member')
@UseGuards(KindsGuard, PermissionsGuard)
@RequirePermissions('billing.read')
export class BrandBillingController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly invoices: InvoicesService,
  ) {}

  @Get('billing/summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.payments.billingSummary(requireBrand(user));
  }

  @Get('invoices')
  list(@CurrentUser() user: AuthUser, @Query(ZodQuery(invoiceListQuerySchema)) q: InvoiceListQuery) {
    return this.invoices.listForBrand(requireBrand(user), q);
  }

  @Post('invoices/:id/pay')
  @HttpCode(200)
  pay(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string) {
    return this.payments.payInvoice(user, id);
  }

  @Post('payments/verify')
  @HttpCode(200)
  verify(@CurrentUser() user: AuthUser, @Body(ZodBody(paymentVerifySchema)) body: PaymentVerifyInput) {
    return this.payments.verify(user, body);
  }
}

@ApiTags('admin-billing')
@Controller('admin')
@Kinds('admin')
@UseGuards(KindsGuard, PermissionsGuard, StepUpGuard)
export class AdminBillingController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly invoices: InvoicesService,
    private readonly documents: DocumentsService,
  ) {}

  @Get('invoices')
  @RequirePermissions('invoice.read')
  list(@Query(ZodQuery(invoiceListQuerySchema)) q: InvoiceListQuery) {
    return this.invoices.listAdmin(q);
  }

  @Post('invoices')
  @RequirePermissions('invoice.manage')
  create(@CurrentUser() user: AuthUser, @Body(ZodBody(adminCreateInvoiceSchema)) body: z.infer<typeof adminCreateInvoiceSchema>) {
    return this.invoices.generateCampaignInvoice(body.campaignId, user.userId, { dueDays: body.dueDays, notes: body.notes });
  }

  @Post('invoices/:id/void')
  @HttpCode(200)
  @RequirePermissions('invoice.manage')
  void(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string, @Body(ZodBody(z.object({ reason: z.string().max(500).optional() }).strict())) body: { reason?: string }) {
    return this.invoices.voidInvoice(id, user.userId, body.reason);
  }

  @Post('invoices/:id/credit-notes')
  @RequirePermissions('invoice.manage')
  creditNote(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string, @Body(ZodBody(adminCreditNoteSchema)) body: z.infer<typeof adminCreditNoteSchema>) {
    return this.invoices.adminCreditNote(id, body, user.userId);
  }

  @Post('invoices/:id/pdf')
  @RequirePermissions('invoice.read')
  pdf(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string) {
    return this.documents.request('invoice', user.userId, { invoiceId: id });
  }

  @Post('brands/:brandId/payment-links')
  @RequirePermissions('invoice.manage')
  paymentLink(@CurrentUser() user: AuthUser, @Param('brandId', UuidParam()) brandId: string, @Body(ZodBody(paymentLinkSchema)) body: z.infer<typeof paymentLinkSchema>) {
    return this.payments.createPaymentLink(brandId, body, user.userId);
  }

  @Post('brands/:brandId/virtual-account')
  @RequirePermissions('invoice.manage')
  virtualAccount(@CurrentUser() user: AuthUser, @Param('brandId', UuidParam()) brandId: string) {
    return this.payments.ensureVirtualAccount(brandId, user.userId);
  }

  @Get('brands/:brandId/billing')
  @RequirePermissions('invoice.read')
  brandBilling(@Param('brandId', UuidParam()) brandId: string) {
    return this.payments.billingSummary(brandId);
  }

  @Post('penalties/:id/refund')
  @HttpCode(200)
  @RequirePermissions('discrepancy.manage', 'invoice.manage')
  @RequireStepUp()
  refundPenalty(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string) {
    return this.payments.refundPenalty(id, user.userId);
  }
}
