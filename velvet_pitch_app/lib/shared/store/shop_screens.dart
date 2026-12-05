import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/purchases/purchase_service.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/async_view.dart';
import '../widgets/common.dart';
import '../widgets/velvet/velvet.dart';
import 'store_widgets.dart';
import 'subscription_screens.dart';

String _entLabel(String k) => switch (k) {
  'monthlyCredits' => 'Applications a month',
  'boostsIncludedPerMonth' => 'Boosts included a month',
  'analyticsDepthDays' => 'Analytics history (days)',
  'pageCount' => 'Brand pages',
  'branchPages' => 'Branch pages',
  'aiBriefWriter' => 'AI brief writer',
  'exportCsv' => 'CSV export',
  'exportPdf' => 'PDF export',
  'competitorInsights' => 'Competitor insights',
  'prioritySupport' => 'Priority support',
  'adFree' => 'Ad-free feed',
  'teamSeats' => 'Team seats',
  _ => k,
};

class StoreNotice extends ConsumerWidget {
  const StoreNotice({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(purchaseServiceProvider);
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final store = s.channel == 'android_play' ? 'Google Play' : 'Apple ID';
    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 8, 24, 0),
      child: Text(
        s.available
            ? 'Payment is charged to your $store account. Subscriptions renew automatically unless canceled at least 24 hours before the period ends. Manage or cancel any time in your $store subscription settings.'
            : 'Purchases are available in the Velvet Pitch iOS and Android apps.',
        textAlign: TextAlign.center,
        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
      ),
    );
  }
}

class PlansScreen extends ConsumerStatefulWidget {
  const PlansScreen({super.key});
  @override
  ConsumerState<PlansScreen> createState() => _PlansScreenState();
}

class _PlansScreenState extends ConsumerState<PlansScreen> {
  String _period = 'yearly';
  String? _busy;

  Future<void> _subscribe(Plan plan) async {
    if (plan.contactSales) {
      showSnack(context, 'Our team will reach out to set up ${plan.name}.');
      return;
    }
    final price = plan.priceFor(_period) ?? plan.priceFor('monthly');
    if (price == null) return;
    setState(() => _busy = plan.key);
    await runPurchase(context, ref, PurchaseItem.plan(plan, price));
    if (mounted) setState(() => _busy = null);
  }

  @override
  Widget build(BuildContext context) {
    final cat = ref.watch(catalogProvider);
    final ents = ref.watch(entitlementsProvider).value;
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Plans',
        actions: [
          CircleIconButton(
            icon: LucideIcons.rotateCcw,
            tooltip: 'Restore purchases',
            onPressed: () => ref.read(purchaseServiceProvider).restore(),
          ),
        ],
      ),
      body: AsyncView<StoreCatalog>(
        value: cat,
        onRetry: () => ref.invalidate(catalogProvider),
        loading: const SkeletonList(count: 3, itemHeight: 220),
        builder: (c) {
          final plans = [...c.plans]..sort((a, b) => a.rank.compareTo(b.rank));
          return ListView(
            padding: const EdgeInsets.fromLTRB(0, 8, 0, 32),
            children: [
              ...StaggerIn.list([
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 20),
                  child: AccentTitle(lead: 'Pick your ', accent: 'glow'),
                ),
                const SizedBox(height: 6),
                if (ents != null)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                    child: Text(
                      'You are on ${ents.planName}${ents.subscription?.cancelAtPeriodEnd == true ? ' (ends ${fmtDate(ents.subscription!.currentPeriodEnd)})' : ''}',
                      style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ),
                const SizedBox(height: 14),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: Wrap(
                    spacing: 0,
                    runSpacing: 8,
                    children: [
                      for (final p in kPeriods)
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: Pressable(
                            key: ValueKey('period-$p'),
                            onTap: () => setState(() => _period = p),
                            borderRadius: BorderRadius.circular(999),
                            selected: _period == p,
                            child: AnimatedContainer(
                              duration: VelvetMotion.enterSmall,
                              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(999),
                                gradient: _period == p ? LinearGradient(colors: [b.primary, b.accent]) : null,
                                color: _period == p ? null : b.surfaceSolid.withValues(alpha: 0.6),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Flexible(
                                    child: Text(periodLabel(p), maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.labelLarge?.copyWith(color: _period == p ? b.onPrimary : b.onSurface)),
                                  ),
                                  if (p == 'yearly') ...[
                                    const SizedBox(width: 6),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                      decoration: BoxDecoration(color: b.warning, borderRadius: BorderRadius.circular(999)),
                                      child: Text('Best value', maxLines: 1, style: tt.labelSmall?.copyWith(color: Colors.white)),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ]),
              for (var i = 0; i < plans.length; i++)
                StaggerIn(
                  index: i + 4,
                  child: _PlanCard(
                    plan: plans[i],
                    period: _period,
                    current: ents?.planKey == plans[i].key,
                    busy: _busy == plans[i].key,
                    highlight: !plans[i].isFree && i == plans.length - 2,
                    onSubscribe: () => _subscribe(plans[i]),
                  ),
                ),
              const StoreNotice(),
            ],
          );
        },
      ),
    );
  }
}

class _PlanCard extends StatelessWidget {
  final Plan plan;
  final String period;
  final bool current;
  final bool busy;
  final bool highlight;
  final VoidCallback onSubscribe;
  const _PlanCard({
    required this.plan,
    required this.period,
    required this.current,
    required this.busy,
    required this.highlight,
    required this.onSubscribe,
  });

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final price = plan.priceFor(period);
    final shown = plan.entitlements.entries.where((e) => e.value != null && e.value != false && e.value != 0).take(6).toList();
    return GlassCard(
      key: ValueKey('plan-${plan.key}'),
      margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 6,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(plan.name, style: tt.headlineSmall),
              if (highlight) const GlassBadge(label: 'Most loved', icon: LucideIcons.heart, rose: true),
              if (current) const GlassBadge(label: 'Current', icon: LucideIcons.check),
            ],
          ),
          const SizedBox(height: 6),
          AnimatedSwitcher(
            duration: VelvetMotion.enterSmall,
            transitionBuilder: (c, a) => FadeTransition(
              opacity: a,
              child: SlideTransition(
                position: Tween(begin: const Offset(0, 0.3), end: Offset.zero).animate(a),
                child: c,
              ),
            ),
            child: Wrap(
              key: ValueKey('$period-${plan.key}'),
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 6,
              runSpacing: 4,
              children: [
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    plan.contactSales ? 'Custom' : (price == null ? 'Free' : rupees(price.pricePaise)),
                    maxLines: 1,
                    style: tt.headlineMedium?.copyWith(color: b.primary),
                  ),
                ),
                if (price != null)
                  Text('/ ${periodLabel(period).toLowerCase()}', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                if (price != null && price.discountPct > 0) GlassBadge(label: 'Save ${price.discountPct}%', icon: LucideIcons.tag),
              ],
            ),
          ),
          if (price != null && price.months > 1)
            Text('${rupees(price.perMonthPaise)} a month', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
          if (plan.trialDays > 0 && !current)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text('${plan.trialDays}-day free trial', style: tt.labelLarge?.copyWith(color: b.success)),
            ),
          const SizedBox(height: 10),
          for (final e in shown)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                children: [
                  Icon(LucideIcons.sparkle, size: 14, color: b.primary),
                  const SizedBox(width: 8),
                  Expanded(child: Text(_entLabel(e.key), maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.bodyMedium)),
                  const SizedBox(width: 8),
                  Text(e.value is bool ? '' : (e.value == -1 ? 'Unlimited' : '${e.value}'), style: tt.labelLarge),
                ],
              ),
            ),
          if (!plan.isFree || plan.contactSales) ...[
            const SizedBox(height: 12),
            PillButton(
              key: ValueKey('subscribe-${plan.key}'),
              label: current
                  ? 'Your plan'
                  : (plan.contactSales ? 'Talk to us' : (plan.trialDays > 0 ? 'Start free trial' : 'Choose ${plan.name}')),
              trailingIcon: LucideIcons.sparkles,
              secondary: !highlight,
              loading: busy,
              onPressed: current ? null : onSubscribe,
            ),
          ],
        ],
      ),
    );
  }
}

class GemShopScreen extends ConsumerStatefulWidget {
  const GemShopScreen({super.key});
  @override
  ConsumerState<GemShopScreen> createState() => _GemShopScreenState();
}

class _GemShopScreenState extends ConsumerState<GemShopScreen> {
  final _coupon = TextEditingController();
  String? _busy;
  CouponCheck? _check;

  @override
  void dispose() {
    _coupon.dispose();
    super.dispose();
  }

  Future<void> _buy(GemPack p) async {
    setState(() => _busy = p.id);
    await runPurchase(context, ref, PurchaseItem.pack(p));
    if (mounted) setState(() => _busy = null);
  }

  Future<void> _applyCoupon(List<GemPack> packs) async {
    final code = _coupon.text.trim();
    if (code.isEmpty || packs.isEmpty) return;
    try {
      final c = await ref.read(storeRepositoryProvider).validateCoupon(code, itemType: 'gem_pack', itemId: packs.first.id);
      if (mounted) setState(() => _check = c);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cat = ref.watch(catalogProvider);
    final wallet = ref.watch(walletProvider).value;
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Gem shop',
        actions: [CircleIconButton(icon: LucideIcons.history, tooltip: 'Wallet history', onPressed: () => context.push(Routes.wallet))],
      ),
      body: AsyncView<StoreCatalog>(
        value: cat,
        onRetry: () => ref.invalidate(catalogProvider),
        loading: const SkeletonList(count: 4, itemHeight: 110),
        builder: (c) => ListView(
          padding: const EdgeInsets.fromLTRB(0, 8, 0, 32),
          children: [
            StaggerIn(
              child: GlassCard(
                margin: const EdgeInsets.symmetric(horizontal: 20),
                padding: const EdgeInsets.all(18),
                child: Row(
                  children: [
                    const GemIcon(size: 40),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Your gems', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                          wallet == null
                              ? const ShimmerSkeleton(width: 80, height: 28)
                              : FittedBox(
                                  fit: BoxFit.scaleDown,
                                  alignment: Alignment.centerLeft,
                                  child: CountUpText('${wallet.total}', style: tt.headlineMedium),
                                ),
                          if (wallet != null && wallet.promo > 0)
                            Text('${wallet.promo} bonus gems expire first', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const OffersCarousel(padding: EdgeInsets.fromLTRB(20, 12, 20, 0)),
            for (final o in c.offers)
              StaggerIn(
                index: 1,
                child: GlassCard(
                  margin: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                  padding: const EdgeInsets.all(14),
                  color: b.primary.withValues(alpha: 0.10),
                  child: Row(
                    children: [
                      Icon(LucideIcons.partyPopper, color: b.primary),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(o.title, style: tt.titleSmall),
                            if (o.body.isNotEmpty) Text(o.body, style: tt.bodySmall),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            const Padding(
              padding: EdgeInsets.fromLTRB(4, 12, 4, 0),
              child: SectionHeader(title: 'Gem packs'),
            ),
            for (var i = 0; i < c.packs.length; i++)
              StaggerIn(
                index: i + 2,
                child: _PackCard(pack: c.packs[i], busy: _busy == c.packs[i].id, onBuy: () => _buy(c.packs[i])),
              ),
            const Padding(
              padding: EdgeInsets.fromLTRB(4, 12, 4, 0),
              child: SectionHeader(title: 'Have a code?'),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: PillInput(
                key: const ValueKey('coupon-input'),
                controller: _coupon,
                hint: 'Coupon or offer code',
                leadingIcon: LucideIcons.ticket,
                textCapitalization: TextCapitalization.characters,
                trailingIcon: LucideIcons.arrowRight,
                onTrailing: () => _applyCoupon(c.packs),
                onSubmitted: (_) => _applyCoupon(c.packs),
              ),
            ),
            AnimatedSwitcher(
              duration: VelvetMotion.enterSmall,
              child: _check == null
                  ? const SizedBox.shrink()
                  : Padding(
                      key: ValueKey(_check!.valid),
                      padding: const EdgeInsets.fromLTRB(24, 8, 24, 0),
                      child: Row(
                        children: [
                          Icon(
                            _check!.valid ? LucideIcons.checkCircle2 : LucideIcons.xCircle,
                            size: 16,
                            color: _check!.valid ? b.success : b.live,
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              _check!.valid
                                  ? 'Code applies: ${rupees(_check!.discountPaise)} off. In the app it is redeemed through the store as an offer code.'
                                  : (_check!.reason ?? 'Code not valid'),
                              style: tt.bodySmall,
                            ),
                          ),
                        ],
                      ),
                    ),
            ),
            const StoreNotice(),
          ],
        ),
      ),
    );
  }
}

class _PackCard extends StatelessWidget {
  final GemPack pack;
  final bool busy;
  final VoidCallback onBuy;
  const _PackCard({required this.pack, required this.busy, required this.onBuy});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GlassCard(
      key: ValueKey('pack-${pack.id}'),
      margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 6),
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(colors: [b.primary.withValues(alpha: 0.2), b.accent.withValues(alpha: 0.3)]),
            ),
            child: const Center(child: GemIcon(size: 28)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(pack.name, style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis),
                Wrap(
                  spacing: 6,
                  runSpacing: 2,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    GemAmount(gems: pack.gems),
                    if (pack.bonusGems > 0)
                      Text('+${pack.bonusGems} bonus', maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.labelMedium?.copyWith(color: b.success)),
                  ],
                ),
                if (pack.isBundle)
                  Text(
                    'Includes ${pack.boosts.map((e) => '${e.days}-day ${boostKindLabel(e.kind).toLowerCase()}').join(', ')}',
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: tt.bodySmall,
                  ),
                if (pack.onSale)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: GlassBadge(label: pack.sale!.label, icon: LucideIcons.flame, rose: true),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              if (pack.onSale)
                Text(
                  rupees(pack.listPricePaise),
                  style: tt.bodySmall?.copyWith(decoration: TextDecoration.lineThrough, color: b.onSurfaceVariant),
                ),
              SizedBox(
                width: 104,
                child: PillButton(
                  key: ValueKey('buy-${pack.id}'),
                  label: rupees(pack.pricePaise),
                  trailingIcon: LucideIcons.plus,
                  loading: busy,
                  onPressed: onBuy,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class WalletScreen extends ConsumerWidget {
  const WalletScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final wallet = ref.watch(walletProvider);
    final ledger = ref.watch(ledgerProvider);
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Wallet'),
      body: GlassRefresh(
        onRefresh: () async {
          ref.invalidate(walletProvider);
          try {
            await ref.read(walletProvider.future);
          } catch (_) {}
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(0, 8, 0, 32),
          children: [
            AsyncView<Wallet>(
              value: wallet,
              onRetry: () => ref.invalidate(walletProvider),
              loading: const Padding(padding: EdgeInsets.all(20), child: ShimmerSkeleton(height: 120)),
              builder: (w) => GlassCard(
                margin: const EdgeInsets.symmetric(horizontal: 20),
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    GemAmount(gems: w.total, style: tt.headlineMedium, iconSize: 26),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(child: _split(context, 'Purchased', w.paid, 'never expire')),
                        Expanded(child: _split(context, 'Bonus', w.promo, 'spent first')),
                      ],
                    ),
                    for (final e in w.expiring)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Row(
                          children: [
                            Icon(LucideIcons.hourglass, size: 14, color: b.warning),
                            const SizedBox(width: 6),
                            Expanded(child: Text('${e.amount} bonus gems expire ${fmtDate(e.expiresAt)}', style: tt.bodySmall)),
                          ],
                        ),
                      ),
                    const SizedBox(height: 12),
                    PillButton(label: 'Get more gems', trailingIcon: LucideIcons.plus, onPressed: () => context.push(Routes.gems)),
                    const SizedBox(height: 8),
                    PillButton(label: 'Order history', trailingIcon: LucideIcons.receipt, secondary: true, onPressed: () => context.push(Routes.orders)),
                  ],
                ),
              ),
            ),
            const Padding(
              padding: EdgeInsets.fromLTRB(4, 12, 4, 0),
              child: SectionHeader(title: 'History'),
            ),
            AsyncView<List<LedgerLine>>(
              value: ledger,
              onRetry: () => ref.invalidate(ledgerProvider),
              loading: const Padding(padding: EdgeInsets.all(20), child: ShimmerSkeleton(height: 200)),
              builder: (lines) => lines.isEmpty
                  ? const EmptyState(icon: LucideIcons.gem, title: 'No movements yet', subtitle: 'Gems you earn and spend show here.')
                  : Column(
                      children: [
                        for (var i = 0; i < lines.length; i++)
                          StaggerIn(
                            index: i,
                            child: Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
                              child: Row(
                                children: [
                                  GlassIconWell(
                                    icon: lines[i].delta >= 0 ? LucideIcons.arrowDownLeft : LucideIcons.arrowUpRight,
                                    color: lines[i].delta >= 0 ? b.success : b.primary,
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(lines[i].label, style: tt.bodyLarge, maxLines: 1, overflow: TextOverflow.ellipsis),
                                        Text(
                                          '${lines[i].bucket == 'promo' ? 'Bonus' : 'Purchased'} · ${fmtAgo(lines[i].createdAt)}',
                                          style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Text(
                                    '${lines[i].delta >= 0 ? '+' : ''}${lines[i].delta}',
                                    style: tt.titleSmall?.copyWith(color: lines[i].delta >= 0 ? b.success : b.onSurface),
                                  ),
                                ],
                              ),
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

  Widget _split(BuildContext context, String label, int v, String hint) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
        Text('$v', style: tt.titleMedium),
        Text(hint, style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant)),
      ],
    );
  }
}
