import { Module } from '@nestjs/common';
import { MarketplaceModule } from '../marketplace/marketplace.module.js';
import { CommentsController, MentionsController, PostsController } from './social.controller.js';
import { SocialService } from './social.service.js';

@Module({
  imports: [MarketplaceModule],
  controllers: [PostsController, CommentsController, MentionsController],
  providers: [SocialService],
  exports: [SocialService],
})
export class SocialModule {}
