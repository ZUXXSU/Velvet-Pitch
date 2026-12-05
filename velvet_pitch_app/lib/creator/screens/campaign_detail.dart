import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../discovery/discovery_providers.dart';
import '../../discovery/discovery_widgets.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/feed_card.dart';
import '../../shared/widgets/trust_widgets.dart';
import '../sheets/apply_sheet.dart';
import '../../shared/widgets/page_avatar.dart';

class CampaignDetailScreen extends ConsumerWidget {
  final String campaignId;
  const CampaignDetailScreen({super.key, required this.campaignId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final campaign = ref.watch(campaignProvider(campaignId));
    final c = campaign.value;
    return GradientScaffold(
      appBar: c == null ? const VelvetAppBar(title: 'Campaign') : null,
      body: AsyncView<Campaign>(
        value: campaign,
        onRetry: () => ref.invalidate(campaignProvider(campaignId)),
        builder: (c) => GlassRefresh(
          onRefresh: () async {
            ref.invalidate(campaignProvider(campaignId));
            try {
              await ref.read(campaignProvider(campaignId).future);
            } catch (_) {}
          },
          child: _Body(campaign: c),
        ),
      ),
      bottomNavigationBar: c == null ? null : _ApplyBar(campaign: c),
    );
  }
}

class _ApplyBar extends ConsumerWidget {
  final Campaign campaign;
  const _ApplyBar({required this.campaign});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = campaign;
    final applied = c.hasApplied == true;
    final open = c.status == 'live';
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
        child: PillButton(
          label: applied
              ? 'Applied'
              : open
              ? 'Apply · ${c.creditCost} credits'
              : 'Not accepting applications',
          trailingIcon: applied ? LucideIcons.check : LucideIcons.send,
          onPressed: applied || !open
              ? null
              : () async {
                  if (!await guardLimited(context, ref) || !context.mounted) return;
                  await showModalBottomSheet<void>(
                    context: context,
                    backgroundColor: Colors.transparent,
                    isScrollControlled: true,
                    builder: (_) => ApplySheet(campaign: c),
                  );
                },
        ),
      ),
    );
  }
}

class _Body extends ConsumerWidget {
  final Campaign campaign;
  const _Body({required this.campaign});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final c = campaign;
    final crit = c.criteria;
    final lookups = ref.watch(lookupsProvider).value;
    final top = MediaQuery.paddingOf(context).top;

    final criteria = <(IconData, String, String)>[
      if (crit.category != null) (LucideIcons.folderTree, 'Category', lookups?.categoryLabel(crit.category) ?? crit.category!),
      if (crit.tiers.isNotEmpty) (LucideIcons.lineChart, 'Tier', crit.tiers.join(', ')),
      if (crit.languages.isNotEmpty) (LucideIcons.globe, 'Language', crit.languages.join(', ')),
      if (crit.locations.isNotEmpty) (LucideIcons.mapPin, 'Location', crit.locations.join(', ')),
      if (crit.minFollowers != null) (LucideIcons.users, 'Min followers', formatCount(crit.minFollowers!)),
      if (crit.minEngagement != null) (LucideIcons.heart, 'Min engagement', '${crit.minEngagement}%'),
    ];

    return CustomScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        SliverToBoxAdapter(
          child: AnnotatedRegion<SystemUiOverlayStyle>(
            value: SystemUiOverlayStyle.light,
            child: SizedBox(
              height: 320 + top,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Hero(
                    tag: coverHeroTag(c.id),
                    child: VelvetImage(
                      url: c.coverUrl,
                      fallback: AppImages.coverCategory(c.category),
                      borderRadius: const BorderRadius.vertical(bottom: Radius.circular(32)),
                    ),
                  ),
                  const ClipRRect(
                    borderRadius: BorderRadius.vertical(bottom: Radius.circular(32)),
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [Colors.black38, Colors.transparent, Colors.black87],
                          stops: [0, 0.4, 1],
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    top: top + 12,
                    left: 20,
                    right: 20,
                    child: Row(
                      children: [
                        CircleIconButton(
                          icon: LucideIcons.chevronLeft,
                          tooltip: 'Back',
                          background: b.surfaceSolid.withValues(alpha: 0.85),
                          onPressed: () => Navigator.of(context).maybePop(),
                        ),
                        const Spacer(),
                        if (c.status == 'live')
                          const Flexible(
                            child: Padding(
                              padding: EdgeInsets.symmetric(horizontal: 12),
                              child: FittedBox(fit: BoxFit.scaleDown, child: LivePill()),
                            ),
                          ),
                        CircleIconButton(
                          icon: LucideIcons.flag,
                          tooltip: 'Report campaign',
                          background: b.surfaceSolid.withValues(alpha: 0.85),
                          onPressed: () => showReportSheet(context, targetType: 'campaign', targetId: c.id, targetName: c.title),
                        ),
                      ],
                    ),
                  ),
                  Positioned(
                    left: 20,
                    right: 20,
                    bottom: 20,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            TypeBadge(type: c.type),
                            if (ref.watch(campaignMatchProvider(c.id)).value case final m?) MatchChip(match: m, onTap: () => showWhyMatch(context, m, title: c.title)),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text(
                          c.title,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: tt.headlineMedium?.copyWith(
                            color: Colors.white,
                            shadows: const [Shadow(color: Colors.black45, blurRadius: 6)],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
          sliver: SliverList.list(
            children: [
              Pressable(
                onTap: c.page == null ? null : () => context.push(Routes.page(c.page!.slug)),
                semanticLabel: c.page == null ? null : 'Open ${c.page!.name}',
                borderRadius: BorderRadius.circular(24),
                child: Row(
                  children: [
                    Hero(
                      tag: c.page == null ? 'brand-logo-${c.id}' : pageLogoHeroTag(c.page!.slug),
                      child: PageAvatar(
                        url: c.page?.logoUrl ?? c.brand.logoUrl,
                        name: c.page?.name ?? c.brand.name,
                        seed: c.page?.id ?? c.brand.id,
                        fallback: c.page?.avatarFallback,
                        category: c.page?.categoryKey ?? c.category,
                        radius: 24,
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
                                child: Text(
                                  c.page?.name ?? c.brand.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: tt.titleLarge?.copyWith(fontSize: 16),
                                ),
                              ),
                              if (c.page?.verified ?? c.brand.verified)
                                Padding(
                                  padding: const EdgeInsets.only(left: 4),
                                  child: Icon(LucideIcons.badgeCheck, size: 16, color: b.info),
                                ),
                            ],
                          ),
                          if (c.brand.city.isNotEmpty) Text(c.brand.city, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                        ],
                      ),
                    ),
                    if (c.brand.rating != null)
                      StatPill(icon: LucideIcons.star, label: c.brand.rating!.toStringAsFixed(1), color: b.warning),
                    if (c.page != null) Icon(LucideIcons.chevronRight, color: b.onSurfaceVariant),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: StatTile(
                      icon: LucideIcons.indianRupee,
                      label: c.isPaid ? 'Budget' : 'Product value',
                      value: formatPaise(c.valuePaise),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: StatTile(icon: LucideIcons.calendarCheck, label: 'Deadline', value: fmtDay(c.deadline)),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: StatTile(icon: LucideIcons.users, label: 'Slots', value: '${c.slotsFilled}/${c.slots}'),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  StatPill(icon: LucideIcons.video, label: c.contentType),
                  StatPill(icon: LucideIcons.userPlus, label: '${c.applicantsCount} applied'),
                  StatPill(icon: LucideIcons.sparkles, label: '${c.creditCost} credits'),
                ],
              ),
              if (c.deliverables.isNotEmpty) ...[
                const SizedBox(height: 8),
                const SectionHeader(title: 'Deliverables'),
                GlassCard(
                  child: Column(
                    children: [
                      for (var i = 0; i < c.deliverables.length; i++) ...[
                        if (i > 0) const SizedBox(height: 12),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(LucideIcons.checkCircle2, size: 20, color: b.success),
                            const SizedBox(width: 10),
                            Expanded(child: Text(c.deliverables[i], style: tt.bodyLarge)),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ],
              if (criteria.isNotEmpty) ...[
                const SizedBox(height: 8),
                const SectionHeader(title: 'Creator criteria'),
                GlassCard(
                  child: Column(
                    children: [
                      for (var i = 0; i < criteria.length; i++) ...[
                        if (i > 0) const SizedBox(height: 12),
                        _row(context, criteria[i].$1, criteria[i].$2, criteria[i].$3),
                      ],
                    ],
                  ),
                ),
              ],
              if (c.guidelines.trim().isNotEmpty) ...[
                const SizedBox(height: 8),
                const SectionHeader(title: 'Guidelines'),
                GlassCard(child: Text(c.guidelines, style: tt.bodyLarge)),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _row(BuildContext c, IconData i, String k, String v) {
    final b = c.velvet;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(i, size: 18, color: b.onSurfaceVariant),
        const SizedBox(width: 10),
        Text('$k: ', style: const TextStyle(fontWeight: FontWeight.w600)),
        Expanded(child: Text(v)),
      ],
    );
  }
}
