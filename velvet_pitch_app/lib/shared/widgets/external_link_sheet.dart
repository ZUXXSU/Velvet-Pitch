import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../theme/velvet_tokens.dart';
import 'common.dart';
import '../util/links.dart';

class ExternalLinkSheet extends StatelessWidget {
  final String url;
  final String source;
  const ExternalLinkSheet({super.key, required this.url, required this.source});
  static Future<void> show(BuildContext c, {required String url, required String source}) => showModalBottomSheet(
    context: c,
    backgroundColor: Colors.transparent,
    builder: (_) => ExternalLinkSheet(url: url, source: source),
  );
  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final info = context.tokens.info;
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 22,
                backgroundColor: info.container,
                child: Icon(LucideIcons.externalLink, color: info.onContainer),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Text('Leaving Velvet Pitch', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text('Opening $source', style: TextStyle(color: cs.onSurfaceVariant, fontSize: 12)),
          const SizedBox(height: 4),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: cs.surfaceContainerHigh, borderRadius: BorderRadius.circular(10)),
            child: Row(
              children: [
                const Icon(LucideIcons.link, size: 14),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    url,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12, fontFamily: 'monospace'),
                  ),
                ),
              ],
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
                child: FilledButton.icon(
                  onPressed: () {
                    Navigator.pop(context);
                    openExternal(context, url);
                  },
                  icon: const Icon(LucideIcons.externalLink, size: 16),
                  label: const Padding(padding: EdgeInsets.symmetric(vertical: 14), child: Text('Open')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
