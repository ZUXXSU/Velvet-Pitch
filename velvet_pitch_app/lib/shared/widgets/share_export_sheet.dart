import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../theme/velvet_tokens.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'common.dart';
import '../util/feedback.dart';
import '../util/links.dart';

class ShareExportSheet extends StatelessWidget {
  final String title;
  final String? url;
  final VoidCallback? onDownloadPdf;
  const ShareExportSheet({super.key, this.title = 'Share', this.url, this.onDownloadPdf});
  static Future<void> show(BuildContext c, {String title = 'Share', String? url, VoidCallback? onDownloadPdf}) => showModalBottomSheet(
    context: c,
    backgroundColor: Colors.transparent,
    builder: (_) => ShareExportSheet(title: title, url: url, onDownloadPdf: onDownloadPdf),
  );

  Future<void> _act(BuildContext context, String action) async {
    final link = url ?? '';
    switch (action) {
      case 'Copy link':
        await Clipboard.setData(ClipboardData(text: link));
        if (context.mounted) showSnack(context, 'Link copied');
      case 'WhatsApp':
        if (context.mounted) await openExternal(context, 'https://wa.me/?text=${Uri.encodeComponent('$title $link')}');
      case 'Email':
        await launchUrl(Uri(scheme: 'mailto', queryParameters: {'subject': title, 'body': link}));
      case 'Download PDF':
        if (onDownloadPdf != null) {
          onDownloadPdf!();
        } else if (link.isNotEmpty && context.mounted) {
          await openExternal(context, link);
        }
      default:
        await SharePlus.instance.share(ShareParams(text: link, subject: title));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final cs = Theme.of(context).colorScheme;
    final actions = <(IconData, String, Color, Color)>[
      (LucideIcons.copy, 'Copy link', t.info.color, t.info.container),
      (LucideIcons.messageCircle, 'WhatsApp', t.success.color, t.success.container),
      (LucideIcons.mail, 'Email', t.warning.color, t.warning.container),
      (LucideIcons.download, 'Download PDF', t.barter.color, t.barter.container),
      (LucideIcons.share2, 'More', cs.tertiary, cs.tertiaryContainer),
    ];
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(height: 16),
          SizedBox(
            height: 92,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: actions.length,
              separatorBuilder: (_, __) => const SizedBox(width: 16),
              itemBuilder: (_, i) {
                final a = actions[i];
                return InkWell(
                  onTap: () {
                    Navigator.pop(context);
                    _act(context, a.$2);
                  },
                  borderRadius: BorderRadius.circular(999),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 56,
                        height: 56,
                        decoration: BoxDecoration(color: a.$4, shape: BoxShape.circle),
                        child: Icon(a.$1, color: a.$3),
                      ),
                      const SizedBox(height: 6),
                      Text(a.$2, style: const TextStyle(fontSize: 11)),
                    ],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
