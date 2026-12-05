import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/async_view.dart';
import '../widgets/common.dart';
import '../widgets/velvet/velvet.dart';
import 'store_widgets.dart';

class ManageSubscriptionScreen extends ConsumerStatefulWidget {
  const ManageSubscriptionScreen({super.key});
  @override
  ConsumerState<ManageSubscriptionScreen> createState() => _ManageSubscriptionScreenState();
}

class _ManageSubscriptionScreenState extends ConsumerState<ManageSubscriptionScreen> {
  bool _busy = false;

  Future<void> _run(Future<Subscription> Function() call, String done) async {
    setState(() => _busy = true);
    try {
      await call();
      ref.invalidate(entitlementsProvider);
      if (mounted) showSuccess(context, done);
    } catch (e) {
      if (mounted) showError(context, e);
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final ents = ref.watch(entitlementsProvider);
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final repo = ref.read(storeRepositoryProvider);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Subscription'),
      body: AsyncView<Entitlements>(
        value: ents,
        onRetry: () => ref.invalidate(entitlementsProvider),
        builder: (e) {
          final s = e.subscription;
          final iap = s?.channel == 'ios_iap';
          return ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            children: [
              StaggerIn(
                child: GlassCard(
                  color: b.primary.withValues(alpha: 0.10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(LucideIcons.crown, color: b.primary, size: 30),
                          const SizedBox(width: 12),
                          Expanded(child: Text(e.planName, style: tt.headlineSmall)),
                        ],
                      ),
                      const SizedBox(height: 10),
                      if (s == null)
                        Text('You are on the free plan.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant))
                      else ...[
                        StatPill(icon: LucideIcons.repeat, label: periodLabel(s.period)),
                        const SizedBox(height: 8),
                        Text(
                          s.cancelAtPeriodEnd ? 'Ends on ${fmtDate(s.currentPeriodEnd)}' : 'Renews on ${fmtDate(s.currentPeriodEnd)}',
                          style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
                        ),
                        if (s.trialEndsAt != null)
                          Text('Trial ends ${fmtDate(s.trialEndsAt)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              PillButton(
                label: s == null ? 'See plans' : 'Change plan',
                trailingIcon: LucideIcons.sparkles,
                onPressed: () => context.push(Routes.plans),
              ),
              if (s != null) ...[
                const SizedBox(height: 10),
                if (iap)
                  PillButton(
                    label: 'Manage in App Store',
                    trailingIcon: LucideIcons.externalLink,
                    secondary: true,
                    onPressed: () =>
                        launchUrl(Uri.parse('https://apps.apple.com/account/subscriptions'), mode: LaunchMode.externalApplication),
                  )
                else if (s.cancelAtPeriodEnd)
                  PillButton(
                    label: 'Resume subscription',
                    trailingIcon: LucideIcons.play,
                    secondary: true,
                    loading: _busy,
                    onPressed: _busy ? null : () => _run(repo.resumeSubscription, 'Subscription resumed'),
                  )
                else
                  PillButton(
                    label: 'Cancel at period end',
                    trailingIcon: LucideIcons.x,
                    secondary: true,
                    loading: _busy,
                    onPressed: _busy
                        ? null
                        : () => _run(repo.cancelSubscription, 'Your plan stays active until ${fmtDate(s.currentPeriodEnd)}'),
                  ),
                if (iap)
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Text(
                      'This plan was bought with your Apple ID. Cancel or resume it in App Store subscriptions.',
                      textAlign: TextAlign.center,
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ),
              ],
              const SizedBox(height: 8),
              ListTile(
                leading: Icon(LucideIcons.receipt, color: b.onSurface),
                title: const Text('Order history'),
                trailing: const Icon(LucideIcons.chevronRight),
                onTap: () => context.push(Routes.orders),
              ),
            ],
          );
        },
      ),
    );
  }
}

class OrderHistoryScreen extends ConsumerWidget {
  const OrderHistoryScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final orders = ref.watch(ordersProvider);
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Order history'),
      body: AsyncView<List<StoreOrder>>(
        value: orders,
        onRetry: () => ref.invalidate(ordersProvider),
        builder: (list) => list.isEmpty
            ? const EmptyState(icon: LucideIcons.receipt, title: 'No orders yet', subtitle: 'Your purchases will show up here.')
            : ListView.builder(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                itemCount: list.length,
                itemBuilder: (c, i) {
                  final o = list[i];
                  return StaggerIn(
                    index: i,
                    child: GlassCard(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(14),
                      blur: false,
                      child: Row(
                        children: [
                          Icon(switch (o.itemType) {
                            'subscription' => LucideIcons.crown,
                            'credit_pack' => LucideIcons.sparkles,
                            _ => LucideIcons.gem,
                          }, color: b.primary),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  o.itemName.isEmpty ? o.itemType : o.itemName,
                                  style: tt.titleSmall,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                Text('${fmtDate(o.createdAt)} · ${o.status}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                              ],
                            ),
                          ),
                          Text(rupees(o.totalPaise), style: tt.titleSmall),
                        ],
                      ),
                    ),
                  );
                },
              ),
      ),
    );
  }
}

class OffersCarousel extends ConsumerStatefulWidget {
  final EdgeInsetsGeometry padding;
  const OffersCarousel({super.key, this.padding = EdgeInsets.zero});
  @override
  ConsumerState<OffersCarousel> createState() => _OffersCarouselState();
}

class _OffersCarouselState extends ConsumerState<OffersCarousel> {
  late final Timer _t = Timer.periodic(const Duration(seconds: 1), (_) {
    if (mounted) setState(() {});
  });

  @override
  void dispose() {
    _t.cancel();
    super.dispose();
  }

  String _left(DateTime end) {
    final d = end.difference(DateTime.now());
    if (d.isNegative) return 'Ended';
    String two(int n) => n.toString().padLeft(2, '0');
    final h = two(d.inHours % 24), m = two(d.inMinutes % 60), s = two(d.inSeconds % 60);
    return d.inDays > 0 ? 'Ends in ${d.inDays}d $h:$m:$s' : 'Ends in $h:$m:$s';
  }

  @override
  Widget build(BuildContext context) {
    _t.isActive;
    final offers = (ref.watch(offersProvider).value ?? const <Offer>[])
        .where((o) => o.endsAt == null || o.endsAt!.isAfter(DateTime.now()))
        .toList();
    if (offers.isEmpty) return const SizedBox.shrink();
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Padding(
      padding: widget.padding,
      child: SizedBox(
        height: 30 + MediaQuery.textScalerOf(context).scale(100),
        child: PageView.builder(
          controller: PageController(viewportFraction: offers.length > 1 ? 0.92 : 1),
          itemCount: offers.length,
          itemBuilder: (c, i) {
            final o = offers[i];
            return Padding(
              padding: EdgeInsets.symmetric(horizontal: offers.length > 1 ? 4 : 0),
              child: Pressable(
                onTap: () => context.push(o.planKey != null ? Routes.plans : Routes.gems),
                borderRadius: BorderRadius.circular(24),
                child: Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(24),
                    gradient: LinearGradient(colors: [...b.primaryGradient, b.accent]),
                  ),
                  child: Row(
                    children: [
                      Icon(LucideIcons.partyPopper, color: b.onPrimary, size: 30),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              o.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: tt.titleMedium?.copyWith(color: b.onPrimary),
                            ),
                            if (o.body.isNotEmpty)
                              Text(
                                o.body,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: tt.bodySmall?.copyWith(color: b.onPrimary),
                              ),
                            if (o.endsAt != null)
                              Text(
                                _left(o.endsAt!),
                                style: tt.labelMedium?.copyWith(color: b.onPrimary, fontWeight: FontWeight.w700),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}
