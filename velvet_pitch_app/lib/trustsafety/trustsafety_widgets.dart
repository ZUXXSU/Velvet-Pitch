import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../shared/theme/velvet_tokens.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'trustsafety_models.dart';
import 'trustsafety_providers.dart';

SemanticColor bandColor(BuildContext context, String band) {
  final t = context.tokens;
  return switch (band) {
    'high' => t.success,
    'medium' => t.warning,
    _ => t.danger,
  };
}

SemanticColor escrowColor(BuildContext context, String status) {
  final t = context.tokens;
  return switch (status) {
    'funded' => t.info,
    'released' || 'split' => t.success,
    'disputed' || 'resolving' => t.danger,
    'awaiting_funding' => t.warning,
    _ => t.neutral,
  };
}

String escrowLabel(String status) => switch (status) {
  'awaiting_funding' => 'Awaiting funding',
  'funded' => 'Funded',
  'disputed' => 'Disputed',
  'resolving' => 'Resolving',
  'released' => 'Released',
  'refunded' => 'Refunded',
  'split' => 'Split',
  'cancelled' => 'Cancelled',
  _ => status,
};

class TrustChip extends StatelessWidget {
  final String label;
  final SemanticColor color;
  final IconData? icon;
  const TrustChip({super.key, required this.label, required this.color, this.icon});

  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: const Duration(milliseconds: 260),
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
    decoration: BoxDecoration(color: color.container, borderRadius: BorderRadius.circular(999)),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) Icon(icon, size: 13, color: color.onContainer) else Container(width: 6, height: 6, decoration: BoxDecoration(color: color.color, shape: BoxShape.circle)),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(color: color.onContainer, fontSize: 12, fontWeight: FontWeight.w600),
          ),
        ),
      ],
    ),
  );
}

class ScoreRing extends StatelessWidget {
  final int score;
  final Color color;
  final double size;
  const ScoreRing({super.key, required this.score, required this.color, this.size = 76});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: score.clamp(0, 100) / 100),
      duration: const Duration(milliseconds: 900),
      curve: Curves.easeOutCubic,
      builder: (context, v, _) => SizedBox(
        width: size,
        height: size,
        child: CustomPaint(
          painter: _RingPainter(value: v, color: color, track: b.outline.withValues(alpha: 0.25)),
          child: Center(
            child: FittedBox(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Text('${(v * 100).round()}', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  final double value;
  final Color color;
  final Color track;
  _RingPainter({required this.value, required this.color, required this.track});

  @override
  void paint(Canvas canvas, Size size) {
    final r = Rect.fromLTWH(5, 5, size.width - 10, size.height - 10);
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(r, 0, math.pi * 2, false, p..color = track);
    canvas.drawArc(r, -math.pi / 2, math.pi * 2 * value, false, p..color = color);
  }

  @override
  bool shouldRepaint(_RingPainter o) => o.value != value || o.color != color || o.track != track;
}

class AudienceQualityCard extends ConsumerWidget {
  final String? creatorId;
  const AudienceQualityCard({super.key, this.creatorId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = creatorId == null ? ref.watch(myAudienceQualityProvider) : ref.watch(audienceQualityProvider(creatorId!));
    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 320),
      child: value.when(
        loading: () => const GlassCard(key: ValueKey('l'), blur: false, child: SizedBox(height: 76, child: Center(child: LoadingDots()))),
        error: (_, __) => const SizedBox.shrink(key: ValueKey('e')),
        data: (q) => _AudienceBody(key: const ValueKey('d'), q: q),
      ),
    );
  }
}

class _AudienceBody extends StatelessWidget {
  final AudienceQuality q;
  const _AudienceBody({super.key, required this.q});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final t = context.tokens;
    final sc = bandColor(context, q.band);
    final band = '${q.band[0].toUpperCase()}${q.band.substring(1)} quality';
    return GlassCard(
      blur: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ScoreRing(score: q.score, color: sc.color),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Audience quality', style: tt.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                    const SizedBox(height: 6),
                    TrustChip(label: band, color: sc, icon: q.band == 'high' ? LucideIcons.badgeCheck : LucideIcons.triangleAlert),
                    if (q.computedAt != null) ...[
                      const SizedBox(height: 6),
                      Text('Updated ${fmtDay(q.computedAt)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    ],
                  ],
                ),
              ),
            ],
          ),
          if (q.flags.isNotEmpty) ...[
            const SizedBox(height: 14),
            for (var i = 0; i < q.flags.length; i++)
              StaggerIn(
                index: i,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        LucideIcons.flag,
                        size: 16,
                        color: switch (q.flags[i].severity) {
                          'high' => t.danger.color,
                          'medium' => t.warning.color,
                          _ => t.info.color,
                        },
                      ),
                      const SizedBox(width: 8),
                      Expanded(child: Text(q.flags[i].label, style: tt.bodyMedium)),
                    ],
                  ),
                ),
              ),
          ] else ...[
            const SizedBox(height: 12),
            Text('No unusual audience signals detected.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
          ],
        ],
      ),
    );
  }
}

class PaymentProtectedBadge extends ConsumerWidget {
  final String campaignId;
  const PaymentProtectedBadge({super.key, required this.campaignId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(campaignProtectionProvider(campaignId)).value;
    final t = context.tokens;
    return AnimatedSize(
      duration: const Duration(milliseconds: 280),
      child: p == null || p.total == 0
          ? const SizedBox(width: double.infinity)
          : Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Align(
                alignment: Alignment.centerLeft,
                child: PopIn(
                  child: TrustChip(
                    icon: p.protected ? LucideIcons.shieldCheck : LucideIcons.shield,
                    color: p.protected ? t.success : t.warning,
                    label: p.protected ? 'Payment protected · ${p.funded}/${p.total} funded' : '${p.funded}/${p.total} escrows funded',
                  ),
                ),
              ),
            ),
    );
  }
}
