import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/config/env.dart';
import '../core/router/routes.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/util/links.dart';
import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'trustsafety_models.dart';
import 'trustsafety_providers.dart';
import 'trustsafety_repository.dart';
import 'trustsafety_widgets.dart';

class EscrowListScreen extends ConsumerWidget {
  const EscrowListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(escrowListProvider);
    final brand = ref.watch(escrowSideProvider) == 'brand';
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Payment protection',
        actions: [CircleIconButton(icon: LucideIcons.refreshCw, tooltip: 'Refresh', onPressed: () => ref.invalidate(escrowListProvider))],
      ),
      body: AsyncView<List<Escrow>>(
        value: value,
        onRetry: () => ref.invalidate(escrowListProvider),
        builder: (items) => GlassRefresh(
          onRefresh: () => ref.refresh(escrowListProvider.future),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            children: [
              _Intro(brand: brand, items: items),
              const SizedBox(height: 12),
              if (items.isEmpty)
                EmptyState(
                  icon: LucideIcons.shieldCheck,
                  title: 'No protected payments yet',
                  subtitle: brand ? 'Fund escrow after hiring a creator to protect both sides.' : 'Escrows funded by brands for your collabs show up here.',
                )
              else
                ...StaggerIn.list([for (final e in items) _EscrowTile(e: e, brand: brand)]),
            ],
          ),
        ),
      ),
    );
  }
}

class _Intro extends StatelessWidget {
  final bool brand;
  final List<Escrow> items;
  const _Intro({required this.brand, required this.items});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final held = items.where((e) => e.status == 'funded' || e.status == 'disputed').fold<int>(0, (s, e) => s + e.amountPaise - e.releasedPaise - e.refundedPaise);
    return GlassCard(
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(color: b.accentSoft, shape: BoxShape.circle),
            child: Icon(LucideIcons.shieldCheck, color: b.accent),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${formatPaise(held)} held safely', style: tt.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 4),
                Text(
                  brand ? 'Funds release to the creator after you approve their draft.' : 'Funds are locked before you start and released after approval.',
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _EscrowTile extends StatelessWidget {
  final Escrow e;
  final bool brand;
  const _EscrowTile({required this.e, required this.brand});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      blur: false,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      onTap: () => context.push(Routes.escrow(e.id)),
      child: Row(
        children: [
          Avatar(url: brand ? e.creatorAvatarUrl : e.brandLogoUrl, radius: 22),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(brand ? e.creatorName : e.brandName, style: tt.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 2),
                Text(e.campaignTitle, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant), maxLines: 1, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 8),
                TrustChip(label: escrowLabel(e.status), color: escrowColor(context, e.status)),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(formatPaise(e.amountPaise), style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.end),
          ),
        ],
      ),
    );
  }
}

class EscrowDetailScreen extends ConsumerStatefulWidget {
  final String id;
  const EscrowDetailScreen({super.key, required this.id});
  @override
  ConsumerState<EscrowDetailScreen> createState() => _EscrowDetailScreenState();
}

class _EscrowDetailScreenState extends ConsumerState<EscrowDetailScreen> {
  String? _busy;
  String? _pendingOrder;

  TrustSafetyRepository get _repo => ref.read(trustSafetyRepositoryProvider);

  void _refresh() {
    ref.invalidate(escrowDetailProvider(widget.id));
    ref.invalidate(escrowListProvider);
  }

  Future<void> _run(String key, Future<void> Function() action, {String? success}) async {
    if (_busy != null) return;
    setState(() => _busy = key);
    try {
      await action();
      _refresh();
      if (mounted && success != null) showSuccess(context, success);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _fund(Escrow e) => _run('fund', () async {
    final r = await _repo.fund(e.applicationId, idempotencyKey: 'escrow-fund-${e.applicationId}-${DateTime.now().millisecondsSinceEpoch}');
    setState(() => _pendingOrder = r.orderId);
    if (!mounted) return;
    await openExternal(context, '${Env.webBaseUrl}/payments/protection/detail/?id=${Uri.encodeComponent(r.escrow.id)}');
  });

  Future<void> _verify(Escrow e) => _run('verify', () async {
    await _repo.verify(e.id, orderId: _pendingOrder!);
    if (mounted) setState(() => _pendingOrder = null);
  }, success: 'Escrow funded');

  Future<void> _release(Escrow e) async {
    final ok = await showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => ConfirmSheet(
        title: 'Release payment?',
        body: '${formatPaise(e.amountPaise - e.releasedPaise - e.refundedPaise)} will be paid out to ${e.creatorName}. This cannot be undone.',
        confirmLabel: 'Release',
        onConfirm: () => Navigator.pop(ctx, true),
      ),
    );
    if (ok == true) await _run('release', () => _repo.release(e.id), success: 'Payment released');
  }

  Future<void> _dispute(Escrow e, String side) async {
    final r = await showModalBottomSheet<(String, String)>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => const _DisputeSheet(),
    );
    if (r == null) return;
    await _run('dispute', () => _repo.dispute(side, e.id, reason: r.$1, details: r.$2.isEmpty ? null : r.$2), success: 'Dispute raised');
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(escrowDetailProvider(widget.id));
    final side = ref.watch(escrowSideProvider);
    final e = value.value;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Protected payment',
        actions: [CircleIconButton(icon: LucideIcons.refreshCw, tooltip: 'Refresh', onPressed: _refresh)],
      ),
      body: AsyncView<Escrow>(value: value, onRetry: _refresh, builder: (e) => _body(e, side)),
      bottomNavigationBar: e == null ? null : _actions(e, side),
    );
  }

  Widget? _actions(Escrow e, String side) {
    final brand = side == 'brand';
    final buttons = <Widget>[
      if (brand && e.status == 'awaiting_funding' && _pendingOrder == null)
        PillButton(label: 'Fund escrow', trailingIcon: LucideIcons.lock, loading: _busy == 'fund', onPressed: _busy == null ? () => _fund(e) : null),
      if (brand && _pendingOrder != null && e.status == 'awaiting_funding')
        PillButton(label: 'I have paid · verify', trailingIcon: LucideIcons.badgeCheck, loading: _busy == 'verify', onPressed: _busy == null ? () => _verify(e) : null),
      if (brand && e.status == 'funded' && !e.openDispute)
        PillButton(label: 'Release to creator', trailingIcon: LucideIcons.send, loading: _busy == 'release', onPressed: _busy == null ? () => _release(e) : null),
      if ((e.status == 'funded') && !e.openDispute)
        PillButton(label: 'Raise a dispute', secondary: true, trailingIcon: LucideIcons.flag, loading: _busy == 'dispute', onPressed: _busy == null ? () => _dispute(e, side) : null),
    ];
    if (buttons.isEmpty) return null;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 0; i < buttons.length; i++) ...[if (i > 0) const SizedBox(height: 8), buttons[i]],
          ],
        ),
      ),
    );
  }

  Widget _body(Escrow e, String side) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final sc = escrowColor(context, e.status);
    Widget kv(String k, String v) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        children: [
          Expanded(child: Text(k, style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant))),
          const SizedBox(width: 8),
          Flexible(child: Text(v, style: tt.bodyMedium, textAlign: TextAlign.end, maxLines: 2, overflow: TextOverflow.ellipsis)),
        ],
      ),
    );
    return GlassRefresh(
      onRefresh: () => ref.refresh(escrowDetailProvider(widget.id).future),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: StaggerIn.list([
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TrustChip(label: escrowLabel(e.status), color: sc, icon: LucideIcons.shieldCheck),
                const SizedBox(height: 12),
                FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(formatPaise(e.amountPaise), style: tt.headlineMedium)),
                const SizedBox(height: 4),
                Text(e.campaignTitle, style: tt.titleSmall, maxLines: 2, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 12),
                kv(side == 'brand' ? 'Creator' : 'Brand', side == 'brand' ? e.creatorName : e.brandName),
                if (e.fundedAt != null) kv('Funded', fmtDay(e.fundedAt)),
                if (e.autoReleaseAt != null && e.status == 'funded') kv('Auto-release', fmtDay(e.autoReleaseAt)),
                if (e.releasedPaise > 0) kv('Released', formatPaise(e.releasedPaise)),
                if (e.refundedPaise > 0) kv('Refunded', formatPaise(e.refundedPaise)),
              ],
            ),
          ),
          if (_pendingOrder != null) ...[
            const SizedBox(height: 12),
            GlassCard(
              blur: false,
              child: Text('Complete the payment in your browser, then come back and tap verify.', style: tt.bodyMedium),
            ),
          ],
          if (e.dispute != null) ...[const SizedBox(height: 12), _DisputeCard(d: e.dispute!)],
          const SizedBox(height: 12),
          GlassCard(
            blur: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Timeline', style: tt.titleMedium),
                const SizedBox(height: 12),
                if (e.timeline.isEmpty) Text('No activity yet.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                for (var i = 0; i < e.timeline.length; i++) _TimelineRow(ev: e.timeline[i], last: i == e.timeline.length - 1),
              ],
            ),
          ),
        ]),
      ),
    );
  }
}

class _TimelineRow extends StatelessWidget {
  final EscrowEvent ev;
  final bool last;
  const _TimelineRow({required this.ev, required this.last});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 18,
            child: Column(
              children: [
                Container(
                  width: 12,
                  height: 12,
                  margin: const EdgeInsets.only(top: 4),
                  decoration: BoxDecoration(color: escrowColor(context, ev.kind).color, shape: BoxShape.circle),
                ),
                if (!last) Expanded(child: Container(width: 2, color: b.outline.withValues(alpha: 0.4))),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: last ? 0 : 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(ev.label, style: tt.titleSmall),
                  const SizedBox(height: 2),
                  Text(
                    [fmtDay(ev.at), if (ev.amountPaise != null) formatPaise(ev.amountPaise!), if (ev.actorType != null) ev.actorType!].join(' · '),
                    style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                  ),
                  if (ev.note != null && ev.note!.isNotEmpty) ...[const SizedBox(height: 4), Text(ev.note!, style: tt.bodySmall)],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _DisputeCard extends StatelessWidget {
  final EscrowDispute d;
  const _DisputeCard({required this.d});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final t = context.tokens;
    return GlassCard(
      blur: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text('Dispute', style: tt.titleMedium)),
              TrustChip(label: d.status == 'open' ? 'Under review' : 'Resolved', color: d.status == 'open' ? t.danger : t.success),
            ],
          ),
          const SizedBox(height: 8),
          Text(d.reason, style: tt.bodyMedium),
          if (d.details != null && d.details!.isNotEmpty) ...[const SizedBox(height: 4), Text(d.details!, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant))],
          if (d.resolution != null) ...[const SizedBox(height: 8), Text('Resolution: ${d.resolution}${d.note == null ? '' : ' · ${d.note}'}', style: tt.bodySmall)],
        ],
      ),
    );
  }
}

class _DisputeSheet extends StatefulWidget {
  const _DisputeSheet();
  @override
  State<_DisputeSheet> createState() => _DisputeSheetState();
}

class _DisputeSheetState extends State<_DisputeSheet> {
  static const _reasons = ['Deliverable not as agreed', 'Missed deadline', 'Payment concern', 'Other'];
  String _reason = _reasons.first;
  final _details = TextEditingController();

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Raise a dispute', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 8),
          Text('Funds stay locked while our team reviews. Both sides are notified.', style: TextStyle(color: b.onSurfaceVariant)),
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final r in _reasons)
                GlassChip(label: r, selected: _reason == r, onTap: () => setState(() => _reason = r)),
            ],
          ),
          const SizedBox(height: 16),
          PillInput(controller: _details, hint: 'What happened? (optional)', maxLines: 4, maxLength: 2000),
          const SizedBox(height: 16),
          PillButton(label: 'Submit dispute', trailingIcon: LucideIcons.flag, onPressed: () => Navigator.pop(context, (_reason, _details.text.trim()))),
        ],
      ),
    );
  }
}
