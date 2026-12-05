import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/jobs/job_runner.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class InvoiceGenScreen extends ConsumerWidget {
  const InvoiceGenScreen({super.key});

  static Future<void> _create(BuildContext context, WidgetRef ref) async {
    final created = await showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => const _CreateInvoiceSheet(),
    );
    if (created == true && context.mounted) {
      ref.invalidate(creatorInvoicesProvider);
      showSuccess(context, 'Invoice created');
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Invoices',
        actions: [CircleIconButton(icon: LucideIcons.plus, ink: true, tooltip: 'New invoice', onPressed: () => _create(context, ref))],
      ),
      body: AsyncView<List<Invoice>>(
        value: ref.watch(creatorInvoicesProvider),
        onRetry: () => ref.invalidate(creatorInvoicesProvider),
        builder: (list) {
          if (list.isEmpty) {
            return EmptyState(
              image: AppImages.emptyInvoices,
              title: 'No invoices yet',
              subtitle: 'Create a GST-ready invoice for any brand in seconds.',
              action: PillButton(
                label: 'New invoice',
                expand: false,
                trailingIcon: LucideIcons.plus,
                onPressed: () => _create(context, ref),
              ),
            );
          }
          return GlassRefresh(
            onRefresh: () => ref.refresh(creatorInvoicesProvider.future),
            child: ListView.builder(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              itemCount: list.length,
              itemBuilder: (_, i) => _tile(context, ref, list[i]),
            ),
          );
        },
      ),
    );
  }

  Widget _tile(BuildContext c, WidgetRef ref, Invoice inv) {
    final tt = Theme.of(c).textTheme;
    final b = c.velvet;
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
                child: Icon(LucideIcons.receipt, size: 20, color: b.onSurface),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(inv.number, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleLarge?.copyWith(fontSize: 16)),
                    Text(
                      '${inv.brandName} · ${fmtDate(inv.issuedAt)}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              StatusChip(status: inv.status),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(child: _kv(c, 'Amount', formatPaise(inv.amountPaise))),
              Expanded(child: _kv(c, 'GST', formatPaise(inv.gstPaise))),
              Expanded(child: _kv(c, 'Total', formatPaise(inv.totalPaise), bold: true)),
              CircleIconButton(
                icon: LucideIcons.fileDown,
                size: 44,
                iconSize: 18,
                tooltip: 'PDF',
                onPressed: () =>
                    runJob(c, ref, title: 'Invoice ${inv.number}', start: () => ref.read(invoicesRepositoryProvider).pdf(inv.id)),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _kv(BuildContext c, String k, String v, {bool bold = false}) {
    final tt = Theme.of(c).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(k, style: tt.bodySmall?.copyWith(color: c.velvet.onSurfaceVariant)),
        Text(
          v,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: tt.labelLarge?.copyWith(fontWeight: bold ? FontWeight.w800 : FontWeight.w600),
        ),
      ],
    );
  }
}

class _CreateInvoiceSheet extends ConsumerStatefulWidget {
  const _CreateInvoiceSheet();
  @override
  ConsumerState<_CreateInvoiceSheet> createState() => _CreateInvoiceSheetState();
}

class _CreateInvoiceSheetState extends ConsumerState<_CreateInvoiceSheet> {
  final _brand = TextEditingController();
  final _amount = TextEditingController();
  final _description = TextEditingController();
  String? _campaignId;
  bool _gst = true;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _brand.dispose();
    _amount.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final brand = _brand.text.trim();
    final rupees = int.tryParse(_amount.text.trim()) ?? 0;
    final invalid = brand.isEmpty ? 'Enter the brand name' : (rupees <= 0 ? 'Enter an amount' : null);
    if (invalid != null) {
      setState(() => _error = invalid);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final desc = _description.text.trim();
      await ref
          .read(invoicesRepositoryProvider)
          .create(
            InvoiceDraft(
              brandName: brand,
              campaignId: _campaignId,
              amountPaise: rupees * 100,
              applyGst: _gst,
              description: desc.isEmpty ? null : desc,
            ),
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = errorMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final campaigns = <String, Campaign>{
      for (final a in ref.watch(creatorApplicationsProvider).value ?? const <Application>[]) a.campaign.id: a.campaign,
    }.values.toList();
    final rupees = int.tryParse(_amount.text.trim()) ?? 0;
    final gstPaise = _gst ? rupees * 18 : 0;
    return SingleChildScrollView(
      child: VelvetSheet(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('New invoice', style: tt.headlineSmall),
            const SizedBox(height: 16),
            if (campaigns.isNotEmpty) ...[
              Text('Campaign (optional)', style: tt.labelLarge),
              const SizedBox(height: 8),
              FilterPills<String>(
                padding: EdgeInsets.zero,
                options: [for (final c in campaigns) (c.id, c.title)],
                isSelected: (id) => id == _campaignId,
                onTap: (id) => setState(() {
                  if (_campaignId == id) {
                    _campaignId = null;
                  } else {
                    _campaignId = id;
                    final c = campaigns.firstWhere((c) => c.id == id);
                    if (_brand.text.trim().isEmpty) _brand.text = c.brand.name;
                  }
                }),
              ),
              const SizedBox(height: 12),
            ],
            PillInput(
              controller: _brand,
              label: 'Brand name',
              leadingIcon: LucideIcons.store,
              textCapitalization: TextCapitalization.words,
            ),
            const SizedBox(height: 12),
            PillInput(
              controller: _amount,
              label: 'Amount (before GST)',
              prefixText: '₹ ',
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: 12),
            PillInput(controller: _description, label: 'Description', hint: 'e.g. 1 Reel + 3 Stories', maxLines: 2),
            const SizedBox(height: 8),
            GlassSwitchTile(
              contentPadding: EdgeInsets.zero,
              value: _gst,
              onChanged: _busy ? null : (v) => setState(() => _gst = v),
              title: Text('Add GST (18%)', style: tt.bodyLarge),
              subtitle: rupees > 0
                  ? Text('Total ${formatPaise(rupees * 100 + gstPaise)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant))
                  : null,
            ),
            if (_error != null) ...[
              const SizedBox(height: 4),
              Text(_error!, style: tt.bodySmall?.copyWith(color: context.tokens.danger.color)),
            ],
            const SizedBox(height: 12),
            PillButton(label: 'Create invoice', trailingIcon: LucideIcons.check, loading: _busy, onPressed: _busy ? null : _submit),
          ],
        ),
      ),
    );
  }
}
