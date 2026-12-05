import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/jobs/job_runner.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../discovery/discovery_screens.dart';

class RateCardScreen extends ConsumerStatefulWidget {
  const RateCardScreen({super.key});
  @override
  ConsumerState<RateCardScreen> createState() => _RateCardScreenState();
}

class _RateCardScreenState extends ConsumerState<RateCardScreen> {
  final _brand = TextEditingController();
  final _rate = TextEditingController();
  final List<TextEditingController> _deliverables = [TextEditingController()];
  bool _rateTouched = false;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    ref.listenManual<AsyncValue<CreatorProfile>>(creatorProfileProvider, (_, next) {
      final paise = next.value?.ratePaise;
      if (!_rateTouched && paise != null && _rate.text.isEmpty) _rate.text = '${(paise / 100).round()}';
    }, fireImmediately: true);
  }

  @override
  void dispose() {
    _brand.dispose();
    _rate.dispose();
    for (final c in _deliverables) {
      c.dispose();
    }
    super.dispose();
  }

  void _addRow() => setState(() => _deliverables.add(TextEditingController()));

  void _removeRow(int i) {
    final c = _deliverables.removeAt(i);
    setState(() {});
    WidgetsBinding.instance.addPostFrameCallback((_) => c.dispose());
  }

  Future<void> _generate() async {
    final brand = _brand.text.trim();
    final deliverables = [
      for (final c in _deliverables)
        if (c.text.trim().isNotEmpty) c.text.trim(),
    ];
    final rupees = int.tryParse(_rate.text.trim()) ?? 0;
    if (brand.isEmpty) return showSnack(context, 'Enter the brand name');
    if (deliverables.isEmpty) return showSnack(context, 'Add at least one deliverable');
    if (rupees <= 0) return showSnack(context, 'Enter your rate');
    setState(() => _busy = true);
    try {
      await runJob(
        context,
        ref,
        title: 'Rate card',
        start: () => ref.read(rateCardRepositoryProvider).generate(brandName: brand, deliverables: deliverables, ratePaise: rupees * 100),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Rate card'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          const RateSuggestionsCard(),
          const SizedBox(height: 20),
          PillInput(
            controller: _brand,
            label: 'Brand name',
            leadingIcon: LucideIcons.store,
            textCapitalization: TextCapitalization.words,
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              Expanded(child: Text('Deliverables', style: tt.titleLarge)),
              CircleIconButton(icon: LucideIcons.plus, size: 40, iconSize: 18, tooltip: 'Add deliverable', onPressed: _addRow),
            ],
          ),
          const SizedBox(height: 8),
          for (var i = 0; i < _deliverables.length; i++)
            Padding(
              key: ObjectKey(_deliverables[i]),
              padding: const EdgeInsets.only(bottom: 8),
              child: PillInput(
                controller: _deliverables[i],
                hint: i == 0 ? 'e.g. 1 Reel (30–45s)' : 'e.g. 3 Stories with link',
                textCapitalization: TextCapitalization.sentences,
                trailingIcon: _deliverables.length > 1 ? LucideIcons.x : null,
                trailingInk: false,
                onTrailing: _deliverables.length > 1 ? () => _removeRow(i) : null,
                onChanged: (_) => setState(() {}),
              ),
            ),
          const SizedBox(height: 12),
          PillInput(
            controller: _rate,
            label: 'Total rate',
            prefixText: '₹ ',
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            onChanged: (_) => setState(() => _rateTouched = true),
          ),
          const SizedBox(height: 20),
          _preview(context),
          const SizedBox(height: 8),
          Text(
            'The PDF is generated on our servers — you can open or share it when ready.',
            textAlign: TextAlign.center,
            style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
          child: PillButton(label: 'Generate PDF', trailingIcon: LucideIcons.fileDown, loading: _busy, onPressed: _busy ? null : _generate),
        ),
      ),
    );
  }

  Widget _preview(BuildContext c) {
    final tt = Theme.of(c).textTheme;
    final b = c.velvet;
    final me = ref.watch(creatorProfileProvider).value;
    final rows = [
      for (final d in _deliverables)
        if (d.text.trim().isNotEmpty) d.text.trim(),
    ];
    final rupees = int.tryParse(_rate.text.trim()) ?? 0;
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('COMMERCIAL', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant, letterSpacing: 3)),
          const SizedBox(height: 8),
          if (me != null) Text('${me.name} · ${me.handle}', style: tt.titleLarge),
          const SizedBox(height: 16),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: b.surfaceMuted, borderRadius: BorderRadius.circular(20)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'For: ${_brand.text.trim().isEmpty ? '—' : _brand.text.trim()}',
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
                const SizedBox(height: 6),
                if (rows.isEmpty)
                  Text('Add deliverables above', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant))
                else
                  for (final r in rows) Text('• $r', style: tt.bodyLarge?.copyWith(fontWeight: FontWeight.w600)),
              ],
            ),
          ),
          const SizedBox(height: 12),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(formatPaise(rupees * 100), maxLines: 1, style: tt.displaySmall),
          ),
          const SizedBox(height: 4),
          Text('+ GST · valid 30 days', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
        ],
      ),
    );
  }
}
