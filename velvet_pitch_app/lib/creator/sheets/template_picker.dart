import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class TemplatePickerSheet extends StatelessWidget {
  final List<PortfolioTemplate> templates;
  final String? current;
  const TemplatePickerSheet({super.key, required this.templates, required this.current});

  static Future<String?> show(BuildContext c, {required List<PortfolioTemplate> templates, String? current}) =>
      showModalBottomSheet<String>(
        context: c,
        backgroundColor: Colors.transparent,
        isScrollControlled: true,
        builder: (_) => TemplatePickerSheet(templates: templates, current: current),
      );

  static String fallbackFor(PortfolioTemplate t, int index) {
    final n = t.name.toLowerCase();
    if (n.contains('minimal') || n.contains('mono')) return AppImages.templateMinimal;
    if (n.contains('bold')) return AppImages.templateBold;
    if (n.contains('editorial')) return AppImages.templateEditorial;
    if (n.contains('split')) return AppImages.templateSplit;
    if (n.contains('grid')) return AppImages.templateGrid;
    const all = [
      AppImages.templateMinimal,
      AppImages.templateBold,
      AppImages.templateEditorial,
      AppImages.templateGrid,
      AppImages.templateSplit,
    ];
    return all[index % all.length];
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Choose a template', style: tt.headlineSmall),
          const SizedBox(height: 16),
          SizedBox(
            height: 260 * MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.4),
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: templates.length,
              separatorBuilder: (_, __) => const SizedBox(width: 12),
              itemBuilder: (_, i) {
                final t = templates[i];
                final selected = t.id == current;
                return GestureDetector(
                  onTap: () => Navigator.pop(context, t.id),
                  child: SizedBox(
                    width: 160,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Stack(
                          children: [
                            Container(
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(24),
                                border: Border.all(color: selected ? b.primary : Colors.transparent, width: 3),
                              ),
                              child: VelvetImage(
                                url: t.previewUrl,
                                fallback: fallbackFor(t, i),
                                width: 160,
                                height: 213,
                                borderRadius: BorderRadius.circular(21),
                              ),
                            ),
                            if (selected)
                              Positioned(
                                top: 10,
                                right: 10,
                                child: Container(
                                  width: 28,
                                  height: 28,
                                  decoration: BoxDecoration(color: b.primary, shape: BoxShape.circle),
                                  child: Icon(LucideIcons.check, size: 16, color: b.onPrimary),
                                ),
                              ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(t.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                      ],
                    ),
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
