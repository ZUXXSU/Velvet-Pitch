import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/creator_tools.dart';
import '../repositories/creator_tools_repository.dart';
import 'repository_providers.dart';

final creatorToolsRepositoryProvider = Provider<CreatorToolsRepository>(
  (ref) => ref.watch(useMockProvider) ? MockCreatorToolsRepository() : HttpCreatorToolsRepository(ref.watch(apiClientProvider)),
);

final mediaKitProvider = FutureProvider.autoDispose<MediaKit>((ref) => ref.watch(creatorToolsRepositoryProvider).mediaKit());

final calendarRangeProvider = FutureProvider.autoDispose.family<List<CalendarItem>, (DateTime, DateTime)>(
  (ref, r) => ref.watch(creatorToolsRepositoryProvider).calendar(r.$1, r.$2),
);

final calendarFeedProvider = FutureProvider.autoDispose<CalendarFeed>((ref) => ref.watch(creatorToolsRepositoryProvider).calendarFeed());

final earningsProvider = FutureProvider.autoDispose.family<Earnings, String?>(
  (ref, fy) => ref.watch(creatorToolsRepositoryProvider).earnings(fy),
);

final bioSettingsProvider = FutureProvider.autoDispose<BioSettings>((ref) => ref.watch(creatorToolsRepositoryProvider).bio());

final bioAnalyticsProvider = FutureProvider.autoDispose<BioAnalytics>((ref) => ref.watch(creatorToolsRepositoryProvider).bioAnalytics());

final publicBioProvider = FutureProvider.autoDispose.family<PublicBio, String>(
  (ref, handle) => ref.watch(creatorToolsRepositoryProvider).publicBio(handle),
);

class FlairBatcher {
  FlairBatcher(this._repo);
  final CreatorToolsRepository _repo;
  final Map<String, Flair> _cache = {};
  final Map<String, Completer<Flair>> _pending = {};
  Timer? _timer;

  Future<Flair> get(String id) {
    final hit = _cache[id];
    if (hit != null) return Future.value(hit);
    final c = _pending.putIfAbsent(id, Completer<Flair>.new);
    _timer ??= Timer(const Duration(milliseconds: 40), _flush);
    return c.future;
  }

  Future<void> _flush() async {
    _timer = null;
    final batch = Map.of(_pending);
    _pending.clear();
    final ids = batch.keys.toList();
    for (var i = 0; i < ids.length; i += 100) {
      final chunk = ids.sublist(i, i + 100 > ids.length ? ids.length : i + 100);
      try {
        final res = await _repo.flair(chunk);
        for (final id in chunk) {
          final f = res[id] ?? const Flair();
          _cache[id] = f;
          batch[id]!.complete(f);
        }
      } catch (_) {
        for (final id in chunk) {
          batch[id]!.complete(const Flair());
        }
      }
    }
  }
}

final flairBatcherProvider = Provider<FlairBatcher>((ref) => FlairBatcher(ref.watch(creatorToolsRepositoryProvider)));

final creatorFlairProvider = FutureProvider.autoDispose.family<Flair, String>((ref, id) => ref.watch(flairBatcherProvider).get(id));
