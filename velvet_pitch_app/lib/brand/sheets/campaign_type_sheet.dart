import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';

class CampaignTypeSheet extends StatelessWidget {
  const CampaignTypeSheet({super.key});

  static Future<String?> show(BuildContext c) => showModalBottomSheet<String>(
    context: c,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (_) => const CampaignTypeSheet(),
  );

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final t = context.tokens;
    final tt = Theme.of(context).textTheme;
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Campaign type', style: tt.headlineSmall),
          const SizedBox(height: 4),
          Text('Pick how creators are compensated.', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
          const SizedBox(height: 16),
          _tile(context, 'paid', 'Paid', 'Fixed budget ₹. Agency fee 12–14%.', LucideIcons.indianRupee, t.success),
          const SizedBox(height: 12),
          _tile(context, 'barter', 'Barter', 'Product / service value. Agency fee 8–15%.', LucideIcons.arrowLeftRight, t.barter),
        ],
      ),
    );
  }

  Widget _tile(BuildContext c, String v, String title, String sub, IconData icon, SemanticColor color) {
    final b = c.velvet;
    final tt = Theme.of(c).textTheme;
    return GlassCard(
      blur: false,
      shadow: false,
      color: b.surfaceMuted,
      padding: const EdgeInsets.all(16),
      onTap: () => Navigator.pop(c, v),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(color: color.container, shape: BoxShape.circle),
            child: Icon(icon, color: color.onContainer),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: tt.titleLarge),
                const SizedBox(height: 2),
                Text(sub, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
              ],
            ),
          ),
          Icon(LucideIcons.chevronRight, color: b.onSurfaceVariant),
        ],
      ),
    );
  }
}
