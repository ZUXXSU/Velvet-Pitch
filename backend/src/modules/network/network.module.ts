import { Module } from '@nestjs/common';
import { ActorsService } from './actors.service.js';
import {
  CreatorFollowController,
  HighlightsController,
  PageSimilarController,
  PublicNetworkController,
  StoriesController,
  SuggestionsController,
  TrendingController,
} from './network.controller.js';
import { NetworkJobsRegistrar } from './network-jobs.registrar.js';
import { NetworkService } from './network.service.js';
import { StoriesService } from './stories.service.js';
import { TrendingService } from './trending.service.js';

@Module({
  controllers: [CreatorFollowController, PublicNetworkController, PageSimilarController, SuggestionsController, StoriesController, HighlightsController, TrendingController],
  providers: [ActorsService, NetworkService, StoriesService, TrendingService, NetworkJobsRegistrar],
  exports: [NetworkService, StoriesService, TrendingService],
})
export class NetworkModule {}
