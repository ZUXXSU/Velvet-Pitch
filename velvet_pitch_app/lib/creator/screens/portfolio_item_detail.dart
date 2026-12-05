import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/share_export_sheet.dart';
import '../sheets/add_portfolio_sheet.dart';

class PortfolioItemDetailScreen extends ConsumerWidget {
  final PortfolioItem item;
  const PortfolioItemDetailScreen({super.key, required this.item});

  Future<void> _delete(BuildContext context, WidgetRef ref) async {
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (_) => ConfirmSheet(
        title: 'Remove this item?',
        body: 'It will be removed from your portfolio.',
        confirmLabel: 'Remove',
        onConfirm: () async {
          try {
            await ref.read(portfolioRepositoryProvider).delete(item.id);
            ref.invalidate(portfolioProvider);
            ref.invalidate(creatorProfileProvider);
            if (context.mounted) context.pop();
          } catch (e) {
            if (context.mounted) showError(context, e);
          }
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final live = ref.watch(portfolioProvider).value?.where((p) => p.id == item.id).firstOrNull ?? item;
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: live.brandName,
        actions: [
          CircleIconButton(
            icon: LucideIcons.share2,
            tooltip: 'Share',
            onPressed: () => ShareExportSheet.show(context, title: live.title, url: live.link),
          ),
          CircleIconButton(
            icon: LucideIcons.pencil,
            tooltip: 'Edit',
            onPressed: () => AddPortfolioSheet.show(context, editing: live),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          MediaCard(
            imageUrl: live.coverUrl,
            fallbackAsset: AppImages.emptyPortfolio,
            aspectRatio: 4 / 5,
            topLeft: [StatPill(icon: LucideIcons.video, label: live.type, onMedia: true)],
            bottomStats: [
              if (live.views != null) StatPill(icon: LucideIcons.eye, label: formatCount(live.views!), onMedia: true),
              if (live.likes != null) StatPill(icon: LucideIcons.heart, label: formatCount(live.likes!), onMedia: true),
            ],
            footer: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(live.title, style: tt.headlineSmall),
                const SizedBox(height: 4),
                Text('for ${live.brandName}', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (live.link.isNotEmpty)
            PillButton(label: 'Open post', trailingIcon: LucideIcons.externalLink, onPressed: () => openExternal(context, live.link)),
          const SizedBox(height: 8),
          PillButton(
            label: 'Remove from portfolio',
            secondary: true,
            trailingIcon: LucideIcons.x,
            foreground: b.live,
            onPressed: () => _delete(context, ref),
          ),
        ],
      ),
    );
  }
}
