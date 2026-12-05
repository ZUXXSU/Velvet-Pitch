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

class CreatorDashboardScreen extends ConsumerWidget {
  const CreatorDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: VelvetAppBar(
        title: 'Dashboard',
        showBack: false,
        actions: [
          VelvetAction(icon: LucideIcons.chartColumn, label: 'Analytics', onPressed: () => context.push(Routes.creatorAnalytics)),
        ],
        more: [
          VelvetAction(icon: LucideIcons.wallet, label: 'Payouts', onPressed: () => context.push(Routes.payouts)),
          VelvetAction(icon: LucideIcons.gem, label: 'Gems & store', onPressed: () => context.push(Routes.store)),
        ],
      ),
      body: AsyncView<CreatorDashboard>(
        value: ref.watch(creatorDashboardProvider),
        onRetry: () => ref.invalidate(creatorDashboardProvider),
        builder: (d) => GlassRefresh(onRefresh: () => ref.refresh(creatorDashboardProvider.future), child: _body(context, d)),
      ),
    );
  }

  Widget _body(BuildContext context, CreatorDashboard d) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, FloatingPillNav.reservedHeight + 12),
      children: [
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Lifetime earnings', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
              const SizedBox(height: 6),
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: CountUpText(formatPaise(d.totalRevenuePaise), maxLines: 1, style: tt.displaySmall),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  StatPill(icon: LucideIcons.clipboardCheck, label: '${d.lifetimeCampaigns} campaigns'),
                  StatPill(icon: LucideIcons.timer, label: '${d.timeSavedHours}h saved'),
                ],
              ),
              const SizedBox(height: 16),
              PillButton(
                label: 'View payouts',
                secondary: true,
                trailingIcon: LucideIcons.wallet,
                onPressed: () => context.push(Routes.payouts),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: StatTile(icon: LucideIcons.clipboardCheck, label: 'Campaigns', value: '${d.lifetimeCampaigns}'),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: StatTile(icon: LucideIcons.timer, label: 'Time saved', value: '${d.timeSavedHours}h'),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: StatTile(icon: LucideIcons.badgeCheck, label: 'Trust', value: '${d.trustScore}'),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Text('Monthly earnings', style: tt.titleLarge),
        const SizedBox(height: 8),
        GlassCard(
          child: d.monthlyEarnings.isEmpty
              ? Text('No earnings yet', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant))
              : MiniBarChart(data: [for (final m in d.monthlyEarnings) (m.month, m.valuePaise / 100)]),
        ),
        const SizedBox(height: 16),
        Text('Recent activity', style: tt.titleLarge),
        const SizedBox(height: 8),
        if (d.activity.isEmpty)
          GlassCard(
            child: Text('Nothing here yet — apply to a campaign to get started.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
          )
        else
          GlassCard(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Column(
              children: [
                for (final a in d.activity)
                  AvatarListTile(
                    leading: _IconDot(icon: LucideIcons.zap, color: b.accent),
                    title: a.text,
                    time: fmtAgo(a.at),
                    avatarSize: 44,
                  ),
              ],
            ),
          ),
      ],
    );
  }
}

class _IconDot extends StatelessWidget {
  final IconData icon;
  final Color color;
  const _IconDot({required this.icon, required this.color});
  @override
  Widget build(BuildContext context) => Container(
    width: 44,
    height: 44,
    decoration: BoxDecoration(color: color.withValues(alpha: 0.15), shape: BoxShape.circle),
    child: Icon(icon, size: 18, color: color),
  );
}
