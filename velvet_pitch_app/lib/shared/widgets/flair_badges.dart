import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers/providers.dart';
import '../theme/velvet_tokens.dart';
import 'velvet/velvet.dart';

class FlairBadges extends StatelessWidget {
  final Flair flair;
  final int maxAchievements;
  final bool compact;
  const FlairBadges({super.key, required this.flair, this.maxAchievements = 3, this.compact = false});

  @override
  Widget build(BuildContext context) {
    if (flair.isEmpty) return const SizedBox.shrink();
    final t = context.tokens;
    final ach = flair.achievements.take(maxAchievements).toList();
    final children = <Widget>[
      if (flair.pro) const GlassBadge(label: 'Creator Pro', icon: LucideIcons.crown, rose: true),
      if (flair.streak >= 3) _Flame(streak: flair.streak, color: t.warning.color),
      if (!compact)
        for (final a in ach) GlassBadge(label: a.title, icon: LucideIcons.award)
      else if (ach.isNotEmpty)
        GlassBadge(label: ach.length == 1 ? ach.first.title : '${ach.length} achievements', icon: LucideIcons.award),
    ];
    return Wrap(spacing: 6, runSpacing: 6, children: [for (var i = 0; i < children.length; i++) PopIn(key: ValueKey(i), child: children[i])]);
  }
}

class CreatorFlairBadges extends ConsumerWidget {
  final String creatorId;
  final bool compact;
  final EdgeInsetsGeometry padding;
  const CreatorFlairBadges({super.key, required this.creatorId, this.compact = true, this.padding = const EdgeInsets.only(top: 8)});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (creatorId.isEmpty) return const SizedBox.shrink();
    final f = ref.watch(creatorFlairProvider(creatorId)).value;
    if (f == null || f.isEmpty) return const SizedBox.shrink();
    return Padding(padding: padding, child: FlairBadges(flair: f, compact: compact));
  }
}

class _Flame extends StatelessWidget {
  final int streak;
  final Color color;
  const _Flame({required this.streak, required this.color});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: '$streak day streak',
      child: TweenAnimationBuilder<double>(
        tween: Tween(begin: 0.6, end: 1),
        duration: VelvetMotion.reduce(context) ? Duration.zero : const Duration(milliseconds: 650),
        curve: Curves.elasticOut,
        builder: (context, s, child) => Transform.scale(scale: s, child: child),
        child: GlassBadge(label: '$streak streak', icon: LucideIcons.flame, color: color),
      ),
    );
  }
}
