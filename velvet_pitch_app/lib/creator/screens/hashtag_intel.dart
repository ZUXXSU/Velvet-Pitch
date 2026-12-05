import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/insights/insights_screens.dart';

class HashtagIntelScreen extends ConsumerStatefulWidget {
  const HashtagIntelScreen({super.key});
  @override
  ConsumerState<HashtagIntelScreen> createState() => _HashtagIntelScreenState();
}

class _HashtagIntelScreenState extends ConsumerState<HashtagIntelScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(hashtagsProvider);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Hashtag intel'),
      body: AsyncView<Hashtags>(
        value: value,
        onRetry: () => ref.invalidate(hashtagsProvider),
        builder: (h) => ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
          children: [
            _Intro(),
            const SizedBox(height: 16),
            SegmentedPills<int>(
              segments: const [(0, 'Your top'), (1, 'Competitors'), (2, 'Trending')],
              value: _tab,
              onChanged: (v) => setState(() => _tab = v),
            ),
            const SizedBox(height: 12),
            GlassCard(
              padding: const EdgeInsets.symmetric(vertical: 8),
              blur: false,
              child: Column(
                children: switch (_tab) {
                  0 => <Widget>[for (final t in h.yourTop) _TopRow(t)],
                  1 => <Widget>[for (final t in h.competitors) _CompetitorRow(t)],
                  _ => <Widget>[for (final t in h.trending) _TrendingRow(t)],
                },
              ),
            ),
            if (_tab == 1) const CompetitorInsightsCard(),
            if ((_tab == 0 && h.yourTop.isEmpty) || (_tab == 1 && h.competitors.isEmpty) || (_tab == 2 && h.trending.isEmpty))
              const EmptyState(
                icon: LucideIcons.hash,
                image: AppImages.emptySearch,
                title: 'No data yet',
                subtitle: 'Connect Instagram and post a few times to see insights.',
              ),
          ],
        ),
      ),
    );
  }
}

class _Intro extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Tags that lift your reach', style: tt.titleLarge),
                const SizedBox(height: 4),
                Text(
                  'Based on your connected posts and creators in your niche.',
                  style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          VelvetImage(
            url: AppImages.hashtagIntel,
            fallback: AppImages.hashtagIntel,
            width: 72,
            height: 72,
            borderRadius: BorderRadius.circular(24),
          ),
        ],
      ),
    );
  }
}

Widget _tagCircle(BuildContext context) {
  final b = context.velvet;
  return Container(
    width: 44,
    height: 44,
    decoration: BoxDecoration(color: b.chip, shape: BoxShape.circle),
    child: Icon(LucideIcons.hash, size: 18, color: b.onSurface),
  );
}

Widget _lift(BuildContext context, double lift) {
  final b = context.velvet;
  final up = lift >= 0;
  return ConstrainedBox(
    constraints: const BoxConstraints(maxWidth: 96),
    child: FittedBox(
      fit: BoxFit.scaleDown,
      child: StatPill(
        icon: up ? LucideIcons.trendingUp : LucideIcons.arrowDown,
        label: '${up ? '+' : ''}${lift.toStringAsFixed(1)}%',
        color: up ? b.success : b.live,
      ),
    ),
  );
}

class _TopRow extends StatelessWidget {
  final HashtagTop t;
  const _TopRow(this.t);
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      child: Row(
        children: [
          _tagCircle(context),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t.tag, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    StatPill(icon: LucideIcons.fileText, label: '${t.posts} posts'),
                    StatPill(icon: LucideIcons.eye, label: formatCount(t.avgViews)),
                    if (t.lowEvidence) const StatusChip(status: 'Low evidence'),
                  ],
                ),
              ],
            ),
          ),
          _lift(context, t.lift),
        ],
      ),
    );
  }
}

class _CompetitorRow extends StatelessWidget {
  final HashtagCompetitor t;
  const _CompetitorRow(this.t);
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      child: Row(
        children: [
          _tagCircle(context),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t.tag, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    StatPill(icon: LucideIcons.users, label: '${t.creators} creators'),
                    StatPill(icon: LucideIcons.eye, label: formatCount(t.avgViews)),
                  ],
                ),
              ],
            ),
          ),
          if (t.lift != 0) _lift(context, t.lift),
        ],
      ),
    );
  }
}

class _TrendingRow extends StatelessWidget {
  final HashtagTrending t;
  const _TrendingRow(this.t);
  @override
  Widget build(BuildContext context) {
    return AvatarListTile(
      leading: _tagCircle(context),
      title: t.tag,
      subtitle: 'Trending in ${t.region}',
      trailing: _lift(context, t.growth),
    );
  }
}
