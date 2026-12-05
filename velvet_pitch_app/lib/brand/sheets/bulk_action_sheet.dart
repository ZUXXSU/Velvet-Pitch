import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';

class BulkActionSheet extends StatelessWidget {
  final int count;
  const BulkActionSheet({super.key, required this.count});

  static Future<String?> show(BuildContext c, {required int count}) => showModalBottomSheet<String>(
    context: c,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (_) => BulkActionSheet(count: count),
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
          Text('Bulk actions', style: tt.headlineSmall),
          const SizedBox(height: 4),
          Text('$count applicant${count == 1 ? '' : 's'} selected', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
          const SizedBox(height: 16),
          _row(context, LucideIcons.star, t.warning, 'Shortlist selected', 'shortlist'),
          const SizedBox(height: 8),
          _row(context, LucideIcons.checkCircle, t.success, 'Approve selected', 'approve'),
          const SizedBox(height: 8),
          _row(context, LucideIcons.x, t.danger, 'Reject selected', 'reject'),
        ],
      ),
    );
  }

  Widget _row(BuildContext c, IconData icon, SemanticColor color, String label, String value) {
    final b = c.velvet;
    return GlassCard(
      blur: false,
      shadow: false,
      color: b.surfaceMuted,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      onTap: () => Navigator.pop(c, value),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(color: color.container, shape: BoxShape.circle),
            child: Icon(icon, size: 20, color: color.onContainer),
          ),
          const SizedBox(width: 12),
          Expanded(child: Text(label, maxLines: 2, overflow: TextOverflow.ellipsis, style: Theme.of(c).textTheme.titleMedium)),
          Icon(LucideIcons.chevronRight, color: b.onSurfaceVariant),
        ],
      ),
    );
  }
}
