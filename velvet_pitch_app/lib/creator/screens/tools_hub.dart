import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/velvet/velvet.dart';

class ToolsHubScreen extends StatelessWidget {
  const ToolsHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final b = context.velvet;
    final tools = <_Tool>[
      _Tool('Store', 'Plans, gems, credits & boosts', LucideIcons.shoppingBag, b.primary, Routes.store),
      _Tool('Portfolio PDF', 'Export beautiful decks', LucideIcons.fileDown, b.accent, Routes.portfolio),
      _Tool('Rate Card', 'Generate a branded commercial', LucideIcons.fileText, t.warning.color, Routes.rateCard),
      _Tool('Invoices', 'Auto-populated invoicing', LucideIcons.receipt, t.success.color, Routes.invoices),
      _Tool('Saved searches', 'Alerts for new campaigns', LucideIcons.bellRing, b.primary, Routes.savedSearches),
      _Tool('Collab showcase', 'Choose what shows on your profile', LucideIcons.trophy, b.accent, Routes.showcase),
      _Tool('Analytics', 'Reach, engagement & earnings', LucideIcons.chartColumn, b.accent, Routes.creatorAnalytics),
      _Tool('Hashtag Intel', 'Winning tags for your niche', LucideIcons.hash, t.barter.color, Routes.hashtags),
      _Tool('Payouts', 'Track earnings & UTRs', LucideIcons.wallet, t.info.color, Routes.payouts),
      _Tool('Payment protection', 'Escrow held for your collabs', LucideIcons.shieldCheck, t.success.color, Routes.escrows),
      _Tool('KYC', 'Verify to get paid', LucideIcons.shieldCheck, t.success.color, Routes.kyc),
      _Tool('Social accounts', 'Connect Instagram & YouTube', LucideIcons.link, b.accent, Routes.socials),
      _Tool('Credits', 'Free monthly application credits', LucideIcons.sparkles, t.warning.color, Routes.credits),
      _Tool('Media kit', 'Shareable kit & PDF', LucideIcons.presentation, b.primary, Routes.mediaKit),
      _Tool('Calendar', 'Plan posts & deadlines', LucideIcons.calendarDays, t.info.color, Routes.contentCalendar),
      _Tool('Earnings', 'FY totals, tax & exports', LucideIcons.indianRupee, t.success.color, Routes.earnings),
      _Tool('Link in bio', 'Your links, themed', LucideIcons.link2, b.accent, Routes.linkInBio),
    ];
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: const VelvetAppBar(title: 'Creator tools', showBack: false),
      body: CustomScrollView(
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
            sliver: SliverToBoxAdapter(child: _HeroTool(onTap: () => context.push(Routes.hashtags))),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, FloatingPillNav.reservedHeight + 12),
            sliver: SliverGrid(
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                mainAxisExtent: 170 * MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.4),
              ),
              delegate: SliverChildListDelegate([for (final tool in tools) _ToolTile(tool: tool)]),
            ),
          ),
        ],
      ),
    );
  }
}

class _Tool {
  final String title;
  final String subtitle;
  final IconData icon;
  final Color color;
  final String route;
  const _Tool(this.title, this.subtitle, this.icon, this.color, this.route);
}

class _HeroTool extends StatelessWidget {
  final VoidCallback onTap;
  const _HeroTool({required this.onTap});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GlassCard(
      onTap: onTap,
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Hashtag intelligence', style: tt.headlineSmall),
                const SizedBox(height: 6),
                Text(
                  'See which tags lift your views — and what competitors use.',
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Image.asset(
            AppImages.hashtagIntel,
            width: 88,
            height: 88,
            fit: BoxFit.contain,
            errorBuilder: (_, __, ___) => Icon(LucideIcons.hash, size: 48, color: b.accent),
          ),
        ],
      ),
    );
  }
}

class _ToolTile extends StatelessWidget {
  final _Tool tool;
  const _ToolTile({required this.tool});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GlassCard(
      padding: const EdgeInsets.all(16),
      onTap: () => context.push(tool.route),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(color: tool.color.withValues(alpha: 0.15), shape: BoxShape.circle),
            child: Icon(tool.icon, size: 24, color: tool.color),
          ),
          const Spacer(),
          Text(tool.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleLarge?.copyWith(fontSize: 16)),
          const SizedBox(height: 4),
          Text(
            tool.subtitle,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
          ),
        ],
      ),
    );
  }
}
