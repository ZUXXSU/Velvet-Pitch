import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../shared/theme/velvet_tokens.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'discovery_models.dart';
import 'discovery_providers.dart';

class MatchChip extends StatelessWidget {
  final MatchScore match;
  final VoidCallback? onTap;
  const MatchChip({super.key, required this.match, this.onTap});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final (bg, fg) = switch (match.label) {
      'great' => (b.success.withValues(alpha: 0.16), b.success),
      'good' => (b.accentSoft, b.accent),
      'fair' => (b.chip, b.onSurface),
      _ => (b.surfaceMuted, b.onSurfaceVariant),
    };
    final chip = AnimatedContainer(
      duration: VelvetMotion.hover,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(LucideIcons.sparkles, size: 13, color: fg),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              '${match.score}% match',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(color: fg, fontWeight: FontWeight.w700, fontFeatures: const [FontFeature.tabularFigures()]),
            ),
          ),
        ],
      ),
    );
    if (onTap == null) return chip;
    return Semantics(
      button: true,
      label: '${match.score}% match. Why this match',
      child: InkWell(borderRadius: BorderRadius.circular(999), onTap: onTap, child: chip),
    );
  }
}

Future<void> showWhyMatch(BuildContext context, MatchScore m, {String? title}) => showModalBottomSheet<void>(
  context: context,
  backgroundColor: Colors.transparent,
  isScrollControlled: true,
  builder: (c) {
    final tt = Theme.of(c).textTheme;
    final b = c.velvet;
    return VelvetSheet(
      child: Flexible(
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Why this match', style: tt.titleLarge),
              if (title != null) Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
              const SizedBox(height: 12),
              Row(
                children: [
                  Text('${m.score}%', style: tt.displaySmall),
                  const SizedBox(width: 12),
                  MatchChip(match: m),
                ],
              ),
              const SizedBox(height: 12),
              for (final (i, r) in m.reasons.indexed)
                StaggerIn(
                  index: i,
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(r.ok ? LucideIcons.checkCircle2 : LucideIcons.circleSlash, size: 18, color: r.ok ? b.success : b.onSurfaceVariant),
                            const SizedBox(width: 8),
                            Expanded(child: Text(r.label, style: tt.bodyMedium)),
                            const SizedBox(width: 8),
                            Text('${r.points}/${r.max}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                          ],
                        ),
                        const SizedBox(height: 6),
                        AnimatedProgress(value: (r.points / r.max).clamp(0, 1).toDouble(), minHeight: 6),
                      ],
                    ),
                  ),
                ),
              Text('Based on niche, city, follower range, engagement, ratings and completed collabs.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
            ],
          ),
        ),
      ),
    );
  },
);

class TrustSummaryCard extends ConsumerWidget {
  final String kind;
  final String keyValue;
  const TrustSummaryCard({super.key, required this.kind, required this.keyValue});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(trustSummaryProvider((kind, keyValue))).value;
    if (t == null) return const SizedBox.shrink();
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GlassCard(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              SizedBox(
                width: 64,
                height: 64,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    TweenAnimationBuilder<double>(
                      tween: Tween(begin: 0, end: (t.score ?? 0) / 100),
                      duration: VelvetMotion.countUp,
                      builder: (_, v, __) => CircularProgressIndicator(value: v, strokeWidth: 6, color: b.accent, backgroundColor: b.surfaceMuted),
                    ),
                    Text(t.score?.toString() ?? '—', style: tt.titleLarge),
                  ],
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(children: [Icon(LucideIcons.shieldCheck, size: 16, color: b.accent), const SizedBox(width: 6), Flexible(child: Text('Trust score', style: tt.titleMedium))]),
                    Text(t.band == 'new' ? 'New — no ratings yet' : t.band, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    Text(
                      '${t.ratingAverage?.toStringAsFixed(1) ?? '—'}★ · ${t.ratingCount} ratings · ${t.completedCollabs} collabs',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          for (final x in t.breakdown)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(child: Text(x.label, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodySmall)),
                      Text(x.display, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    ],
                  ),
                  const SizedBox(height: 4),
                  AnimatedProgress(value: x.fraction, minHeight: 5),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class ShowcaseSection extends ConsumerWidget {
  final String kind;
  final String keyValue;
  final bool creatorPerspective;
  const ShowcaseSection({super.key, required this.kind, required this.keyValue, this.creatorPerspective = true});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items = ref.watch(showcaseProvider((kind, keyValue))).value ?? const <ShowcaseEntry>[];
    if (items.isEmpty) return const SizedBox.shrink();
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SectionHeader(title: 'Collab showcase'),
        SizedBox(
          height: MediaQuery.textScalerOf(context).scale(150),
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (_, i) {
              final e = items[i];
              return StaggerIn(
                index: i % VelvetMotion.staggerMax,
                child: SizedBox(
                  width: 240,
                  child: GlassCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(children: [Icon(LucideIcons.trophy, size: 16, color: b.gold), const SizedBox(width: 6), Expanded(child: Text(e.campaignTitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall))]),
                        const SizedBox(height: 4),
                        Text('with ${creatorPerspective ? e.brandName : e.creatorName}', maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                        const Spacer(),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            GlassBadge(label: '${formatCount(e.reach)} reach', icon: LucideIcons.eye),
                            GlassBadge(label: '${formatCount(e.engagement)} eng.', icon: LucideIcons.heart),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
