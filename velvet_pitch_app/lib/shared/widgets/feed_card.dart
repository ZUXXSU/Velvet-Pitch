import 'package:flutter/material.dart';
import '../../core/push/push_service.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../assets/app_images.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import 'common.dart';
import 'velvet/velvet.dart';
import 'page_avatar.dart';
import 'trust_widgets.dart';

String coverHeroTag(String campaignId) => 'cover-$campaignId';
String pageLogoHeroTag(String slug) => 'page-logo-$slug';

class FeedPostCard extends ConsumerWidget {
  final FeedItem item;
  final VoidCallback? onTap;
  final VoidCallback? onAuthorTap;
  final bool showSave;
  final Widget? badge;
  const FeedPostCard({super.key, required this.item, this.onTap, this.onAuthorTap, this.showSave = true, this.badge});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final it = item;
    final saved = ref.watch(savedProvider.select((m) => m[it.id])) ?? it.saved;
    final value = it.isPaid ? formatPaise(it.valuePaise) : '${formatPaise(it.valuePaise)} value';
    return GlassCard(
      key: it.sponsored ? ValueKey('sponsored-${it.id}') : null,
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      padding: EdgeInsets.zero,
      color: it.sponsored ? b.primary.withValues(alpha: 0.06) : null,
      onTap: onTap == null
          ? null
          : () {
              if (it.boostId != null) ref.read(storeRepositoryProvider).boostEvent(it.boostId!, 'click').catchError((_) {});
              onTap!();
            },
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 8, 10),
            child: Row(
              children: [
                Expanded(
                  child: Pressable(
                    onTap: onAuthorTap,
                    semanticLabel: 'Open ${it.authorName}',
                    borderRadius: BorderRadius.circular(24),
                    child: Row(
                      children: [
                        PremiumRing(
                          size: 44,
                          premium: it.authorVerified,
                          child: PageAvatar(
                            url: it.authorLogo,
                            name: it.authorName,
                            seed: it.page?.id ?? it.brand.id,
                            radius: 20,
                            fallback: it.page?.avatarFallback,
                            category: it.page?.categoryKey ?? it.categoryKey ?? '',
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Flexible(
                                    child: Text(it.authorName, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                                  ),
                                  if (it.page?.tier != null)
                                    Padding(
                                      padding: const EdgeInsets.only(left: 4),
                                      child: TierBadge(tier: it.page!.tier, compact: true),
                                    )
                                  else if (it.authorVerified)
                                    Padding(
                                      padding: const EdgeInsets.only(left: 4),
                                      child: Icon(LucideIcons.badgeCheck, size: 14, color: b.info, semanticLabel: 'Verified'),
                                    ),
                                ],
                              ),
                              Text(
                                [
                                  if (it.sponsored) it.label ?? 'Sponsored' else fmtAgo(it.publishedAt),
                                  if (it.categoryKey != null && it.categoryKey!.isNotEmpty) it.categoryKey!,
                                ].join(' · '),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (showSave) SaveButton(saved: saved, onPressed: () => _toggle(context, ref)),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10),
            child: AspectRatio(
              aspectRatio: 4 / 3,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Hero(
                    tag: coverHeroTag(it.id),
                    child: it.coverUrl == null || it.coverUrl!.isEmpty
                        ? BrandedCoverPlaceholder(
                            seed: it.page?.id ?? it.brand.id,
                            title: it.authorName,
                            borderRadius: BorderRadius.circular(22),
                          )
                        : VelvetImage(
                            url: it.coverUrl,
                            fallback: AppImages.coverCategory(it.categoryKey),
                            borderRadius: BorderRadius.circular(22),
                          ),
                  ),
                  Positioned(
                    top: 10,
                    left: 10,
                    child: Wrap(
                      spacing: 6,
                      children: [
                        TypeBadge(type: it.type),
                        if (it.urgent) const GlassBadge(label: 'Urgent', icon: LucideIcons.alarmClock, rose: true),
                        if (it.featured) const GlassBadge(label: 'Featured', icon: LucideIcons.award),
                      ],
                    ),
                  ),
                  Positioned(
                    top: 10,
                    right: 10,
                    child: StatPill(icon: LucideIcons.sparkles, label: '${it.creditCost} credits', onMedia: true),
                  ),
                  if (it.hasApplied)
                    Positioned(
                      bottom: 10,
                      left: 10,
                      child: StatPill(icon: LucideIcons.checkCircle2, label: 'Applied', onMedia: true, color: b.success),
                    ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (badge != null) ...[badge!, const SizedBox(height: 8)],
                Text(it.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.titleLarge),
                const SizedBox(height: 6),
                Row(
                  children: [
                    Icon(LucideIcons.indianRupee, size: 16, color: b.primary),
                    const SizedBox(width: 4),
                    Flexible(
                      child: Text(
                        value,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: tt.titleMedium?.copyWith(color: b.primary, fontFeatures: const [FontFeature.tabularFigures()]),
                      ),
                    ),
                    const Spacer(),
                    Icon(LucideIcons.clock, size: 13, color: b.onSurfaceVariant),
                    const SizedBox(width: 4),
                    Text('Due ${fmtDay(it.deadline)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                  ],
                ),
                if (it.deliverables.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [for (final d in it.deliverables.take(4)) GlassBadge(label: d, icon: LucideIcons.clapperboard)],
                  ),
                ],
                const SizedBox(height: 12),
                Row(
                  children: [
                    Icon(LucideIcons.users, size: 14, color: b.onSurfaceVariant),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        '${it.slotsFilled}/${it.slots} slots · ${it.applicantsCount} applied',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                      ),
                    ),
                    const SizedBox(width: 12),
                    SizedBox(
                      width: 64,
                      child: AnimatedProgress(value: it.slots == 0 ? 0 : (it.slotsFilled / it.slots).clamp(0, 1).toDouble(), minHeight: 6),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _toggle(BuildContext context, WidgetRef ref) async {
    try {
      await ref.read(savedProvider.notifier).toggle(item);
      if (context.mounted) ref.read(pushServiceProvider).maybePromptAfterAction(context);
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }
}

class SaveButton extends StatelessWidget {
  final bool saved;
  final VoidCallback? onPressed;
  final double size;
  const SaveButton({super.key, required this.saved, this.onPressed, this.size = 44});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final reduce = VelvetMotion.reduce(context);
    return Semantics(
      button: true,
      toggled: saved,
      label: saved ? 'Saved' : 'Save',
      child: Pressable(
        onTap: onPressed,
        circle: true,
        child: SizedBox(
          width: size,
          height: size,
          child: SparkleBurst(
            active: saved,
            color: b.primary,
            child: Center(
              child: AnimatedSwitcher(
                duration: reduce ? VelvetMotion.reduced : VelvetMotion.enterSmall,
                switchInCurve: reduce ? Curves.linear : VelvetCurves.springBouncy,
                transitionBuilder: (child, a) => reduce
                    ? FadeTransition(opacity: a, child: child)
                    : ScaleTransition(
                        scale: Tween(begin: 0.6, end: 1.0).animate(a),
                        child: FadeTransition(opacity: a, child: child),
                      ),
                child: Icon(
                  saved ? Icons.bookmark_rounded : LucideIcons.bookmark,
                  key: ValueKey(saved),
                  size: 22,
                  color: saved ? b.primary : b.onSurfaceVariant,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class FollowButton extends StatelessWidget {
  final bool following;
  final bool busy;
  final VoidCallback? onPressed;
  const FollowButton({super.key, required this.following, this.busy = false, this.onPressed});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final reduce = VelvetMotion.reduce(context);
    final tt = Theme.of(context).textTheme;
    return Semantics(
      button: true,
      toggled: following,
      child: Pressable(
        onTap: busy ? null : onPressed,
        borderRadius: BorderRadius.circular(999),
        child: AnimatedContainer(
          duration: reduce ? VelvetMotion.reduced : VelvetMotion.enterSmall,
          curve: VelvetMotion.enter,
          height: 40,
          padding: const EdgeInsets.symmetric(horizontal: 18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(999),
            gradient: following ? null : LinearGradient(colors: [b.primary, b.accent]),
            color: following ? b.surfaceSolid.withValues(alpha: 0.7) : null,
            border: Border.all(color: following ? b.primary.withValues(alpha: 0.4) : Colors.transparent),
            boxShadow: following ? null : [BoxShadow(color: b.primary.withValues(alpha: 0.3), blurRadius: 14, offset: const Offset(0, 6))],
          ),
          alignment: Alignment.center,
          child: AnimatedSwitcher(
            duration: reduce ? VelvetMotion.reduced : VelvetMotion.enterSmall,
            transitionBuilder: (child, a) => reduce
                ? FadeTransition(opacity: a, child: child)
                : ScaleTransition(
                    scale: Tween(begin: 0.85, end: 1.0).animate(a),
                    child: FadeTransition(opacity: a, child: child),
                  ),
            child: Row(
              key: ValueKey(following),
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(following ? LucideIcons.check : LucideIcons.plus, size: 16, color: following ? b.primary : b.onPrimary),
                const SizedBox(width: 6),
                Text(following ? 'Following' : 'Follow', style: tt.labelLarge?.copyWith(color: following ? b.primary : b.onPrimary)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class FeedCardSkeleton extends StatelessWidget {
  const FeedCardSkeleton({super.key});

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.symmetric(horizontal: 16, vertical: 8),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            ShimmerSkeleton(width: 40, height: 40, borderRadius: BorderRadius.all(Radius.circular(20))),
            SizedBox(width: 10),
            Expanded(child: ShimmerSkeleton(height: 14)),
            SizedBox(width: 80),
          ],
        ),
        SizedBox(height: 12),
        AspectRatio(
          aspectRatio: 4 / 3,
          child: ShimmerSkeleton(borderRadius: BorderRadius.all(Radius.circular(22))),
        ),
        SizedBox(height: 12),
        ShimmerSkeleton(height: 18),
        SizedBox(height: 8),
        ShimmerSkeleton(width: 160, height: 14),
      ],
    ),
  );
}

class PageAvatarTile extends StatelessWidget {
  final PageSummary page;
  final VoidCallback? onTap;
  final Widget? trailing;
  const PageAvatarTile({super.key, required this.page, this.onTap, this.trailing});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
      padding: const EdgeInsets.all(12),
      onTap: onTap,
      child: Row(
        children: [
          PageAvatar(
            url: page.logoUrl,
            name: page.name,
            seed: page.id,
            radius: 24,
            fallback: page.avatarFallback,
            category: page.categoryKey,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(page.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium),
                    ),
                    if (page.verified)
                      Padding(
                        padding: const EdgeInsets.only(left: 4),
                        child: Icon(LucideIcons.badgeCheck, size: 14, color: b.info),
                      ),
                  ],
                ),
                Text(
                  '@${page.slug} · ${compactCount(page.followersCount)} followers',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
              ],
            ),
          ),
          trailing ?? Icon(LucideIcons.chevronRight, color: b.onSurfaceVariant),
        ],
      ),
    );
  }
}

String compactCount(int n) {
  if (n >= 1000000) return '${(n / 1000000).toStringAsFixed(n % 1000000 == 0 ? 0 : 1)}M';
  if (n >= 1000) return '${(n / 1000).toStringAsFixed(n % 1000 < 100 ? 0 : 1)}K';
  return '$n';
}
