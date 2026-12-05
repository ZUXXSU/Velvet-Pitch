import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../widgets/velvet/velvet.dart';
import 'store_widgets.dart';
import 'subscription_screens.dart';
import '../../l10n/l10n.dart';

class StoreHubScreen extends ConsumerWidget {
  const StoreHubScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final t = context.tokens;
    final creator = ref.watch(sessionProvider.select((s) => s.role)) == 'creator';
    final ents = ref.watch(entitlementsProvider).value;
    final cat = ref.watch(catalogProvider).value;
    final credits = creator ? ref.watch(creditsProvider).value : null;
    var bestYearly = 0;
    for (final p in cat?.plans ?? const []) {
      for (final pr in p.prices) {
        if (pr.period.contains('year') && pr.discountPct > bestYearly) bestYearly = pr.discountPct;
      }
    }
    final paidPlan = (ents?.planRank ?? 0) > 0;
    final cards = <_HubItem>[
      _HubItem(
        'Subscription',
        ents == null ? 'Unlock more with Velvet plans' : 'You are on ${ents.planName}',
        paidPlan ? 'Manage plan' : 'Upgrade',
        LucideIcons.crown,
        [b.primary, b.accent],
        paidPlan ? Routes.manageSubscription : Routes.plans,
        badge: bestYearly > 0 ? 'Yearly saves $bestYearly%' : 'Yearly is best value',
      ),
      _HubItem('Buy gems', 'Spend on boosts and perks', 'Shop gems', LucideIcons.gem, [b.accent, t.info.color], Routes.gems),
      if (creator)
        _HubItem(
          'Buy credits',
          credits == null ? 'Apply to more campaigns' : '${credits.balance} credits left',
          'Top up',
          LucideIcons.sparkles,
          [t.warning.color, b.primary],
          Routes.buyCredits,
        ),
      _HubItem('Boosts', 'Get seen first, get chosen first', 'Boost now', LucideIcons.rocket, [t.barter.color, b.primary], Routes.boosts),
      _HubItem('Rewards & streaks', 'Daily check-ins and achievements', 'Claim', LucideIcons.flame, [
        t.warning.color,
        b.live,
      ], Routes.rewards),
      _HubItem('Leaderboard', 'See who is glowing brightest', 'View', LucideIcons.trophy, [b.warning, b.primary], Routes.leaderboard),
      _HubItem('Refer & earn', 'Invite friends, both get gems', 'Invite', LucideIcons.gift, [t.success.color, b.accent], Routes.referrals),
      _HubItem('Order history', 'Receipts for every purchase', 'View', LucideIcons.receipt, [b.accent, b.primary], Routes.orders),
      _HubItem('Wallet history', 'Every gem in and out', 'View', LucideIcons.history, [t.info.color, b.primary], Routes.wallet),
    ];
    return GradientScaffold(
      appBar: VelvetAppBar(title: context.l10n.storeTitle, actions: const [GemBalancePill(), SizedBox(width: 8)]),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 120),
        children: [
          const StaggerIn(child: _Hero()),
          const OffersCarousel(padding: EdgeInsets.only(top: 12)),
          const SizedBox(height: 8),
          for (var i = 0; i < cards.length; i++)
            StaggerIn(
              index: i + 1,
              child: _HubCard(item: cards[i]),
            ),
        ],
      ),
    );
  }
}

class _HubItem {
  final String title;
  final String subtitle;
  final String cta;
  final IconData icon;
  final List<Color> colors;
  final String route;
  final String? badge;
  const _HubItem(this.title, this.subtitle, this.cta, this.icon, this.colors, this.route, {this.badge});
}

class _Hero extends StatefulWidget {
  const _Hero();
  @override
  State<_Hero> createState() => _HeroState();
}

class _HeroState extends State<_Hero> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 6))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final reduce = MediaQuery.of(context).disableAnimations;
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) {
        final v = reduce ? 0.0 : _c.value;
        final a = v * 2 * math.pi;
        return Container(
          constraints: const BoxConstraints(minHeight: 150),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(28),
            gradient: LinearGradient(
              begin: Alignment(math.cos(a), math.sin(a)),
              end: Alignment(-math.cos(a), -math.sin(a)),
              colors: [...b.primaryGradient, b.accent],
            ),
            boxShadow: b.shadow,
          ),
          child: Stack(
            alignment: Alignment.centerLeft,
            children: [
              for (var i = 0; i < 6; i++)
                Positioned(
                  left: 20.0 + i * 52,
                  top: 18 + 40 * (0.5 + 0.5 * math.sin(a + i)),
                  child: Opacity(
                    opacity: 0.35 + 0.35 * (0.5 + 0.5 * math.cos(a * 2 + i)),
                    child: Icon(LucideIcons.sparkle, size: 10.0 + (i % 3) * 5, color: b.onPrimary),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Velvet Store',
                            style: tt.headlineSmall?.copyWith(color: b.onPrimary, fontWeight: FontWeight.w800),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Plans, gems, credits and boosts in one place',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: tt.bodyMedium?.copyWith(color: b.onPrimary.withValues(alpha: 0.9)),
                          ),
                        ],
                      ),
                    ),
                    Transform.scale(scale: 1 + 0.08 * math.sin(a * 2), child: const GemIcon(size: 64)),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _HubCard extends StatelessWidget {
  final _HubItem item;
  const _HubCard({required this.item});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(16),
      onTap: () => context.push(item.route),
      child: Row(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(18),
              gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: item.colors),
              boxShadow: [BoxShadow(color: item.colors.first.withValues(alpha: 0.35), blurRadius: 16, offset: const Offset(0, 6))],
            ),
            child: Icon(item.icon, color: Colors.white, size: 26),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(item.title, style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 2),
                Text(
                  item.subtitle,
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
                if (item.badge != null) ...[const SizedBox(height: 6), StatPill(icon: LucideIcons.badgePercent, label: item.badge!)],
              ],
            ),
          ),
          const SizedBox(width: 8),
          Flexible(
            flex: 0,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 120),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Flexible(
                    child: Text(
                      item.cta,
                      style: tt.labelLarge?.copyWith(color: b.primary),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  Icon(LucideIcons.chevronRight, size: 18, color: b.primary),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
