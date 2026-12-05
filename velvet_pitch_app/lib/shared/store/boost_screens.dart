import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/network/api_exception.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/async_view.dart';
import '../widgets/common.dart';
import '../widgets/mini_bar_chart.dart';
import '../widgets/velvet/velvet.dart';
import 'store_widgets.dart';

List<String> boostKindsFor(String targetType) => switch (targetType) {
  'page' => const ['page_boost', 'featured_badge', 'carousel_slot'],
  'creator' => const ['creator_spotlight'],
  _ => const ['campaign_boost', 'urgent_tag', 'featured_badge', 'push_blast', 'carousel_slot'],
};

String targetTypeOf(String kind) => switch (kind) {
  'page_boost' => 'page',
  'creator_spotlight' => 'creator',
  _ => 'campaign',
};

IconData boostIcon(String kind) => switch (kind) {
  'campaign_boost' => LucideIcons.rocket,
  'page_boost' => LucideIcons.trendingUp,
  'creator_spotlight' => LucideIcons.sparkles,
  'featured_badge' => LucideIcons.award,
  'urgent_tag' => LucideIcons.alarmClock,
  'push_blast' => LucideIcons.bellRing,
  'carousel_slot' => LucideIcons.galleryHorizontal,
  _ => LucideIcons.zap,
};

class BoostBuilderScreen extends ConsumerStatefulWidget {
  final String kind;
  final String targetId;
  final String? targetName;
  const BoostBuilderScreen({super.key, required this.kind, required this.targetId, this.targetName});
  @override
  ConsumerState<BoostBuilderScreen> createState() => _BoostBuilderScreenState();
}

class _BoostBuilderScreenState extends ConsumerState<BoostBuilderScreen> {
  late String _kind = widget.kind;
  int _days = 3;
  String? _category;
  int? _bid;
  String _source = 'gems';
  bool _busy = false;

  Future<void> _submit(BoostProduct p, int cost) async {
    setState(() => _busy = true);
    try {
      final b = await ref
          .read(storeRepositoryProvider)
          .createBoost(
            BoostDraft(
              kind: _kind,
              targetId: widget.targetId,
              days: p.isOneOff ? null : _days,
              category: _category,
              pricing: p.pricing,
              bidGemsPerDay: p.isAuction ? (_bid ?? p.minBidGemsPerDay ?? p.gemsPerDay) : null,
              source: _source,
            ),
          );
      ref.invalidate(walletProvider);
      ref.invalidate(myBoostsProvider);
      if (!mounted) return;
      await celebrate(
        context,
        title: b.status == 'queued' ? 'Boost queued' : 'Boost is live',
        subtitle: b.status == 'queued'
            ? 'Higher bids hold the slots right now. You move up when one ends.'
            : '${boostKindLabel(b.kind)} for ${widget.targetName ?? 'your listing'}',
        gems: _source == 'gems' ? cost : null,
      );
      if (mounted) context.pop();
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'INSUFFICIENT_GEMS') {
        await showModalBottomSheet<void>(
          context: context,
          backgroundColor: Colors.transparent,
          builder: (ctx) => VelvetSheet(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const EmptyState(icon: LucideIcons.gem, title: 'Not enough gems', subtitle: 'Top up to launch this boost.'),
                PillButton(
                  key: const ValueKey('topup'),
                  label: 'Get gems',
                  trailingIcon: LucideIcons.plus,
                  onPressed: () {
                    Navigator.of(ctx).pop();
                    context.push(Routes.gems);
                  },
                ),
              ],
            ),
          ),
        );
      } else if (!await maybePaywall(context, e)) {
        if (mounted) showError(context, e);
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final products = ref.watch(boostProductsProvider);
    final wallet = ref.watch(walletProvider).value;
    final ents = ref.watch(entitlementsProvider).value;
    final categories = ref.watch(lookupsProvider).value?.categories ?? const <CategoryOption>[];
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(
        title: 'Boost',
        actions: [Padding(padding: EdgeInsets.only(right: 4), child: GemBalancePill())],
      ),
      body: AsyncView<List<BoostProduct>>(
        value: products,
        onRetry: () => ref.invalidate(boostProductsProvider),
        loading: const SkeletonList(count: 3, itemHeight: 120),
        builder: (all) {
          final kinds = boostKindsFor(targetTypeOf(widget.kind));
          final options = all.where((p) => p.active && kinds.contains(p.kind)).toList();
          if (options.isEmpty) {
            return const EmptyState(icon: LucideIcons.rocket, title: 'No boosts available', subtitle: 'Check back soon.');
          }
          final p = options.firstWhere((e) => e.kind == _kind, orElse: () => options.first);
          if (!p.isOneOff && p.durations.isNotEmpty && !p.durations.contains(_days)) {
            _days = p.durations.first;
          }
          final perDay = p.isAuction ? (_bid ?? p.minBidGemsPerDay ?? p.gemsPerDay) : p.gemsPerDay;
          final days = p.isOneOff ? 1 : _days;
          final cost = perDay * days;
          final planLeft = (ents?.limit('boostsIncludedPerMonth') ?? 0) - (ents?.usage['boostsUsedThisMonth'] ?? 0);
          final canPlan = (ents?.limit('boostsIncludedPerMonth') ?? 0) == -1 || planLeft > 0;
          final short = _source == 'gems' && wallet != null && wallet.total < cost;
          return ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            children: StaggerIn.list([
              if (widget.targetName != null) Text('Boosting ${widget.targetName}', style: tt.titleMedium),
              const SizedBox(height: 10),
              for (final o in options)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: GlassCard(
                    key: ValueKey('kind-${o.kind}'),
                    onTap: () => setState(() {
                      _kind = o.kind;
                      _bid = null;
                    }),
                    padding: const EdgeInsets.all(12),
                    color: o.kind == p.kind ? b.primary.withValues(alpha: 0.12) : null,
                    child: Row(
                      children: [
                        GlassIconWell(icon: boostIcon(o.kind), color: b.primary),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(o.name, style: tt.titleSmall),
                              Text(
                                o.isAuction
                                    ? 'Bid from ${o.minBidGemsPerDay} gems a day'
                                    : (o.isOneOff ? '${o.gemsPerDay} gems per blast' : '${o.gemsPerDay} gems a day'),
                                style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                              ),
                            ],
                          ),
                        ),
                        GlassRadio(selected: o.kind == p.kind),
                      ],
                    ),
                  ),
                ),
              if (!p.isOneOff && p.durations.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text('How long', style: tt.titleSmall),
                const SizedBox(height: 6),
                FilterPills<int>(
                  padding: EdgeInsets.zero,
                  options: [for (final d in p.durations) (d, '$d day${d == 1 ? '' : 's'}')],
                  isSelected: (d) => d == _days,
                  onTap: (d) => setState(() => _days = d),
                ),
              ],
              if (p.kind == 'campaign_boost' || p.kind == 'push_blast' || p.kind == 'carousel_slot') ...[
                const SizedBox(height: 12),
                Text('Who sees it', style: tt.titleSmall),
                const SizedBox(height: 6),
                FilterPills<String?>(
                  padding: EdgeInsets.zero,
                  options: [(null, 'Everyone'), for (final c in categories) (c.key, '${c.emoji} ${c.label}'.trim())],
                  isSelected: (k) => k == _category,
                  onTap: (k) => setState(() => _category = k),
                ),
              ],
              if (p.isAuction) ...[
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: Text('Your bid', style: tt.titleSmall)),
                    GemAmount(gems: perDay),
                    Text(' / day', style: tt.bodySmall),
                  ],
                ),
                Slider(
                  key: const ValueKey('bid-slider'),
                  value: perDay.toDouble(),
                  min: (p.minBidGemsPerDay ?? p.gemsPerDay).toDouble(),
                  max: ((p.minBidGemsPerDay ?? p.gemsPerDay) * 4).toDouble(),
                  divisions: 12,
                  onChanged: (v) => setState(() => _bid = v.round()),
                ),
                Text(
                  'Top ${p.slotsPerSegment} bids in this audience win the slots. You pay your own bid; unused days are refunded.',
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
              ],
              const SizedBox(height: 12),
              Text('Pay with', style: tt.titleSmall),
              const SizedBox(height: 6),
              SegmentedPills<String>(
                segments: [('gems', 'Gems'), if (canPlan) ('plan', planLeft == -1 || planLeft > 99 ? 'Plan' : 'Plan ($planLeft left)')],
                value: canPlan ? _source : 'gems',
                onChanged: (v) => setState(() => _source = v),
              ),
              const SizedBox(height: 16),
              GlassCard(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Total', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                          if (_source == 'plan')
                            Text('Included in your plan', style: tt.titleMedium)
                          else
                            GemAmount(gems: cost, style: tt.headlineSmall, iconSize: 22),
                        ],
                      ),
                    ),
                    if (short) Text('${cost - wallet.total} short', style: tt.labelLarge?.copyWith(color: b.live)),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              PillButton(
                key: const ValueKey('boost-submit'),
                label: p.isOneOff ? 'Send blast' : 'Launch boost',
                trailingIcon: LucideIcons.rocket,
                loading: _busy,
                onPressed: () => _submit(p, cost),
              ),
            ]),
          );
        },
      ),
    );
  }
}

class BoostsScreen extends ConsumerWidget {
  const BoostsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(myBoostsProvider);
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'My boosts',
        actions: [
          CircleIconButton(icon: LucideIcons.chartColumn, tooltip: 'Sponsored results', onPressed: () => context.push(Routes.sponsored)),
          const Padding(padding: EdgeInsets.only(right: 4), child: GemBalancePill()),
        ],
      ),
      body: GlassRefresh(
        onRefresh: () async {
          ref.invalidate(myBoostsProvider);
          try {
            await ref.read(myBoostsProvider.future);
          } catch (_) {}
        },
        child: AsyncView<List<Boost>>(
          value: list,
          onRetry: () => ref.invalidate(myBoostsProvider),
          loading: const SkeletonList(count: 3, itemHeight: 96),
          builder: (items) => items.isEmpty
              ? ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  children: const [
                    EmptyState(
                      icon: LucideIcons.rocket,
                      title: 'No boosts yet',
                      subtitle: 'Boost a campaign, page or your profile to reach more people.',
                    ),
                  ],
                )
              : ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.only(top: 8, bottom: 32),
                  children: [
                    for (var i = 0; i < items.length; i++)
                      StaggerIn(
                        index: i,
                        child: GlassCard(
                          key: ValueKey('boost-${items[i].id}'),
                          margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                          padding: const EdgeInsets.all(14),
                          onTap: () => context.push(Routes.boost(items[i].id)),
                          child: Row(
                            children: [
                              GlassIconWell(icon: boostIcon(items[i].kind), color: b.primary),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(boostKindLabel(items[i].kind), style: tt.titleSmall),
                                    Text(
                                      '${items[i].targetName} · ${fmtDay(items[i].startsAt)}–${fmtDay(items[i].endsAt)}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                                    ),
                                  ],
                                ),
                              ),
                              items[i].status == 'active' ? const LivePill() : StatusChip(status: items[i].status),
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

class BoostAnalyticsScreen extends ConsumerWidget {
  final String boostId;
  const BoostAnalyticsScreen({super.key, required this.boostId});

  Future<void> _cancel(BuildContext context, WidgetRef ref) async {
    try {
      final b = await ref.read(storeRepositoryProvider).cancelBoost(boostId);
      ref.invalidate(boostAnalyticsProvider(boostId));
      ref.invalidate(myBoostsProvider);
      ref.invalidate(walletProvider);
      if (context.mounted) showSuccess(context, b.gemsRefunded > 0 ? '${b.gemsRefunded} gems refunded' : 'Boost stopped');
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(boostAnalyticsProvider(boostId));
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Boost results'),
      body: AsyncView<BoostAnalytics>(
        value: a,
        onRetry: () => ref.invalidate(boostAnalyticsProvider(boostId)),
        loading: const SkeletonList(count: 3, itemHeight: 120),
        builder: (r) => ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
          children: StaggerIn.list([
            Row(
              children: [
                GlassIconWell(icon: boostIcon(r.boost.kind), color: b.primary),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(boostKindLabel(r.boost.kind), style: tt.titleMedium),
                      Text(r.boost.targetName, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    ],
                  ),
                ),
                r.boost.status == 'active' ? const LivePill() : StatusChip(status: r.boost.status),
              ],
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: StatTile(icon: LucideIcons.eye, label: 'Impressions', value: formatCount(r.impressions)),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: StatTile(icon: LucideIcons.mousePointerClick, label: 'Clicks', value: formatCount(r.clicks)),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: StatTile(icon: LucideIcons.percent, label: 'CTR', value: '${(r.ctr * 100).toStringAsFixed(1)}%'),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: StatTile(icon: LucideIcons.target, label: 'Conversions', value: '${r.conversions}'),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: StatTile(icon: LucideIcons.gem, label: 'Gems spent', value: '${r.gemsSpent}'),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: StatTile(icon: LucideIcons.coins, label: 'Gems per click', value: r.costPerClickGems.toStringAsFixed(2)),
                ),
              ],
            ),
            const SizedBox(height: 16),
            if (r.daily.isNotEmpty)
              GlassCard(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Daily clicks', style: tt.titleSmall),
                    const SizedBox(height: 8),
                    MiniBarChart(data: [for (final d in r.daily) (fmtDay(d.date), d.clicks)]),
                  ],
                ),
              ),
            if (r.boost.isRunning) ...[
              const SizedBox(height: 16),
              PillButton(
                key: const ValueKey('cancel-boost'),
                label: 'Stop and refund unused days',
                secondary: true,
                trailingIcon: LucideIcons.square,
                onPressed: () => _cancel(context, ref),
              ),
            ],
          ]),
        ),
      ),
    );
  }
}
