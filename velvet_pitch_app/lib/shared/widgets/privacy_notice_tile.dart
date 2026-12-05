import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers/providers.dart';
import '../theme/velvet_tokens.dart';
import '../util/links.dart';

class PrivacyNoticeTile extends ConsumerWidget {
  const PrivacyNoticeTile({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final notice = ref.watch(privacyNoticeProvider);
    final n = notice.value;
    final officer = n?.grievanceOfficer;
    return Column(
      children: [
        ListTile(
          leading: Icon(LucideIcons.fileText, color: b.onSurface),
          title: const Text('Privacy notice'),
          subtitle: Text(
            n == null ? (notice.hasError ? 'Unavailable right now' : 'Loading…') : 'Version ${n.version}',
            style: TextStyle(color: b.onSurfaceVariant, fontSize: 12),
          ),
          trailing: const Icon(LucideIcons.externalLink),
          onTap: n == null || n.noticeUrl.isEmpty ? null : () => openExternal(context, n.noticeUrl),
        ),
        if (officer != null)
          ListTile(
            leading: Icon(LucideIcons.mail, color: b.onSurface),
            title: const Text('Grievance officer'),
            subtitle: Text('${officer.name} · ${officer.email}', style: TextStyle(color: b.onSurfaceVariant, fontSize: 12)),
            trailing: const Icon(LucideIcons.chevronRight),
            onTap: () => openExternal(context, 'mailto:${officer.email}'),
          ),
      ],
    );
  }
}
