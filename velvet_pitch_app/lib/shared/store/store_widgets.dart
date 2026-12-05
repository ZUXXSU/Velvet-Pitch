import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/network/api_exception.dart';
import '../../core/providers/providers.dart';
import '../../core/purchases/purchase_service.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/common.dart';
import '../widgets/velvet/velvet.dart';

class GemIcon extends StatelessWidget {
  final double size;
  const GemIcon({super.key, this.size = 18});

  @override
  Widget build(BuildContext context) => ShaderMask(
    shaderCallback: (r) => const LinearGradient(colors: [Color(0xFFFF7DB8), Color(0xFFB86BFF)]).createShader(r),
    child: Icon(LucideIcons.gem, size: size, color: Colors.white),
  );
}

class GemAmount extends StatelessWidget {
  final int gems;
  final TextStyle? style;
  final double iconSize;
  const GemAmount({super.key, required this.gems, this.style, this.iconSize = 16});

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      GemIcon(size: iconSize),
      const SizedBox(width: 4),
      Flexible(child: CountUpText('$gems', style: style ?? Theme.of(context).textTheme.titleSmall)),
    ],
  );
}

class GemBalancePill extends ConsumerWidget {
  const GemBalancePill({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(walletProvider).value;
    return Pressable(
      key: const ValueKey('gem-balance'),
      onTap: () => context.push(Routes.store),
      borderRadius: BorderRadius.circular(999),
      semanticLabel: '${w?.total ?? 0} gems. Open store',
      child: GlassSurface(
        borderRadius: BorderRadius.circular(999),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        child: w == null ? const SizedBox(width: 40, height: 18, child: ShimmerSkeleton(height: 18)) : GemAmount(gems: w.total),
      ),
    );
  }
}

String rupees(int paise) => formatPaise(paise);

Future<StoreOrder?> runPurchase(BuildContext context, WidgetRef ref, PurchaseItem item) async {
  final service = ref.read(purchaseServiceProvider);
  try {
    final order = await service.buy(item);
    ref.invalidate(walletProvider);
    ref.invalidate(entitlementsProvider);
    ref.invalidate(catalogProvider);
    if (context.mounted) {
      await celebrate(context, title: order.itemType == 'subscription' ? 'Welcome to ${item.name}' : 'Gems added', subtitle: item.name);
    }
    return order;
  } on PurchaseCanceled {
    return null;
  } catch (e) {
    if (context.mounted) showError(context, e);
    return null;
  }
}

Future<void> celebrate(BuildContext context, {required String title, String? subtitle, int? gems}) => showModalBottomSheet<void>(
  context: context,
  backgroundColor: Colors.transparent,
  builder: (_) => CelebrationSheet(title: title, subtitle: subtitle, gems: gems),
);

class CelebrationSheet extends StatefulWidget {
  final String title;
  final String? subtitle;
  final int? gems;
  const CelebrationSheet({super.key, required this.title, this.subtitle, this.gems});

  @override
  State<CelebrationSheet> createState() => _CelebrationSheetState();
}

class _CelebrationSheetState extends State<CelebrationSheet> {
  bool _burst = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => _burst = true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return VelvetSheet(
      child: Column(
        key: const ValueKey('celebration'),
        mainAxisSize: MainAxisSize.min,
        children: [
          const SizedBox(height: 8),
          SparkleBurst(
            active: _burst,
            color: b.primary,
            count: 10,
            child: PopIn(
              from: 0.5,
              child: Container(
                width: 96,
                height: 96,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(colors: [b.primary, b.accent]),
                  boxShadow: [BoxShadow(color: b.primary.withValues(alpha: 0.4), blurRadius: 24, offset: const Offset(0, 10))],
                ),
                child: const Center(child: GemIcon(size: 44)),
              ),
            ),
          ),
          const SizedBox(height: 14),
          Text(widget.title, textAlign: TextAlign.center, style: tt.headlineSmall),
          if (widget.gems != null) ...[const SizedBox(height: 6), GemAmount(gems: widget.gems!, style: tt.titleLarge, iconSize: 20)],
          if (widget.subtitle != null) ...[
            const SizedBox(height: 6),
            Text(
              widget.subtitle!,
              textAlign: TextAlign.center,
              style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
            ),
          ],
          const SizedBox(height: 16),
          PillButton(label: 'Lovely', trailingIcon: LucideIcons.heart, onPressed: () => Navigator.of(context).pop()),
        ],
      ),
    );
  }
}

Paywall? paywallFromError(Object e) {
  if (e is ApiException && e.status == 402 && e.code == 'ENTITLEMENT_REQUIRED') {
    return e.details.isEmpty ? const Paywall(feature: '') : Paywall.fromJson(e.details);
  }
  return null;
}

Future<bool> maybePaywall(BuildContext context, Object error) async {
  final p = paywallFromError(error);
  if (p == null) return false;
  await showPaywall(context, feature: p.feature, preset: p.feature.isEmpty ? null : p);
  return true;
}

Future<void> showPaywall(BuildContext context, {required String feature, Paywall? preset}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  backgroundColor: Colors.transparent,
  builder: (_) => PaywallSheet(feature: feature, preset: preset),
);

Future<bool> requireEntitlement(BuildContext context, WidgetRef ref, String feature) async {
  final ents = ref.read(entitlementsProvider).value ?? await ref.read(entitlementsProvider.future).catchError((_) => const Entitlements());
  if (ents.allows(feature)) return true;
  if (context.mounted) await showPaywall(context, feature: feature);
  return false;
}

class PaywallSheet extends ConsumerWidget {
  final String feature;
  final Paywall? preset;
  const PaywallSheet({super.key, required this.feature, this.preset});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final async = preset != null ? AsyncValue.data(preset!) : ref.watch(paywallProvider(feature));
    return VelvetSheet(
      child: AnimatedSwitcher(
        duration: VelvetMotion.enterLarge,
        child: !async.hasValue
            ? (async.hasError ? Text(errorMessage(async.error!)) : const ShimmerSkeleton(key: ValueKey('pw-load'), height: 220))
            : Column(
                key: const ValueKey('paywall'),
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: PopIn(
                      child: GlassIconWell(icon: LucideIcons.lock, color: b.primary, size: 72, iconSize: 30),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    async.requireValue.locked
                        ? '${async.requireValue.label.isEmpty ? 'This feature' : async.requireValue.label} is a premium perk'
                        : 'You already have this',
                    textAlign: TextAlign.center,
                    style: tt.titleLarge,
                  ),
                  if (async.requireValue.requiredPlanName != null) ...[
                    const SizedBox(height: 6),
                    Text(
                      'Unlock with ${async.requireValue.requiredPlanName}${async.requireValue.cheapestPricePaise == null ? '' : ' from ${rupees(async.requireValue.cheapestPricePaise!)}/month'}',
                      textAlign: TextAlign.center,
                      style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                  const SizedBox(height: 12),
                  for (final p in async.requireValue.plans)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 3),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              p.name,
                              style: tt.bodyLarge?.copyWith(
                                fontWeight: p.key == async.requireValue.requiredPlanKey ? FontWeight.w700 : null,
                              ),
                            ),
                          ),
                          _valueCell(context, p.value),
                        ],
                      ),
                    ),
                  const SizedBox(height: 14),
                  if (async.requireValue.locked)
                    PillButton(
                      key: const ValueKey('paywall-cta'),
                      label: async.requireValue.cta == 'contact_sales' ? 'Talk to us' : 'See plans',
                      trailingIcon: LucideIcons.sparkles,
                      onPressed: () {
                        Navigator.of(context).pop();
                        context.push(Routes.plans);
                      },
                    ),
                  TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Not now')),
                ],
              ),
      ),
    );
  }

  Widget _valueCell(BuildContext context, Object? v) {
    final b = context.velvet;
    if (v is bool) return Icon(v ? LucideIcons.checkCircle2 : LucideIcons.minus, color: v ? b.success : b.onSurfaceVariant, size: 18);
    if (v is num) return Text(v == -1 ? 'Unlimited' : '$v', style: Theme.of(context).textTheme.labelLarge);
    return Icon(LucideIcons.minus, color: b.onSurfaceVariant, size: 18);
  }
}

class PerksGrid extends ConsumerWidget {
  const PerksGrid({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(sessionProvider);
    final creatorId = s.session?.creator?.id ?? s.me?.creatorId;
    final ents = ref.watch(entitlementsProvider).value;
    final tiles = <(IconData, String, String, VoidCallback)>[
      (LucideIcons.crown, 'Plans', ents?.planName ?? 'Upgrade', () => context.push(Routes.plans)),
      (LucideIcons.gem, 'Gems', 'Shop & wallet', () => context.push(Routes.gems)),
      (LucideIcons.flame, 'Rewards', 'Streak & missions', () => context.push(Routes.rewards)),
      (LucideIcons.gift, 'Refer', 'Earn 100 gems', () => context.push(Routes.referrals)),
      (LucideIcons.rocket, 'Boosts', 'Results', () => context.push(Routes.boosts)),
      if (s.isCreator && creatorId != null)
        (
          LucideIcons.sparkles,
          'Spotlight',
          'Get discovered',
          () => context.push(Routes.newBoost(kind: 'creator_spotlight', targetId: creatorId, name: 'your profile')),
        ),
    ];
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Padding(
      key: const ValueKey('perks-grid'),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      child: LayoutBuilder(
        builder: (context, c) {
          final w = (c.maxWidth - 20) / 3;
          return Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              for (var i = 0; i < tiles.length; i++)
                StaggerIn(
                  index: i,
                  child: SizedBox(
                    width: w,
                    child: GlassCard(
                      key: ValueKey('perk-${tiles[i].$2}'),
                      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 6),
                      onTap: tiles[i].$4,
                      child: Column(
                        children: [
                          GlassIconWell(icon: tiles[i].$1, color: b.primary),
                          const SizedBox(height: 6),
                          Text(tiles[i].$2, style: tt.labelLarge, maxLines: 1, overflow: TextOverflow.ellipsis),
                          Text(
                            tiles[i].$3,
                            style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
