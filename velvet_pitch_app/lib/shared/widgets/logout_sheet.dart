import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/providers/providers.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../theme/velvet_tokens.dart';
import 'common.dart';

class LogoutSheet extends ConsumerWidget {
  const LogoutSheet({super.key});
  static Future<void> show(BuildContext c) =>
      showModalBottomSheet(context: c, backgroundColor: Colors.transparent, builder: (_) => const LogoutSheet());
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cs = Theme.of(context).colorScheme;
    final danger = context.tokens.danger;
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: CircleAvatar(
              radius: 28,
              backgroundColor: danger.container,
              child: Icon(LucideIcons.logOut, color: danger.onContainer, size: 26),
            ),
          ),
          const SizedBox(height: 12),
          const Center(
            child: Text('Log out?', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          ),
          const SizedBox(height: 4),
          Center(
            child: Text(
              'You will need to log in again next time.',
              style: TextStyle(color: cs.onSurfaceVariant, fontSize: 13),
              textAlign: TextAlign.center,
            ),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Padding(padding: EdgeInsets.symmetric(vertical: 14), child: Text('Cancel')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: danger.color, foregroundColor: danger.onColor),
                  onPressed: () {
                    Navigator.pop(context);
                    ref.read(sessionProvider.notifier).logout();
                  },
                  child: const Padding(padding: EdgeInsets.symmetric(vertical: 14), child: Text('Log out')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
