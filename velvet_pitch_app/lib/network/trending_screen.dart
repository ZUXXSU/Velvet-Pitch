import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../shared/theme/velvet_tokens.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'network_repository.dart';
import 'network_widgets.dart';

class TrendingScreen extends ConsumerStatefulWidget {
  final String? city;
  const TrendingScreen({super.key, this.city});
  @override
  ConsumerState<TrendingScreen> createState() => _TrendingScreenState();
}

class _TrendingScreenState extends ConsumerState<TrendingScreen> {
  late String? _city = widget.city;

  @override
  Widget build(BuildContext context) {
    final cities = ref.watch(trendingCitiesProvider).value ?? const <CityCount>[];
    final active = _city ?? cities.firstOrNull?.city;
    final board = active == null ? null : ref.watch(cityLeaderboardProvider(active));
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Trending'),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(trendingProvider);
          ref.invalidate(trendingCitiesProvider);
        },
        child: ListView(
          padding: const EdgeInsets.only(bottom: 40),
          children: [
            const TrendingSection(showMore: false, limit: 10),
            Padding(padding: const EdgeInsets.fromLTRB(20, 16, 20, 8), child: Text('City leaderboards', style: tt.titleLarge)),
            if (cities.isNotEmpty)
              SizedBox(
                height: 44 * MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6),
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  children: [
                    for (final c in cities)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(label: Text('${c.city} · ${c.creators}'), selected: c.city == active, onSelected: (_) => setState(() => _city = c.city)),
                      ),
                  ],
                ),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: GlassCard(
                blur: false,
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                child: board == null || board.isLoading
                    ? const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
                    : (board.value ?? const []).isEmpty
                    ? const EmptyState(icon: LucideIcons.mapPin, title: 'No creators here yet', subtitle: 'Pick another city.')
                    : Column(
                        children: [
                          for (final (i, a) in (board.value ?? const <NetworkActor>[]).indexed)
                            StaggerIn(
                              index: i,
                              child: ActorTile(
                                actor: a,
                                trailing: Text('#${a.rank}', style: tt.titleMedium?.copyWith(color: a.rank <= 3 ? b.accent : b.onSurfaceVariant, fontWeight: FontWeight.w800)),
                              ),
                            ),
                        ],
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
