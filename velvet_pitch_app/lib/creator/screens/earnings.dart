import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/providers/providers.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/mini_bar_chart.dart';
import '../../shared/widgets/velvet/velvet.dart';

class EarningsScreen extends ConsumerStatefulWidget {
  const EarningsScreen({super.key});
  @override
  ConsumerState<EarningsScreen> createState() => _EarningsScreenState();
}

class _EarningsScreenState extends ConsumerState<EarningsScreen> {
  String? _fy;
  String? _exporting;

  Future<void> _export(BuildContext bc, String fy, String format) async {
    setState(() => _exporting = format);
    final box = bc.findRenderObject() as RenderBox?;
    try {
      final f = await ref.read(creatorToolsRepositoryProvider).exportEarnings(fy, format);
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile.fromData(f.bytes, mimeType: f.mime, name: f.name)],
          fileNameOverrides: [f.name],
          subject: 'Earnings FY $fy',
          sharePositionOrigin: box == null ? null : box.localToGlobal(Offset.zero) & box.size,
        ),
      );
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _exporting = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(earningsProvider(_fy));
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Earnings'),
      body: AsyncView<Earnings>(
        value: value,
        onRetry: () => ref.invalidate(earningsProvider(_fy)),
        builder: (e) => GlassRefresh(
          onRefresh: () async {
            ref.invalidate(earningsProvider(_fy));
            await ref.read(earningsProvider(_fy).future);
          },
          child: _body(e),
        ),
      ),
    );
  }

  Widget _body(Earnings e) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final t = context.tokens;
    final fys = e.fys.isEmpty ? [e.fy] : e.fys;
    final tot = e.totals;
    final children = <Widget>[
      SizedBox(
        height: 44,
        child: ListView(
          scrollDirection: Axis.horizontal,
          children: [
            for (final f in fys)
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: GlassChip(label: 'FY $f', selected: f == e.fy, onTap: () => setState(() => _fy = f)),
              ),
          ],
        ),
      ),
      const SizedBox(height: 12),
      GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Gross earnings · FY ${e.fy}', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
            const SizedBox(height: 6),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: CountUp(value: tot.grossPaise / 100, format: (v) => formatPaise(v * 100), style: tt.displaySmall),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                StatPill(icon: LucideIcons.wallet, label: '${formatPaise(tot.netPaise)} net'),
                StatPill(icon: LucideIcons.check, label: '${formatPaise(tot.paidPaise)} paid', color: t.success.color),
                StatPill(icon: LucideIcons.hourglass, label: '${formatPaise(tot.pendingPaise)} pending', color: t.warning.color),
                StatPill(icon: LucideIcons.percent, label: '${formatPaise(tot.commissionPaise)} commission'),
              ],
            ),
          ],
        ),
      ),
      if (e.monthly.isNotEmpty) ...[
        const SectionHeader(title: 'Monthly'),
        GlassCard(
          blur: false,
          child: LayoutBuilder(
            builder: (context, box) {
              final data = [for (final m in e.monthly) (_monthLabel(m.month, box.maxWidth), m.netPaise / 100)];
              final hasAny = data.any((d) => d.$2 > 0);
              return hasAny
                  ? MiniBarChart(data: data, height: 150)
                  : Padding(
                      padding: const EdgeInsets.symmetric(vertical: 24),
                      child: Center(child: Text('No earnings this year yet', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant))),
                    );
            },
          ),
        ),
      ],
      if (e.byBrand.isNotEmpty) ...[
        const SectionHeader(title: 'By brand'),
        GlassCard(
          blur: false,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
          child: Column(
            children: [
              for (final br in e.byBrand)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              '${br.brandName} · ${br.count}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: tt.labelLarge,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(formatPaise(br.netPaise), style: tt.labelLarge?.copyWith(fontWeight: FontWeight.w700)),
                        ],
                      ),
                      const SizedBox(height: 6),
                      AnimatedProgress(value: tot.netPaise == 0 ? 0 : br.netPaise / tot.netPaise),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
      const SectionHeader(title: 'Tax summary'),
      GlassCard(
        blur: false,
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
        child: Column(
          children: [
            _kv(context, 'TDS deducted', formatPaise(e.tax.tdsPaise)),
            for (final s in e.tax.tdsBySection) _kv(context, '  Section ${s.$1}', formatPaise(s.$2), muted: true),
            _kv(context, 'Invoiced (${e.tax.invoiceCount})', formatPaise(e.tax.invoicedPaise)),
            _kv(context, 'GST invoiced', formatPaise(e.tax.gstInvoicedPaise)),
          ],
        ),
      ),
      const SectionHeader(title: 'Payouts'),
      if (e.payouts.isEmpty)
        const EmptyState(icon: LucideIcons.wallet, title: 'No payouts in this year', subtitle: 'Payouts for approved campaigns appear here.')
      else
        GlassCard(
          blur: false,
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Column(
            children: [
              for (final p in e.payouts)
                AvatarListTile(
                  leading: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(color: (p.status == 'paid' ? t.success : t.warning).container, shape: BoxShape.circle),
                    child: Icon(
                      p.status == 'paid' ? LucideIcons.check : LucideIcons.hourglass,
                      size: 18,
                      color: (p.status == 'paid' ? t.success : t.warning).onContainer,
                    ),
                  ),
                  avatarSize: 44,
                  title: p.campaignTitle,
                  subtitle: [
                    if (p.brandName.isNotEmpty) p.brandName,
                    p.status == 'paid' ? 'Paid ${fmtDate(p.paidAt)}' : 'Expected ${fmtDate(p.expectedAt)}',
                  ].join(' · '),
                  trailing: Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(formatPaise(p.netPaise), style: tt.labelLarge?.copyWith(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 4),
                      StatusChip(status: p.status),
                    ],
                  ),
                ),
            ],
          ),
        ),
      const SectionHeader(title: 'Export'),
      Builder(
        builder: (bc) => Row(
          children: [
            Expanded(
              child: GlassButton(
                label: 'CSV',
                compact: true,
                leadingIcon: LucideIcons.fileSpreadsheet,
                trailingIcon: null,
                loading: _exporting == 'csv',
                onPressed: _exporting != null ? null : () => _export(bc, e.fy, 'csv'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: GlassButton(
                label: 'PDF',
                compact: true,
                secondary: true,
                leadingIcon: LucideIcons.fileDown,
                trailingIcon: null,
                loading: _exporting == 'pdf',
                onPressed: _exporting != null ? null : () => _export(bc, e.fy, 'pdf'),
              ),
            ),
          ],
        ),
      ),
    ];
    return ListView(padding: const EdgeInsets.fromLTRB(20, 8, 20, 32), children: StaggerIn.list(children));
  }

  String _monthLabel(String ym, double width) {
    final d = DateTime.tryParse('$ym-01');
    if (d == null) return ym;
    final s = DateFormat('MMM').format(d);
    return width < 360 ? s.substring(0, 1) : s;
  }

  Widget _kv(BuildContext context, String k, String v, {bool muted = false}) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Expanded(
            child: Text(k, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodyMedium?.copyWith(color: muted ? b.onSurfaceVariant : null)),
          ),
          const SizedBox(width: 8),
          Text(v, style: tt.labelLarge?.copyWith(fontWeight: muted ? FontWeight.w500 : FontWeight.w700)),
        ],
      ),
    );
  }
}
