import { Module } from '@nestjs/common';
import { MarketplaceModule } from '../marketplace/marketplace.module.js';
import { BrandWorkflowController, CreatorWorkflowController } from './workflow.controller.js';
import { ConversationsService } from './conversations.service.js';
import { DraftsService } from './drafts.service.js';
import { BoardService } from './board.service.js';

@Module({
  imports: [MarketplaceModule],
  controllers: [CreatorWorkflowController, BrandWorkflowController],
  providers: [ConversationsService, DraftsService, BoardService],
  exports: [ConversationsService],
})
export class WorkflowModule {}
