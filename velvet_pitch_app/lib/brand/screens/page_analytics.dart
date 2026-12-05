import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../shared/store/store_widgets.dart';
import '../../core/providers/providers.dart';
import '../../shared/insights/insights_screens.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/velvet/velvet.dart';

class PageAnalyticsScreen extends ConsumerStatefulWidget {
  final String pageId;
  const PageAnalyticsScreen({super.key, required this.pageId});
  @override
  ConsumerState<PageAnalyticsScreen> createState() => _PageAnalyticsScreenState();
}

class _PageAnalyticsScreenState extends ConsumerState<PageAnalyticsScreen> {
  String _range = '30d';
  @override
  Widget build(BuildContext context) {
    final key = (widget.pageId, _range);
    final value = ref.watch(pageAnalyticsProvider(key));
    ref.listen(pageAnalyticsProvider(key), (_, next) async {
      final e = next.error;
      if (e == null || paywallFromError(e) == null || _range == '30d') return;
      setState(() => _range = '30d');
      await maybePaywall(context, e);
    });
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Page analytics'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          SegmentedPills<String>(segments: insightRanges, value: _range, onChanged: (v) => setState(() => _range = v)),
          const SizedBox(height: 16),
          AsyncView<PageAnalytics>(
            value: value,
            onRetry: () => ref.invalidate(pageAnalyticsProvider(key)),
            loading: const Column(
              children: [
                Row(
                  children: [
                    Expanded(child: ShimmerSkeleton(height: 88)),
                    SizedBox(width: 12),
                    Expanded(child: ShimmerSkeleton(height: 88)),
                  ],
                ),
                SizedBox(height: 16),
                ShimmerSkeleton(height: 200),
                SizedBox(height: 16),
                ShimmerSkeleton(height: 200),
              ],
            ),
            builder: (a) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: StaggerIn.list([
                Row(
                  children: [
                    Expanded(
                      child: StatTile(icon: LucideIcons.users, label: 'Followers', value: formatCount(a.followersTotal)),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: StatTile(icon: LucideIcons.eye, label: 'Page views', value: formatCount(a.viewsTotal)),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                InsightChartCard(
                  title: 'New followers',
                  total: '+${formatCount(a.followers.fold(0, (s, e) => s + e.$3))}',
                  data: bucketSeries([for (final f in a.followers) (f.$1, f.$3)]),
                ),
                InsightChartCard(title: 'Views', total: formatCount(a.viewsTotal), data: bucketSeries(a.views)),
                const SectionHeader(title: 'Campaigns'),
                if (a.campaigns.isEmpty)
                  const EmptyState(
                    icon: LucideIcons.megaphone,
                    title: 'No campaigns in this range',
                    subtitle: 'Launch a campaign from this page to see its performance here.',
                  ),
                for (final c in a.campaigns)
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
                                child: Text(c.title, style: tt.titleSmall, overflow: TextOverflow.ellipsis),
                              ),
                              StatusChip(status: c.status),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            '${c.applicantsCount} applicants · ${c.slotsFilled}/${c.slots} slots · ${c.posts} posts\n'
                            '${formatCount(c.views)} views · ${formatCount(c.reach)} reach · ${c.engagementRate.toStringAsFixed(1)}% eng.',
                            style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                          ),
                        ],
                      ),
                    ),
                  ),
              ]),
            ),
          ),
        ],
      ),
    );
  }
}
