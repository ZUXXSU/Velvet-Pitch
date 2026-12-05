import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/providers/providers.dart';
import '../../core/purchases/purchase_service.dart';
import '../../core/repositories/mock/mock_db.dart';
import '../../core/repositories/mock/mock_store_repository.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/async_view.dart';
import '../widgets/common.dart';
import '../widgets/velvet/velvet.dart';
import 'shop_screens.dart';
import 'store_widgets.dart';

class CreditPack {
  final String id;
  final String key;
  final String name;
  final int credits;
  final int gemsPrice;
  final int pricePaise;
  final String? appleProductId;
  final String? googleProductId;
  final int sort;
  const CreditPack({
    required this.id,
    this.key = '',
    required this.name,
    required this.credits,
    this.gemsPrice = 0,
    required this.pricePaise,
    this.appleProductId,
    this.googleProductId,
    this.sort = 0,
  });

  factory CreditPack.fromJson(Json j) => CreditPack(
    id: jStr(j, 'id'),
    key: jStr(j, 'key'),
    name: jStr(j, 'name'),
    credits: jInt(j, 'credits'),
    gemsPrice: jInt(j, 'gemsPrice'),
    pricePaise: jInt(j, 'pricePaise'),
    appleProductId: jStrN(j, 'appleProductId'),
    googleProductId: jStrN(j, 'googleProductId'),
    sort: jInt(j, 'sort'),
  );
}

abstract interface class CreditStoreRepository {
  Future<List<CreditPack>> packs({required String channel});
  Future<void> topupWithGems(String packKey);
  Future<void> mockIapGrant(String packKey);
}

class HttpCreditStoreRepository implements CreditStoreRepository {
  HttpCreditStoreRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<CreditPack>> packs({required String channel}) async =>
      jList(await _api.getJson('/store/catalog', query: {'channel': channel}), 'creditPacks', CreditPack.fromJson)
        ..sort((a, b) => a.sort.compareTo(b.sort));

  @override
  Future<void> topupWithGems(String packKey) async {
    try {
      await _api.dio.post<dynamic>(
        '/credits/topup',
        data: {'packKey': packKey, 'payWith': 'gems'},
        options: Options(headers: {'Idempotency-Key': 'topup-$packKey-${DateTime.now().microsecondsSinceEpoch}'}),
      );
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  @override
  Future<void> mockIapGrant(String packKey) async {}
}

const mockCreditPacks = [
  CreditPack(id: 'cp_10', key: 'credits_10', name: '10 credits', credits: 10, gemsPrice: 50, pricePaise: 4900, sort: 1),
  CreditPack(id: 'cp_25', key: 'credits_25', name: '25 credits', credits: 25, gemsPrice: 110, pricePaise: 9900, sort: 2),
  CreditPack(id: 'cp_60', key: 'credits_60', name: '60 credits', credits: 60, gemsPrice: 240, pricePaise: 19900, sort: 3),
  CreditPack(id: 'cp_150', key: 'credits_150', name: '150 credits', credits: 150, gemsPrice: 550, pricePaise: 44900, sort: 4),
];

class MockCreditStoreRepository implements CreditStoreRepository {
  @override
  Future<List<CreditPack>> packs({required String channel}) async {
    await MockDb.I.ready;
    await MockDb.latency(200);
    return mockCreditPacks;
  }

  void _add(CreditPack p) {
    final c = MockDb.I.credits;
    MockDb.I.credits = Credits(
      balance: c.balance + p.credits,
      monthlyFree: c.monthlyFree,
      usedThisMonth: c.usedThisMonth,
      resetsOn: c.resetsOn,
      history: [
        CreditEntry(
          id: 'cr_${DateTime.now().microsecondsSinceEpoch}',
          delta: p.credits,
          reason: 'purchase',
          label: 'Bought ${p.name}',
          at: DateTime.now(),
        ),
        ...c.history,
      ],
    );
  }

  @override
  Future<void> topupWithGems(String packKey) async {
    await MockDb.I.ready;
    await MockDb.latency(400);
    final p = mockCreditPacks.firstWhere((e) => e.key == packKey);
    MockStoreState.I.spend(p.gemsPrice, 'Credits: ${p.name}');
    _add(p);
  }

  @override
  Future<void> mockIapGrant(String packKey) async {
    await MockDb.I.ready;
    await MockDb.latency(400);
    _add(mockCreditPacks.firstWhere((e) => e.key == packKey));
  }
}

final creditStoreRepositoryProvider = Provider<CreditStoreRepository>(
  (ref) => ref.watch(useMockProvider) ? MockCreditStoreRepository() : HttpCreditStoreRepository(ref.watch(apiClientProvider)),
);

final creditPacksProvider = FutureProvider.autoDispose<List<CreditPack>>(
  (ref) => ref.watch(creditStoreRepositoryProvider).packs(channel: ref.watch(purchaseServiceProvider).channel),
);

Future<bool> buyCreditPack(BuildContext context, WidgetRef ref, CreditPack p, {required bool withGems}) async {
  final repo = ref.read(creditStoreRepositoryProvider);
  try {
    if (withGems) {
      await repo.topupWithGems(p.key);
    } else if (ref.read(useMockProvider)) {
      await repo.mockIapGrant(p.key);
    } else {
      await ref
          .read(purchaseServiceProvider)
          .buy(PurchaseItem(appleProductId: p.appleProductId, googleProductId: p.googleProductId, name: p.name));
    }
    ref.invalidate(creditsProvider);
    ref.invalidate(walletProvider);
    if (context.mounted) await celebrate(context, title: '+${p.credits} credits', subtitle: 'More pitches, more yeses');
    return true;
  } on PurchaseCanceled {
    return false;
  } catch (e) {
    if (context.mounted) showError(context, e);
    return false;
  }
}

class BuyCreditsScreen extends ConsumerStatefulWidget {
  const BuyCreditsScreen({super.key});
  @override
  ConsumerState<BuyCreditsScreen> createState() => _BuyCreditsScreenState();
}

class _BuyCreditsScreenState extends ConsumerState<BuyCreditsScreen> {
  String? _busy;

  Future<void> _buy(CreditPack p, bool gems) async {
    setState(() => _busy = '${p.id}$gems');
    await buyCreditPack(context, ref, p, withGems: gems);
    if (mounted) setState(() => _busy = null);
  }

  @override
  Widget build(BuildContext context) {
    final packs = ref.watch(creditPacksProvider);
    final credits = ref.watch(creditsProvider).value;
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Buy credits',
        actions: [CircleIconButton(icon: LucideIcons.history, tooltip: 'Credit history', onPressed: () => context.push(Routes.credits))],
      ),
      body: AsyncView<List<CreditPack>>(
        value: packs,
        onRetry: () => ref.invalidate(creditPacksProvider),
        loading: const SkeletonList(count: 3, itemHeight: 110),
        builder: (list) => ListView(
          padding: const EdgeInsets.fromLTRB(0, 8, 0, 32),
          children: [
            StaggerIn(
              child: GlassCard(
                margin: const EdgeInsets.symmetric(horizontal: 20),
                padding: const EdgeInsets.all(18),
                color: b.primary.withValues(alpha: 0.10),
                child: Row(
                  children: [
                    Icon(LucideIcons.sparkles, size: 36, color: b.primary),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Credits balance', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                          credits == null
                              ? const ShimmerSkeleton(width: 80, height: 28)
                              : CountUpText('${credits.balance}', style: tt.headlineMedium),
                          Text('Each application uses credits. Top up any time.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const Padding(
              padding: EdgeInsets.fromLTRB(4, 12, 4, 0),
              child: SectionHeader(title: 'Credit packs'),
            ),
            if (list.isEmpty)
              const EmptyState(icon: LucideIcons.sparkles, title: 'No packs right now', subtitle: 'Check back soon.')
            else
              for (var i = 0; i < list.length; i++)
                StaggerIn(
                  index: i + 1,
                  child: _CreditPackCard(
                    pack: list[i],
                    badge: i == list.length - 1 && list.length > 1
                        ? 'Best value'
                        : (i == list.length - 2 && list.length > 2 ? 'Most loved' : null),
                    busy: _busy?.startsWith(list[i].id) ?? false,
                    gemsBusy: _busy == '${list[i].id}true',
                    onBuy: () => _buy(list[i], false),
                    onGems: () => _buy(list[i], true),
                  ),
                ),
            const StoreNotice(),
          ],
        ),
      ),
    );
  }
}

class _CreditPackCard extends StatelessWidget {
  final CreditPack pack;
  final String? badge;
  final bool busy;
  final bool gemsBusy;
  final VoidCallback onBuy;
  final VoidCallback onGems;
  const _CreditPackCard({
    required this.pack,
    this.badge,
    required this.busy,
    required this.gemsBusy,
    required this.onBuy,
    required this.onGems,
  });

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final hi = badge != null;
    return GlassCard(
      margin: const EdgeInsets.fromLTRB(20, 12, 20, 0),
      padding: const EdgeInsets.all(16),
      color: hi ? b.accent.withValues(alpha: 0.12) : null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 52,
                height: 52,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(colors: b.primaryGradient),
                ),
                child: Icon(LucideIcons.sparkles, color: b.onPrimary),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(pack.name, style: tt.titleMedium),
                        if (hi) StatPill(icon: LucideIcons.crown, label: badge!),
                      ],
                    ),
                    Text('${pack.credits} applications, never expire', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: PillButton(
                  label: rupees(pack.pricePaise),
                  trailingIcon: LucideIcons.arrowRight,
                  loading: busy && !gemsBusy,
                  onPressed: busy ? null : onBuy,
                ),
              ),
              if (pack.gemsPrice > 0) ...[
                const SizedBox(width: 8),
                Expanded(
                  child: PillButton(
                    label: '${pack.gemsPrice} gems',
                    trailingIcon: LucideIcons.gem,
                    secondary: true,
                    loading: gemsBusy,
                    onPressed: busy ? null : onGems,
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}
