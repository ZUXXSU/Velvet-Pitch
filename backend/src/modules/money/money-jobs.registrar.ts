import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JobRegistry } from '../../infra/queue/job-registry.js';
import { applicationCompletedSchema } from './dto/schemas.js';
import { DocumentsService, type PdfKind } from './documents/documents.service.js';
import { ExportsService } from './exports/exports.service.js';
import { KycService } from './kyc/kyc.service.js';
import { PaymentsService } from './payments/payments.service.js';
import { PayoutsService } from './payouts/payouts.service.js';

const PDF_KINDS: PdfKind[] = ['invoice', 'credit-note', 'creator-invoice', 'rate-card', 'portfolio'];

@Injectable()
export class MoneyJobsRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: JobRegistry,
    private readonly documents: DocumentsService,
    private readonly exportsService: ExportsService,
    private readonly payouts: PayoutsService,
    private readonly payments: PaymentsService,
    private readonly kyc: KycService,
  ) {}

  onModuleInit(): void {
    for (const kind of PDF_KINDS) {
      this.registry.register<Record<string, unknown>>('pdf', kind, (data) => this.documents.handle(kind, data));
    }

    this.registry.register<Parameters<ExportsService['handle']>[0]>('export', 'export', (data) => this.exportsService.handle(data));

    const createPayout = async (data: unknown) => {
      const input = applicationCompletedSchema.parse(data);
      return this.payouts.onApplicationCompleted(input);
    };
    this.registry.register('payouts', 'create-payout', createPayout);
    this.registry.register('payouts', 'application-completed', createPayout);
    this.registry.register<{ batchId: string }>('payouts', 'release-batch', (data) => this.payouts.processBatch(data.batchId));
    this.registry.register('payouts', 'payout-cycle', () => this.payouts.runPayoutCycle());
    this.registry.register('payouts', 'payout-reconcile', () => this.payouts.reconcile());
    this.registry.register('reconcile', 'payment-reconcile', () => this.payments.reconcile());
    this.registry.register('retention', 'kyc-aadhaar-purge', () => this.kyc.purgeExpiredAadhaarScans());

    this.registry.registerScheduler({ queue: 'payouts', id: 'payout-cycle', name: 'payout-cycle', pattern: '0 10 * * *', tz: 'Asia/Kolkata' });
    this.registry.registerScheduler({ queue: 'payouts', id: 'payout-reconcile', name: 'payout-reconcile', every: 30 * 60_000 });
    this.registry.registerScheduler({ queue: 'reconcile', id: 'payment-reconcile', name: 'payment-reconcile', every: 15 * 60_000 });
    this.registry.registerScheduler({ queue: 'retention', id: 'kyc-aadhaar-purge', name: 'kyc-aadhaar-purge', pattern: '30 2 * * *', tz: 'Asia/Kolkata' });
  }
}
