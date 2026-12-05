import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/models/models.dart';
import '../assets/app_images.dart';
import '../theme/velvet_tokens.dart';
import 'velvet/velvet.dart';
import 'common.dart';
import 'page_avatar.dart';

class CampaignCard extends StatelessWidget {
  final Campaign campaign;
  final VoidCallback? onTap;
  final bool brandView;
  const CampaignCard({super.key, required this.campaign, this.onTap, this.brandView = false});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final c = campaign;
    return MediaCard(
      margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      onTap: onTap,
      imageUrl: c.coverUrl,
      fallbackAsset: AppImages.coverCategory(c.category),
      header: Row(
        children: [
          PageAvatar(
            url: c.page?.logoUrl ?? c.brand.logoUrl,
            name: c.page?.name ?? c.brand.name,
            seed: c.page?.id ?? c.brand.id,
            fallback: c.page?.avatarFallback,
            category: c.page?.categoryKey ?? c.category,
            radius: 18,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Row(
              children: [
                Flexible(
                  child: Text(c.brand.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                ),
                if (c.brand.verified)
                  Padding(
                    padding: const EdgeInsets.only(left: 4),
                    child: Icon(LucideIcons.badgeCheck, size: 14, color: b.info),
                  ),
              ],
            ),
          ),
          Icon(LucideIcons.calendar, size: 13, color: b.onSurfaceVariant),
          const SizedBox(width: 4),
          Text(fmtDay(c.deadline), style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
        ],
      ),
      topLeft: [TypeBadge(type: c.type)],
      topRight: [
        if (brandView)
          (c.status == 'live' ? const LivePill() : StatusChip(status: c.status))
        else
          StatPill(icon: LucideIcons.sparkles, label: '${c.creditCost} credits', onMedia: true),
      ],
      bottomStats: [
        StatPill(icon: LucideIcons.users, label: '${c.slotsFilled}/${c.slots} slots', onMedia: true),
        StatPill(icon: LucideIcons.send, label: '${c.applicantsCount} applied', onMedia: true),
        if (c.hasApplied == true) StatPill(icon: LucideIcons.checkCircle2, label: 'Applied', onMedia: true, color: b.success),
      ],
      footer: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(c.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.titleLarge),
          const SizedBox(height: 8),
          Row(
            children: [
              Flexible(
                child: Text(
                  c.isPaid ? formatPaise(c.valuePaise) : '${formatPaise(c.valuePaise)} value',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: tt.titleMedium?.copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
                ),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  c.contentType,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
              ),
              const Spacer(),
              SizedBox(width: 72, child: AnimatedProgress(value: c.fillRatio, minHeight: 6)),
            ],
          ),
        ],
      ),
    );
  }
}
