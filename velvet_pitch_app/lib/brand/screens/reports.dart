import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/mini_bar_chart.dart';
import '../sheets/export_sheet.dart';

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({super.key});
  @override
  ConsumerState<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends ConsumerState<ReportsScreen> {
  static const _pageSize = 10;
  String _range = '7d';
  int _page = 1;

  CampaignReportsQuery get _query => (range: _range, sort: null, page: _page, pageSize: _pageSize);

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final dash = ref.watch(brandDashboardProvider(_range));
    final reports = ref.watch(campaignReportsProvider(_query));
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: VelvetAppBar(
        title: 'Reports',
        showBack: false,
        actions: [
          CircleIconButton(
            icon: LucideIcons.download,
            tooltip: 'Export',
            onPressed: () => ExportSheet.show(context, scope: 'brand_campaign'),
          ),
        ],
      ),
      body: GlassRefresh(
        onRefresh: () async {
          ref.invalidate(brandDashboardProvider(_range));
          ref.invalidate(campaignReportsProvider);
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, FloatingPillNav.reservedHeight + 12),
          children: [
            SegmentedPills<String>(
              segments: const [('7d', '7 days'), ('30d', '30 days'), ('90d', '90 days'), ('all', 'All')],
              value: _range,
              onChanged: (v) => setState(() {
                _range = v;
                _page = 1;
              }),
            ),
            const SizedBox(height: 12),
            AsyncView<BrandDashboard>(
              value: dash,
              onRetry: () => ref.invalidate(brandDashboardProvider(_range)),
              builder: (d) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  GlassCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Total reach', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
                        const SizedBox(height: 4),
                        CountUpText(formatCount(d.kpis.totalReach), style: tt.displaySmall),
                        const SizedBox(height: 16),
                        if (d.weeklyReach.isNotEmpty)
                          MiniBarChart(data: <(String, num)>[for (final w in d.weeklyReach) (w.day, w.value)], color: b.accent),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  GridView(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      mainAxisSpacing: 8,
                      crossAxisSpacing: 8,
                      mainAxisExtent: MediaQuery.textScalerOf(context).scale(128),
                    ),
                    children: [
                      StatTile(icon: LucideIcons.heart, label: 'Engagement', value: formatCount(d.kpis.totalEngagement)),
                      StatTile(icon: LucideIcons.send, label: 'Applicants', value: formatCount(d.kpis.totalApplicants)),
                      StatTile(icon: LucideIcons.users, label: 'Active creators', value: '${d.kpis.activeCreators}'),
                      StatTile(icon: LucideIcons.megaphone, label: 'Live campaigns', value: '${d.kpis.liveCampaigns}'),
                      StatTile(icon: LucideIcons.indianRupee, label: 'Spend this month', value: formatPaise(d.kpis.spendMtdPaise)),
                    ],
                  ),
                ],
              ),
            ),
            const SectionHeader(title: 'By campaign'),
            AsyncView<Paged<CampaignReport>>(
              value: reports,
              onRetry: () => ref.invalidate(campaignReportsProvider),
              builder: (paged) => paged.data.isEmpty
                  ? const EmptyState(icon: LucideIcons.barChart2, title: 'No reports yet', subtitle: 'Reports appear once creators post.')
                  : Column(
                      children: [
                        for (final r in paged.data)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: GlassCard(
                              blur: false,
                              padding: const EdgeInsets.all(16),
                              onTap: () => context.push(Routes.brandCampaign(r.campaignId)),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium),
                                  const SizedBox(height: 10),
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      StatPill(icon: LucideIcons.users, label: formatCount(r.reach)),
                                      StatPill(icon: LucideIcons.heart, label: formatCount(r.engagement)),
                                      StatPill(icon: LucideIcons.zap, label: '${r.ctr.toStringAsFixed(1)}% CTR'),
                                      StatPill(icon: LucideIcons.video, label: '${r.posts} posts'),
                                      if (r.cpePaise > 0) StatPill(icon: LucideIcons.indianRupee, label: '${formatPaise(r.cpePaise)} CPE'),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                        if (paged.total > paged.pageSize)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Row(
                              children: [
                                Expanded(
                                  child: PillButton(
                                    label: 'Previous',
                                    secondary: true,
                                    trailingIcon: LucideIcons.arrowLeft,
                                    onPressed: _page > 1 ? () => setState(() => _page -= 1) : null,
                                  ),
                                ),
                                Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 12),
                                  child: Text('$_page / ${(paged.total / paged.pageSize).ceil()}', style: tt.labelLarge),
                                ),
                                Expanded(
                                  child: PillButton(
                                    label: 'Next',
                                    secondary: true,
                                    trailingIcon: LucideIcons.arrowRight,
                                    onPressed: paged.hasMore ? () => setState(() => _page += 1) : null,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
