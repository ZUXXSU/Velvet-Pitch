import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/config/env.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class BillingScreen extends ConsumerWidget {
  const BillingScreen({super.key});

  static String billingUrl([String? invoiceId]) =>
      invoiceId == null ? '${Env.webBaseUrl}/billing/' : '${Env.webBaseUrl}/billing/?invoice=$invoiceId';

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final summary = ref.watch(billingSummaryProvider);
    final invoices = ref.watch(brandInvoicesProvider);
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Billing',
        actions: [
          CircleIconButton(
            icon: LucideIcons.externalLink,
            tooltip: 'Open billing on web',
            onPressed: () => openExternal(context, billingUrl()),
          ),
        ],
      ),
      body: GlassRefresh(
        onRefresh: () async {
          ref.invalidate(billingSummaryProvider);
          ref.invalidate(brandInvoicesProvider);
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
          children: [
            AsyncView<BillingSummary>(
              value: summary,
              onRetry: () => ref.invalidate(billingSummaryProvider),
              builder: (s) => GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Outstanding', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
                    const SizedBox(height: 4),
                    Text(formatPaise(s.outstandingPaise), style: tt.displaySmall),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        StatPill(icon: LucideIcons.calendar, label: 'MTD ${formatPaise(s.spendMtdPaise)}'),
                        StatPill(icon: LucideIcons.wallet, label: 'Lifetime ${formatPaise(s.paidLifetimePaise)}'),
                        if (s.lastPaymentAt != null)
                          StatPill(icon: LucideIcons.checkCircle2, label: 'Last paid ${fmtDay(s.lastPaymentAt)}'),
                      ],
                    ),
                    const SizedBox(height: 16),
                    PillButton(
                      label: 'Pay on web',
                      trailingIcon: LucideIcons.externalLink,
                      onPressed: () => openExternal(context, billingUrl()),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Payments are completed securely on the Velvet Pitch web app.',
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
            ),
            const SectionHeader(title: 'Invoices'),
            AsyncView<List<Invoice>>(
              value: invoices,
              onRetry: () => ref.invalidate(brandInvoicesProvider),
              builder: (list) => list.isEmpty
                  ? const EmptyState(
                      icon: LucideIcons.receipt,
                      image: AppImages.emptyInvoices,
                      title: 'No invoices yet',
                      subtitle: 'Invoices for your campaigns will appear here.',
                    )
                  : Column(
                      children: [
                        for (final inv in list)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: GlassCard(
                              blur: false,
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(child: Text(inv.number, style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis)),
                                      StatusChip(status: inv.status),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '${fmtDate(inv.issuedAt)} · GST ${formatPaise(inv.gstPaise)}',
                                    style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                                  ),
                                  const SizedBox(height: 8),
                                  Row(
                                    children: [
                                      Expanded(
                                        child: FittedBox(
                                          fit: BoxFit.scaleDown,
                                          alignment: Alignment.centerLeft,
                                          child: Text(formatPaise(inv.totalPaise), style: tt.headlineSmall),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      if (inv.status == 'pending')
                                        Flexible(
                                          child: FittedBox(
                                            fit: BoxFit.scaleDown,
                                            alignment: Alignment.centerRight,
                                            child: PillButton(
                                              label: 'Pay on web',
                                              expand: false,
                                              trailingIcon: LucideIcons.arrowUpRight,
                                              onPressed: () => openExternal(context, billingUrl(inv.id)),
                                            ),
                                          ),
                                        )
                                      else if (inv.pdfUrl != null)
                                        CircleIconButton(
                                          icon: LucideIcons.download,
                                          tooltip: 'Download PDF',
                                          onPressed: () => openExternal(context, inv.pdfUrl!),
                                        ),
                                    ],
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
}
