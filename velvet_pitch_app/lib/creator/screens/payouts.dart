import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

enum _PayoutTab { upcoming, history }

class PayoutsScreen extends ConsumerStatefulWidget {
  const PayoutsScreen({super.key});
  @override
  ConsumerState<PayoutsScreen> createState() => _PayoutsScreenState();
}

class _PayoutsScreenState extends ConsumerState<PayoutsScreen> {
  _PayoutTab _tab = _PayoutTab.upcoming;

  @override
  Widget build(BuildContext context) {
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Payouts'),
      body: AsyncView<Payouts>(
        value: ref.watch(payoutsProvider),
        onRetry: () => ref.invalidate(payoutsProvider),
        builder: (d) => GlassRefresh(
          onRefresh: () async {
            ref.invalidate(kycProvider);
            ref.invalidate(payoutsProvider);
            await ref.read(payoutsProvider.future);
          },
          child: _body(d),
        ),
      ),
    );
  }

  Widget _body(Payouts d) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final s = d.summary;
    final kyc = ref.watch(kycProvider).value;
    final list = _tab == _PayoutTab.upcoming ? d.upcoming : d.history;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
      children: [
        if (kyc != null && kyc.overallStatus != 'verified') ...[_KycBanner(status: kyc.overallStatus), const SizedBox(height: 12)],
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Lifetime earnings', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
              const SizedBox(height: 6),
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(formatPaise(s.lifetimeEarningsPaise), maxLines: 1, style: tt.displaySmall),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  StatPill(icon: LucideIcons.hourglass, label: '${formatPaise(s.pendingPaise)} pending'),
                  StatPill(icon: LucideIcons.calendar, label: '${formatPaise(s.thisMonthPaise)} this month'),
                  StatPill(icon: LucideIcons.clock, label: '~${s.avgCycleDays}d avg cycle'),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        SegmentedPills<_PayoutTab>(
          segments: const [(_PayoutTab.upcoming, 'Upcoming'), (_PayoutTab.history, 'History')],
          value: _tab,
          counts: {_PayoutTab.upcoming: d.upcoming.length, _PayoutTab.history: d.history.length},
          onChanged: (v) => setState(() => _tab = v),
        ),
        const SizedBox(height: 12),
        if (list.isEmpty)
          EmptyState(
            image: AppImages.emptyPayouts,
            title: _tab == _PayoutTab.upcoming ? 'No upcoming payouts' : 'No payouts yet',
            subtitle: _tab == _PayoutTab.upcoming
                ? 'Payouts appear here once a campaign you worked on is approved.'
                : 'Completed payouts and their UTRs will show up here.',
          )
        else
          GlassCard(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(children: [for (final p in list) _row(p)]),
          ),
      ],
    );
  }

  Widget _row(Payout p) {
    final b = context.velvet;
    final t = context.tokens;
    final paid = p.status == 'paid';
    final when = paid ? 'Paid ${fmtDate(p.paidAt)}' : 'Expected ${fmtDate(p.expectedAt)}';
    return AvatarListTile(
      leading: Container(
        width: 48,
        height: 48,
        decoration: BoxDecoration(color: (paid ? t.success : t.warning).container, shape: BoxShape.circle),
        child: Icon(paid ? LucideIcons.check : LucideIcons.hourglass, size: 20, color: (paid ? t.success : t.warning).onContainer),
      ),
      avatarSize: 48,
      title: p.campaignTitle,
      subtitle: [when, if ((p.utr ?? '').isNotEmpty) 'UTR ${p.utr}'].join(' · '),
      trailing: Column(
        crossAxisAlignment: CrossAxisAlignment.end,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            formatPaise(p.netPaise),
            style: Theme.of(context).textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700, color: b.onSurface),
          ),
          const SizedBox(height: 4),
          StatusChip(status: p.status),
        ],
      ),
      onTap: () => showModalBottomSheet(
        context: context,
        backgroundColor: Colors.transparent,
        isScrollControlled: true,
        builder: (_) => _BreakdownSheet(payout: p),
      ),
    );
  }
}

class _KycBanner extends StatelessWidget {
  final String status;
  const _KycBanner({required this.status});
  @override
  Widget build(BuildContext context) {
    final w = context.tokens.warning;
    return GlassCard(
      color: w.container,
      padding: const EdgeInsets.all(16),
      onTap: () => context.push(Routes.kyc),
      child: Row(
        children: [
          Icon(LucideIcons.shieldCheck, color: w.onContainer),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Complete KYC to receive payouts',
                  style: TextStyle(color: w.onContainer, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 2),
                Text(
                  status == 'pending' ? 'Your documents are being reviewed.' : 'It only takes a few minutes.',
                  style: TextStyle(color: w.onContainer, fontSize: 12),
                ),
              ],
            ),
          ),
          Icon(LucideIcons.chevronRight, color: w.onContainer),
        ],
      ),
    );
  }
}

class _BreakdownSheet extends StatelessWidget {
  final Payout payout;
  const _BreakdownSheet({required this.payout});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final p = payout;
    Widget line(String k, String v, {bool bold = false}) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Expanded(
            child: Text(k, style: tt.bodyLarge?.copyWith(color: bold ? b.onSurface : b.onSurfaceVariant)),
          ),
          Text(
            v,
            style: tt.bodyLarge?.copyWith(
              fontWeight: bold ? FontWeight.w800 : FontWeight.w600,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(p.campaignTitle, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.headlineSmall),
              ),
              const SizedBox(width: 8),
              StatusChip(status: p.status),
            ],
          ),
          const SizedBox(height: 16),
          line('Gross amount', formatPaise(p.grossPaise)),
          line('Platform commission', '− ${formatPaise(p.commissionPaise)}'),
          line('TDS', '− ${formatPaise(p.tdsPaise)}'),
          Divider(height: 20, color: b.outline),
          line('Net payout', formatPaise(p.netPaise), bold: true),
          const SizedBox(height: 8),
          line(p.paidAt != null ? 'Paid on' : 'Expected on', fmtDate(p.paidAt ?? p.expectedAt)),
          if ((p.utr ?? '').isNotEmpty)
            Row(
              children: [
                Expanded(child: line('UTR', p.utr!)),
                IconButton(
                  tooltip: 'Copy UTR',
                  icon: const Icon(LucideIcons.copy, size: 18),
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: p.utr!));
                    if (context.mounted) showSnack(context, 'UTR copied');
                  },
                ),
              ],
            ),
          const SizedBox(height: 12),
          PillButton(label: 'Done', secondary: true, trailingIcon: LucideIcons.check, onPressed: () => Navigator.pop(context)),
        ],
      ),
    );
  }
}
