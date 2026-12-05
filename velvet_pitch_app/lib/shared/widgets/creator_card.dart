import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/models/models.dart';
import '../assets/app_images.dart';
import '../theme/velvet_tokens.dart';
import 'velvet/velvet.dart';
import 'common.dart';
import 'flair_badges.dart';

class CreatorCard extends StatelessWidget {
  final CreatorPublic creator;
  final bool hideContact;
  final VoidCallback? onTap;
  final Widget? trailing;
  final Widget? footer;
  final EdgeInsetsGeometry margin;
  const CreatorCard({
    super.key,
    required this.creator,
    this.hideContact = true,
    this.onTap,
    this.trailing,
    this.footer,
    this.margin = const EdgeInsets.symmetric(horizontal: 20, vertical: 6),
  });

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final c = creator;
    return GlassCard(
      margin: margin,
      padding: const EdgeInsets.all(16),
      blur: false,
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              PremiumRing(
                size: 56,
                premium: c.premium,
                child: VelvetImage(
                  url: c.avatarUrl,
                  fallback: AppImages.avatarCreatorDefault,
                  width: 56,
                  height: 56,
                  borderRadius: BorderRadius.circular(56),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleLarge?.copyWith(fontSize: 16)),
                        ),
                        if (c.premium) const Padding(padding: EdgeInsets.only(left: 6), child: SparkleGlyph(size: 16, gold: true)),
                      ],
                    ),
                    Text(
                      c.handle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant, fontSize: 13),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        if (c.category.isNotEmpty) _chip(context, c.category),
                        _chip(context, c.tier),
                        if (c.city.isNotEmpty) _chip(context, c.city),
                      ],
                    ),
                    CreatorFlairBadges(creatorId: c.id),
                  ],
                ),
              ),
              if (trailing != null) trailing!,
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              StatPill(icon: LucideIcons.users, label: formatCount(c.followers)),
              StatPill(icon: LucideIcons.heart, label: '${c.engagementRate.toStringAsFixed(1)}%'),
              StatPill(icon: LucideIcons.eye, label: formatCount(c.avgViews)),
              TrustBadge(score: c.trustScore),
            ],
          ),
          if (hideContact)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Row(
                children: [
                  Icon(LucideIcons.lock, size: 12, color: b.onSurfaceVariant),
                  const SizedBox(width: 4),
                  Flexible(
                    child: Text(
                      'Contact info protected',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: tt.bodySmall?.copyWith(fontSize: 11, color: b.onSurfaceVariant),
                    ),
                  ),
                ],
              ),
            ),
          if (footer != null) ...[const SizedBox(height: 12), footer!],
        ],
      ),
    );
  }

  Widget _chip(BuildContext c, String s) {
    final b = c.velvet;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: b.chip, borderRadius: BorderRadius.circular(999)),
      child: Text(
        s,
        style: TextStyle(fontSize: 12, color: b.onSurface, fontWeight: FontWeight.w500),
      ),
    );
  }
}
