import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers/providers.dart';
import '../../shared/store/store_widgets.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/velvet/velvet.dart';

class AiBriefSheet extends ConsumerStatefulWidget {
  final String initialProduct;
  final List<String> deliverables;
  final int? budgetPaise;
  final BuildContext? parent;
  const AiBriefSheet({super.key, this.initialProduct = '', this.deliverables = const [], this.budgetPaise, this.parent});

  static Future<AiBrief?> show(BuildContext context, {String initialProduct = '', List<String> deliverables = const [], int? budgetPaise}) =>
      showModalBottomSheet<AiBrief>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => AiBriefSheet(initialProduct: initialProduct, deliverables: deliverables, budgetPaise: budgetPaise, parent: context),
      );

  @override
  ConsumerState<AiBriefSheet> createState() => _AiBriefSheetState();
}

class _AiBriefSheetState extends ConsumerState<AiBriefSheet> {
  late final _product = TextEditingController(text: widget.initialProduct);
  final _audience = TextEditingController();
  String _goal = 'awareness';
  String _tone = 'fun';
  bool _busy = false;

  @override
  void dispose() {
    _product.dispose();
    _audience.dispose();
    super.dispose();
  }

  Future<void> _run() async {
    final product = _product.text.trim();
    final audience = _audience.text.trim();
    if (product.isEmpty || audience.isEmpty) return;
    setState(() => _busy = true);
    try {
      final brief = await ref
          .read(insightsRepositoryProvider)
          .brief(
            goal: _goal,
            product: product,
            audience: audience,
            tone: _tone,
            deliverables: widget.deliverables.isEmpty ? null : widget.deliverables,
            budgetPaise: widget.budgetPaise,
          );
      if (mounted) Navigator.of(context).pop(brief);
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      final parent = widget.parent;
      if (paywallFromError(e) != null && parent != null && parent.mounted) {
        Navigator.of(context).pop();
        await maybePaywall(parent, e);
      } else {
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('✨ Write with AI', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 12),
          PillInput(controller: _product, label: 'Product', hint: 'e.g. Vitamin C serum', textCapitalization: TextCapitalization.sentences),
          const SizedBox(height: 12),
          FilterPills<String>(
            padding: EdgeInsets.zero,
            options: const [('awareness', 'Awareness'), ('sales', 'Sales'), ('app_installs', 'App installs'), ('launch', 'Launch'), ('ugc', 'UGC')],
            isSelected: (v) => v == _goal,
            onTap: (v) => setState(() => _goal = v),
          ),
          const SizedBox(height: 8),
          FilterPills<String>(
            padding: EdgeInsets.zero,
            options: const [('fun', 'Fun'), ('premium', 'Premium'), ('informative', 'Informative'), ('emotional', 'Emotional')],
            isSelected: (v) => v == _tone,
            onTap: (v) => setState(() => _tone = v),
          ),
          const SizedBox(height: 16),
          PrimaryButton(label: 'Generate brief', icon: LucideIcons.sparkles, loading: _busy, onPressed: _busy ? null : _run),
        ],
      ),
    );
  }
}
