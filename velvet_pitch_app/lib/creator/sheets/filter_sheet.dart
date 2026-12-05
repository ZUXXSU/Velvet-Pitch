import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class FilterSheet extends ConsumerStatefulWidget {
  final String? initType;
  final String? initCategory;
  final String? initTier;
  final int? initBudgetMinPaise;
  final int? initBudgetMaxPaise;
  const FilterSheet({super.key, this.initType, this.initCategory, this.initTier, this.initBudgetMinPaise, this.initBudgetMaxPaise});
  @override
  ConsumerState<FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends ConsumerState<FilterSheet> {
  static const double _maxRupees = 100000;
  static const _fullRange = RangeValues(0, _maxRupees);

  String? _type;
  String? _cat;
  String? _tier;
  RangeValues _budget = _fullRange;

  @override
  void initState() {
    super.initState();
    _type = widget.initType;
    _cat = widget.initCategory;
    _tier = widget.initTier;
    _budget = RangeValues(
      ((widget.initBudgetMinPaise ?? 0) / 100).clamp(0, _maxRupees).toDouble(),
      ((widget.initBudgetMaxPaise ?? (_maxRupees * 100).toInt()) / 100).clamp(0, _maxRupees).toDouble(),
    );
  }

  void _reset() => setState(() {
    _type = null;
    _cat = null;
    _tier = null;
    _budget = _fullRange;
  });

  void _apply() {
    final min = _budget.start <= 0 ? null : (_budget.start.round() * 100).toString();
    final max = _budget.end >= _maxRupees ? null : (_budget.end.round() * 100).toString();
    Navigator.pop<Map<String, String?>>(context, {'type': _type, 'category': _cat, 'tier': _tier, 'budgetMin': min, 'budgetMax': max});
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final lookups = ref.watch(lookupsProvider);
    Widget label(String s) => Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Text(s, style: tt.titleLarge?.copyWith(fontSize: 16)),
    );
    return DraggableScrollableSheet(
      initialChildSize: 0.75,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      expand: false,
      builder: (_, ctrl) => Container(
        decoration: BoxDecoration(
          color: b.surfaceSolid,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
        ),
        child: AsyncView<Lookups>(
          value: lookups,
          onRetry: () => ref.invalidate(lookupsProvider),
          builder: (data) => ListView(
            controller: ctrl,
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(color: b.outline, borderRadius: BorderRadius.circular(2)),
                ),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(child: Text('Filters', style: tt.headlineSmall)),
                  TextButton(onPressed: _reset, child: const Text('Reset')),
                ],
              ),
              const SizedBox(height: 16),
              label('Type'),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final t in const [('paid', 'Paid'), ('barter', 'Barter')])
                    _ChoicePill(label: t.$2, selected: _type == t.$1, onTap: () => setState(() => _type = _type == t.$1 ? null : t.$1)),
                ],
              ),
              const SizedBox(height: 24),
              label('Category'),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final c in data.categories)
                    _ChoicePill(
                      label: '${c.emoji} ${c.label}'.trim(),
                      selected: _cat == c.key,
                      onTap: () => setState(() => _cat = _cat == c.key ? null : c.key),
                    ),
                ],
              ),
              const SizedBox(height: 24),
              label('Follower tier'),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final t in data.tiers)
                    _ChoicePill(
                      label: '${t.label} · ${t.range}',
                      selected: _tier == t.key,
                      onTap: () => setState(() => _tier = _tier == t.key ? null : t.key),
                    ),
                ],
              ),
              const SizedBox(height: 24),
              Row(
                children: [
                  Expanded(child: label('Budget')),
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Text(
                      '${formatPaise(_budget.start.round() * 100)} – '
                      '${formatPaise(_budget.end.round() * 100)}${_budget.end >= _maxRupees ? '+' : ''}',
                      style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ),
                ],
              ),
              RangeSlider(
                values: _budget,
                min: 0,
                max: _maxRupees,
                divisions: 20,
                labels: RangeLabels(formatPaise(_budget.start.round() * 100), formatPaise(_budget.end.round() * 100)),
                onChanged: (v) => setState(() => _budget = v),
              ),
              const SizedBox(height: 24),
              PillButton(label: 'Apply filters', trailingIcon: LucideIcons.check, onPressed: _apply),
            ],
          ),
        ),
      ),
    );
  }
}

class _ChoicePill extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;
  const _ChoicePill({required this.label, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return Material(
      color: selected ? b.primary : b.chip,
      shape: const StadiumBorder(),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          child: Text(
            label,
            style: Theme.of(context).textTheme.labelLarge?.copyWith(
              color: selected ? b.onPrimary : b.onSurface,
              fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            ),
          ),
        ),
      ),
    );
  }
}
