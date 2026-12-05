import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/providers/repository_providers.dart';
import 'discovery_models.dart';
import 'discovery_repository.dart';

final discoveryRepositoryProvider = Provider<DiscoveryRepository>(
  (ref) => ref.watch(useMockProvider) ? MockDiscoveryRepository() : HttpDiscoveryRepository(ref.watch(apiClientProvider)),
);

final campaignMatchesProvider = FutureProvider.autoDispose.family<Map<String, MatchScore>, String>(
  (ref, idsCsv) => ref.watch(discoveryRepositoryProvider).campaignMatches(idsCsv.isEmpty ? const [] : idsCsv.split(',')),
);

final campaignMatchProvider = FutureProvider.autoDispose.family<MatchScore, String>((ref, id) => ref.watch(discoveryRepositoryProvider).campaignMatch(id));

final applicantMatchesProvider = FutureProvider.autoDispose.family<Map<String, MatchScore>, String>(
  (ref, campaignId) => ref.watch(discoveryRepositoryProvider).applicantMatches(campaignId),
);

final savedSearchesProvider = FutureProvider.autoDispose<List<SavedSearch>>((ref) => ref.watch(discoveryRepositoryProvider).savedSearches());

final rateSuggestionsProvider = FutureProvider.autoDispose<RateSuggestions>((ref) => ref.watch(discoveryRepositoryProvider).rateSuggestions());

final creatorRatesProvider = FutureProvider.autoDispose<List<CreatorRateItem>>((ref) => ref.watch(discoveryRepositoryProvider).rates());

final trustSummaryProvider = FutureProvider.autoDispose.family<TrustSummary, (String, String)>(
  (ref, k) => ref.watch(discoveryRepositoryProvider).trust(k.$1, k.$2),
);

final showcaseProvider = FutureProvider.autoDispose.family<List<ShowcaseEntry>, (String, String)>(
  (ref, k) => ref.watch(discoveryRepositoryProvider).showcase(k.$1, k.$2),
);

final myShowcaseProvider = FutureProvider.autoDispose<List<ShowcaseEntry>>((ref) => ref.watch(discoveryRepositoryProvider).myShowcase());
