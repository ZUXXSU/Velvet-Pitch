import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../store/store_widgets.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../assets/app_images.dart';
import '../theme/velvet_tokens.dart';
import '../widgets/async_view.dart';
import '../widgets/common.dart';
import '../widgets/feed_card.dart';
import '../widgets/mini_bar_chart.dart';
import '../widgets/page_avatar.dart';
import '../widgets/velvet/velvet.dart';
import '../../trustsafety/trustsafety_widgets.dart';

const insightRanges = [('7d', '7 days'), ('30d', '30 days'), ('90d', '90 days')];

List<(String, num)> bucketSeries(List<(DateTime?, num)> points, {int bars = 7}) {
  if (points.isEmpty) return const [];
  final size = (points.length / bars).ceil().clamp(1, points.length);
  final out = <(String, num)>[];
  for (var i = 0; i < points.length; i += size) {
    final chunk = points.sublist(i, (i + size).clamp(0, points.length));
    out.add((fmtDay(chunk.last.$1), chunk.fold<num>(0, (a, e) => a + e.$2)));
  }
  return out;
}

class InsightChartCard extends StatelessWidget {
  final String title;
  final String total;
  final List<(String, num)> data;
  const InsightChartCard({super.key, required this.title, required this.total, required this.data});
  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: GlassCard(
        blur: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(title, style: tt.titleMedium, overflow: TextOverflow.ellipsis),
                ),
                Text(total, style: tt.titleMedium?.copyWith(color: b.accent)),
              ],
            ),
            const SizedBox(height: 12),
            if (data.isEmpty || data.every((e) => e.$2 == 0))
              Text('No data for this range yet.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant))
            else
              MiniBarChart(data: data),
          ],
        ),
      ),
    );
  }
}

class SavedOpportunitiesScreen extends ConsumerWidget {
  const SavedOpportunitiesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final feed = ref.watch(savedFeedProvider);
    final ctrl = ref.read(savedFeedProvider.notifier);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Saved'),
      body: NotificationListener<ScrollNotification>(
        onNotification: (n) {
          if (n.metrics.axis == Axis.vertical && n.metrics.extentAfter < 600) ctrl.loadMore();
          return false;
        },
        child: GlassRefresh(
          onRefresh: () => ctrl.refresh(),
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              if (feed.loading && feed.items.isEmpty)
                SliverList.list(children: const [FeedCardSkeleton(), FeedCardSkeleton()])
              else if (feed.error != null && feed.items.isEmpty)
                SliverFillRemaining(
                  hasScrollBody: false,
                  child: ErrorView(error: feed.error!, onRetry: () => ctrl.refresh()),
                )
              else if (feed.items.isEmpty)
                const SliverFillRemaining(
                  hasScrollBody: false,
                  child: EmptyState(
                    icon: LucideIcons.bookmark,
                    image: AppImages.emptySearch,
                    title: 'Nothing saved yet',
                    subtitle: 'Tap the bookmark on any opportunity to keep it here.',
                  ),
                )
              else
                SliverList.builder(
                  itemCount: feed.items.length,
                  itemBuilder: (_, i) {
                    final it = feed.items[i];
                    return FeedPostCard(
                      key: ValueKey(it.id),
                      item: it,
                      onTap: () => context.push(Routes.creatorCampaign(it.id)),
                      onAuthorTap: it.page == null ? null : () => context.push(Routes.page(it.page!.slug)),
                    );
                  },
                ),
              if (feed.loadingMore) const SliverToBoxAdapter(child: FeedCardSkeleton()),
              const SliverToBoxAdapter(child: SizedBox(height: 32)),
            ],
          ),
        ),
      ),
    );
  }
}

class FollowingScreen extends ConsumerWidget {
  const FollowingScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(followingPagesProvider);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Following'),
      body: AsyncView<Paged<PageSummary>>(
        value: value,
        onRetry: () => ref.invalidate(followingPagesProvider),
        builder: (p) => p.data.isEmpty
            ? const EmptyState(
                icon: LucideIcons.users,
                image: AppImages.emptySearch,
                title: 'Not following anyone',
                subtitle: 'Follow brand pages to see their new opportunities first.',
              )
            : GlassRefresh(
                onRefresh: () => ref.refresh(followingPagesProvider.future),
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                  children: [
                    GlassCard(
                      blur: false,
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Column(
                        children: [
                          for (final s in p.data)
                            AvatarListTile(
                              leading: PageAvatar(
                                url: s.logoUrl,
                                name: s.name,
                                seed: s.slug,
                                radius: 22,
                                fallback: s.avatarFallback,
                                verified: s.verified,
                              ),
                              avatarSize: 44,
                              title: s.name,
                              subtitle: '${formatCount(s.followersCount)} followers',
                              trailing: const Icon(LucideIcons.chevronRight, size: 18),
                              onTap: () => context.push(Routes.page(s.slug)),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
      ),
    );
  }
}

class CreatorAnalyticsScreen extends ConsumerStatefulWidget {
  const CreatorAnalyticsScreen({super.key});
  @override
  ConsumerState<CreatorAnalyticsScreen> createState() => _CreatorAnalyticsScreenState();
}

class _CreatorAnalyticsScreenState extends ConsumerState<CreatorAnalyticsScreen> {
  String _range = '30d';
  @override
  Widget build(BuildContext context) {
    final value = ref.watch(creatorAnalyticsProvider(_range));
    ref.listen(creatorAnalyticsProvider(_range), (_, next) async {
      final e = next.error;
      if (e == null || paywallFromError(e) == null || _range == '30d') return;
      setState(() => _range = '30d');
      await maybePaywall(context, e);
    });
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Analytics'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          SegmentedPills<String>(segments: insightRanges, value: _range, onChanged: (v) => setState(() => _range = v)),
          const SizedBox(height: 12),
          const AudienceQualityCard(),
          const SizedBox(height: 12),
          AsyncView<CreatorAnalytics>(
            value: value,
            onRetry: () => ref.invalidate(creatorAnalyticsProvider(_range)),
            builder: (a) => Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: StatTile(icon: LucideIcons.eye, label: 'Views', value: formatCount(a.views)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: StatTile(icon: LucideIcons.heart, label: 'Eng. rate', value: '${a.engagementRate.toStringAsFixed(1)}%'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                InsightChartCard(title: 'Reach', total: formatCount(a.reach), data: bucketSeries([for (final p in a.series) (p.date, p.reach)])),
                InsightChartCard(
                  title: 'Engagement',
                  total: formatCount(a.engagement),
                  data: bucketSeries([for (final p in a.series) (p.date, p.engagement)]),
                ),
                InsightChartCard(
                  title: 'Earnings',
                  total: formatPaise(a.earningsPaise),
                  data: bucketSeries([for (final p in a.series) (p.date, p.earningsPaise / 100)]),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class MyReportsScreen extends ConsumerWidget {
  const MyReportsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(myReportsProvider);
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'My reports'),
      body: AsyncView<List<MyReport>>(
        value: value,
        onRetry: () => ref.invalidate(myReportsProvider),
        builder: (list) => list.isEmpty
            ? const EmptyState(
                icon: LucideIcons.flag,
                image: AppImages.emptySearch,
                title: 'No reports',
                subtitle: 'Reports you file about pages, campaigns or people show up here.',
              )
            : GlassRefresh(
                onRefresh: () => ref.refresh(myReportsProvider.future),
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                  children: [
                    for (final r in list)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: GlassCard(
                          blur: false,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      '${r.targetType[0].toUpperCase()}${r.targetType.substring(1)} · ${r.reason.replaceAll('_', ' ')}',
                                      style: Theme.of(context).textTheme.titleSmall,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  StatusChip(status: r.status),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text(
                                'Filed ${fmtDate(r.createdAt)}${r.resolvedAt == null ? '' : ' · Resolved ${fmtDate(r.resolvedAt)}'}',
                                style: TextStyle(color: b.onSurfaceVariant, fontSize: 12),
                              ),
                              if (r.outcome != null && r.outcome!.isNotEmpty) ...[const SizedBox(height: 6), Text(r.outcome!)],
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
      ),
    );
  }
}

class CompetitorInsightsCard extends ConsumerWidget {
  final String? category;
  const CompetitorInsightsCard({super.key, this.category});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(competitorInsightsProvider(category));
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return value.maybeWhen(
      data: (c) => Padding(
        padding: const EdgeInsets.only(top: 16),
        child: GlassCard(
          blur: false,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Brand activity · last ${c.windowDays} days', style: tt.titleMedium),
              const SizedBox(height: 8),
              Text(
                '${c.campaigns} campaigns · median ${formatPaise(c.medianBudgetPaise)} · ${c.avgApplicantsPerCampaign.toStringAsFixed(1)} applicants avg',
                style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
              ),
              if (c.contentMix.isNotEmpty) ...[
                const SizedBox(height: 12),
                MiniBarChart(data: [for (final m in c.contentMix) (m.$1, m.$2)], height: 110),
              ],
              for (final t in c.topBrands)
                AvatarListTile(
                  leading: PageAvatar(name: t.name, radius: 20),
                  avatarSize: 40,
                  title: t.name,
                  subtitle: '${t.campaigns} campaigns · avg ${formatPaise(t.avgBudgetPaise)}',
                ),
            ],
          ),
        ),
      ),
      orElse: () => const SizedBox.shrink(),
    );
  }
}
