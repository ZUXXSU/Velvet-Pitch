import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/models.dart';
import '../repositories/insights_repository.dart';
import 'repository_providers.dart';

final insightsRepositoryProvider = Provider<InsightsRepository>(
  (ref) => ref.watch(useMockProvider) ? MockInsightsRepository() : HttpInsightsRepository(ref.watch(apiClientProvider)),
);

final creatorAnalyticsProvider = FutureProvider.autoDispose.family<CreatorAnalytics, String>(
  (ref, range) => ref.watch(insightsRepositoryProvider).creatorAnalytics(range: range),
);

final pageAnalyticsProvider = FutureProvider.autoDispose.family<PageAnalytics, (String, String)>(
  (ref, a) => ref.watch(insightsRepositoryProvider).pageAnalytics(a.$1, range: a.$2),
);

final myReportsProvider = FutureProvider.autoDispose<List<MyReport>>((ref) => ref.watch(insightsRepositoryProvider).myReports());

final competitorInsightsProvider = FutureProvider.autoDispose.family<CompetitorInsights, String?>(
  (ref, category) => ref.watch(insightsRepositoryProvider).competitors(category: category),
);

final followingPagesProvider = FutureProvider.autoDispose<Paged<PageSummary>>((ref) => ref.watch(pagesRepositoryProvider).following(pageSize: 50));
