import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/mini_bar_chart.dart';

class PostTrackingScreen extends ConsumerWidget {
  final String applicationId;
  const PostTrackingScreen({super.key, required this.applicationId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final app = ref.watch(creatorApplicationProvider(applicationId));
    final metrics = ref.watch(applicationMetricsProvider(applicationId));
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Live tracking',
        actions: [
          CircleIconButton(
            icon: LucideIcons.refreshCw,
            tooltip: 'Refresh',
            onPressed: () => ref.invalidate(applicationMetricsProvider(applicationId)),
          ),
        ],
      ),
      body: AsyncView<Application>(
        value: app,
        onRetry: () => ref.invalidate(creatorApplicationProvider(applicationId)),
        builder: (a) => AsyncView<PostMetrics>(
          value: metrics,
          onRetry: () => ref.invalidate(applicationMetricsProvider(applicationId)),
          builder: (m) => _Body(app: a, m: m),
        ),
      ),
    );
  }
}

class _Body extends StatelessWidget {
  final Application app;
  final PostMetrics m;
  const _Body({required this.app, required this.m});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final daily = <(String, num)>[for (final d in m.daily) (DateFormat('d/M').format(d.date), d.views)];
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
      children: [
        MediaCard(
          imageUrl: app.campaign.coverUrl,
          fallbackAsset: AppImages.coverCategory(app.campaign.category),
          topRight: [
            if (app.status == 'live') const LivePill(),
            StatPill(icon: LucideIcons.eye, label: formatCount(m.views), onMedia: true),
          ],
          bottomStats: [
            StatPill(icon: LucideIcons.heart, label: formatCount(m.likes), onMedia: true),
            StatPill(icon: LucideIcons.messageCircle, label: formatCount(m.comments), onMedia: true),
            if (m.saves != null) StatPill(icon: LucideIcons.star, label: formatCount(m.saves!), onMedia: true),
          ],
          footer: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(app.campaign.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.titleLarge),
              const SizedBox(height: 4),
              Text('Updated ${fmtDate(m.capturedAt)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
            ],
          ),
        ),
        const SizedBox(height: 12),
        GridView(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: MediaQuery.sizeOf(context).width < 360 ? 2 : 3,
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            mainAxisExtent: 140 * MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.4),
          ),
          children: [
            StatTile(icon: LucideIcons.eye, label: 'Views', value: formatCount(m.views)),
            StatTile(icon: LucideIcons.heart, label: 'Likes', value: formatCount(m.likes)),
            StatTile(icon: LucideIcons.messageCircle, label: 'Comments', value: formatCount(m.comments)),
            StatTile(icon: LucideIcons.share2, label: 'Shares', value: formatCount(m.shares ?? 0)),
            StatTile(icon: LucideIcons.users, label: 'Reach', value: formatCount(m.reach ?? 0)),
            StatTile(icon: LucideIcons.zap, label: 'Engagement', value: '${m.engagementRate.toStringAsFixed(1)}%'),
          ],
        ),
        if (daily.length > 1) ...[
          const SectionHeader(title: 'Daily views'),
          GlassCard(
            blur: false,
            child: MiniBarChart(data: daily, color: b.accent),
          ),
        ],
        const SizedBox(height: 16),
        if (app.liveLink != null)
          PillButton(label: 'Open post', trailingIcon: LucideIcons.externalLink, onPressed: () => openExternal(context, app.liveLink!)),
      ],
    );
  }
}
