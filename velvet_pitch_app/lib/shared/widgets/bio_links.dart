import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers/providers.dart';
import '../util/links.dart';
import 'flair_badges.dart';
import 'velvet/velvet.dart';

class BioThemeSpec {
  final String label;
  final List<Color> gradient;
  final Color ink;
  final Color tile;
  const BioThemeSpec(this.label, this.gradient, this.ink, this.tile);

  static BioThemeSpec of(String theme) => switch (theme) {
    'noir' => const BioThemeSpec('Noir', [Color(0xFF141018), Color(0xFF2B2230)], Colors.white, Color(0x26FFFFFF)),
    'rose_gold' => const BioThemeSpec('Rose gold', [Color(0xFFF6C9B8), Color(0xFFD99A8B)], Color(0xFF4A2219), Color(0x66FFFFFF)),
    'aurora' => const BioThemeSpec('Aurora', [Color(0xFF3A1C71), Color(0xFF4AC6B7)], Colors.white, Color(0x33FFFFFF)),
    'pearl' => const BioThemeSpec('Pearl', [Color(0xFFFDFBF7), Color(0xFFE9E4F0)], Color(0xFF2B2433), Color(0xB3FFFFFF)),
    _ => const BioThemeSpec('Velvet', [Color(0xFF7A1F4B), Color(0xFFC2457A)], Colors.white, Color(0x2EFFFFFF)),
  };
}

class BioLinksPanel extends StatelessWidget {
  final String theme;
  final List<BioLink> links;
  final ValueChanged<BioLink>? onTap;
  const BioLinksPanel({super.key, required this.theme, required this.links, this.onTap});

  @override
  Widget build(BuildContext context) {
    final s = BioThemeSpec.of(theme);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        gradient: LinearGradient(colors: s.gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
        borderRadius: BorderRadius.circular(26),
      ),
      child: Column(
        children: [
          for (var i = 0; i < links.length; i++)
            StaggerIn(
              index: i,
              child: Padding(
                padding: EdgeInsets.only(bottom: i == links.length - 1 ? 0 : 10),
                child: Material(
                  color: s.tile,
                  borderRadius: BorderRadius.circular(18),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(18),
                    onTap: onTap == null ? null : () => onTap!(links[i]),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              links[i].title,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.center,
                              style: TextStyle(color: s.ink, fontWeight: FontWeight.w600),
                            ),
                          ),
                          Icon(LucideIcons.arrowUpRight, size: 16, color: s.ink),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class PublicBioSection extends ConsumerWidget {
  final String handle;
  const PublicBioSection({super.key, required this.handle});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bio = ref.watch(publicBioProvider(handle)).value;
    if (bio == null || bio.links.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: BioLinksPanel(
        theme: bio.theme,
        links: bio.links,
        onTap: (l) async {
          try {
            await ref.read(creatorToolsRepositoryProvider).clickBioLink(l.id);
          } catch (_) {}
          if (context.mounted) await openExternal(context, l.url);
        },
      ),
    );
  }
}

class PublicBioFlair extends ConsumerWidget {
  final String handle;
  const PublicBioFlair({super.key, required this.handle});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final f = ref.watch(publicBioProvider(handle)).value?.flair;
    if (f == null || f.isEmpty) return const SizedBox.shrink();
    return Padding(padding: const EdgeInsets.only(top: 10), child: FlairBadges(flair: f));
  }
}
