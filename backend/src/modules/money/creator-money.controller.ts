import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Kinds } from '../../common/decorators/roles.decorator.js';
import { KindsGuard } from '../../common/guards/kinds.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { AppError } from '../../common/errors.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { UuidParam, ZodBody, ZodParam, ZodQuery } from '../../common/zod.js';
import { requireCreator } from './dto/mappers.js';
import {
  creatorInvoiceCreateSchema,
  invoiceListQuerySchema,
  kycBankSchema,
  kycDocTypeSchema,
  kycDocumentSchema,
  kycGstSchema,
  kycPanSchema,
  portfolioExportSchema,
  rateCardSchema,
  type CreatorInvoiceCreateInput,
  type InvoiceListQuery,
  type RateCardInput,
} from './dto/schemas.js';
import { DocumentsService, resolvePortfolioTemplate } from './documents/documents.service.js';
import { InvoicesService } from './invoices/invoices.service.js';
import { KycService } from './kyc/kyc.service.js';
import { PayoutsService } from './payouts/payouts.service.js';

@ApiTags('creator-money')
@Controller('creator')
@Kinds('creator')
@UseGuards(KindsGuard)
export class CreatorMoneyController {
  constructor(
    private readonly kyc: KycService,
    private readonly payouts: PayoutsService,
    private readonly invoices: InvoicesService,
    private readonly documents: DocumentsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('kyc')
  kycOverview(@CurrentUser() user: AuthUser) {
    return this.kyc.overview(requireCreator(user));
  }

  @Put('kyc/pan')
  pan(@CurrentUser() user: AuthUser, @Body(ZodBody(kycPanSchema)) body: z.infer<typeof kycPanSchema>) {
    return this.kyc.setPan(requireCreator(user), user.userId, body);
  }

  @Post('kyc/aadhaar/digilocker')
  @HttpCode(200)
  digilocker(@CurrentUser() user: AuthUser) {
    return this.kyc.startDigilocker(requireCreator(user), user.userId);
  }

  @Put('kyc/documents/:type')
  document(
    @CurrentUser() user: AuthUser,
    @Param('type', ZodParam(kycDocTypeSchema)) type: z.infer<typeof kycDocTypeSchema>,
    @Body(ZodBody(kycDocumentSchema)) body: z.infer<typeof kycDocumentSchema>,
  ) {
    return this.kyc.putDocument(requireCreator(user), user.userId, type, body.key);
  }

  @Put('kyc/bank')
  bank(@CurrentUser() user: AuthUser, @Body(ZodBody(kycBankSchema)) body: z.infer<typeof kycBankSchema>) {
    return this.kyc.setBank(requireCreator(user), user.userId, body);
  }

  @Put('kyc/gst')
  gst(@CurrentUser() user: AuthUser, @Body(ZodBody(kycGstSchema)) body: z.infer<typeof kycGstSchema>) {
    return this.kyc.setGst(requireCreator(user), user.userId, body);
  }

  @Post('kyc/submit')
  @HttpCode(200)
  submit(@CurrentUser() user: AuthUser) {
    return this.kyc.submit(requireCreator(user), user.userId);
  }

  @Get('payouts')
  listPayouts(@CurrentUser() user: AuthUser) {
    return this.payouts.creatorPayouts(requireCreator(user));
  }

  @Get('invoices')
  listInvoices(@CurrentUser() user: AuthUser, @Query(ZodQuery(invoiceListQuerySchema)) q: InvoiceListQuery) {
    return this.invoices.listForCreator(requireCreator(user), q);
  }

  @Post('invoices')
  createInvoice(@CurrentUser() user: AuthUser, @Body(ZodBody(creatorInvoiceCreateSchema)) body: CreatorInvoiceCreateInput) {
    return this.invoices.createCreatorInvoice(requireCreator(user), user.userId, body);
  }

  @Post('invoices/:id/pdf')
  @HttpCode(202)
  invoicePdf(@CurrentUser() user: AuthUser, @Param('id', UuidParam()) id: string) {
    return this.invoices.requestCreatorInvoicePdf(requireCreator(user), user.userId, id);
  }

  @Post('rate-cards')
  @HttpCode(202)
  rateCard(@CurrentUser() user: AuthUser, @Body(ZodBody(rateCardSchema)) body: RateCardInput) {
    const creatorId = requireCreator(user);
    return this.documents.request('rate-card', user.userId, { creatorId, input: body });
  }

  @Post('portfolio/export')
  @HttpCode(202)
  async portfolioExport(@CurrentUser() user: AuthUser, @Body(ZodBody(portfolioExportSchema)) body: z.infer<typeof portfolioExportSchema>) {
    const creatorId = requireCreator(user);
    const templateId = resolvePortfolioTemplate(body.templateId);
    if (!templateId) {
      const row = await this.prisma.portfolioTemplate.findUnique({ where: { key: body.templateId }, select: { key: true, active: true } });
      if (!row?.active || !resolvePortfolioTemplate(row.key)) throw new AppError('TEMPLATE_NOT_FOUND', 'Unknown portfolio template', 404);
    }
    if (body.itemIds.length) {
      const owned = await this.prisma.portfolioItem.count({ where: { creatorId, id: { in: body.itemIds } } });
      if (owned !== new Set(body.itemIds).size) throw new AppError('PORTFOLIO_ITEM_NOT_FOUND', 'Some portfolio items were not found', 404);
    }
    return this.documents.request('portfolio', user.userId, { creatorId, templateId: templateId ?? body.templateId, itemIds: body.itemIds });
  }
}
