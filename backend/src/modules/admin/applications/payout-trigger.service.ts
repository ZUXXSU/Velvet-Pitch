import { Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { PayoutsService } from '../../money/payouts/payouts.service.js';
import { PAYOUT_CREATE_JOB, PAYOUTS_QUEUE } from '../admin.constants.js';

@Injectable()
export class PayoutTriggerService {
  private readonly logger = new Logger(PayoutTriggerService.name);
  private payouts: PayoutsService | null | undefined;

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly queue: QueueService,
  ) {}

  async trigger(applicationId: string, actorId: string): Promise<'service' | 'queued'> {
    const payouts = this.resolve();
    if (payouts) {
      try {
        await payouts.onApplicationCompleted({ applicationId });
        return 'service';
      } catch (err) {
        this.logger.warn({ err, applicationId }, 'PayoutsService failed; falling back to payouts queue');
      }
    }
    await this.queue.enqueue(PAYOUTS_QUEUE, PAYOUT_CREATE_JOB, { applicationId, actorId }, { jobId: `create-payout-${applicationId}` });
    return 'queued';
  }

  private resolve(): PayoutsService | null {
    if (this.payouts !== undefined) return this.payouts;
    try {
      this.payouts = this.moduleRef.get(PayoutsService, { strict: false });
    } catch {
      this.payouts = null;
    }
    return this.payouts ?? null;
  }
}
