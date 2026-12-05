import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/jobs/job_runner.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../sheets/add_portfolio_sheet.dart';
import '../sheets/template_picker.dart';

class PortfolioBuilderScreen extends ConsumerStatefulWidget {
  const PortfolioBuilderScreen({super.key});
  @override
  ConsumerState<PortfolioBuilderScreen> createState() => _PortfolioBuilderScreenState();
}

class _PortfolioBuilderScreenState extends ConsumerState<PortfolioBuilderScreen> {
  String? _templateId;
  Set<String>? _selected;

  Future<void> _confirmDelete(PortfolioItem item) async {
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (c) => ConfirmSheet(
        title: 'Remove "${item.title}"?',
        body: 'It will be removed from your portfolio and future exports.',
        confirmLabel: 'Remove',
        onConfirm: () => _doDelete(item),
      ),
    );
  }

  Future<void> _doDelete(PortfolioItem item) async {
    try {
      await ref.read(portfolioRepositoryProvider).delete(item.id);
      _selected?.remove(item.id);
      ref.invalidate(portfolioProvider);
      ref.invalidate(creatorProfileProvider);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _export(List<PortfolioItem> items, List<PortfolioTemplate> templates) async {
    final ids = (_selected ?? items.map((e) => e.id).toSet()).toList();
    final templateId = _templateId ?? (templates.isEmpty ? null : templates.first.id);
    if (templateId == null) return showSnack(context, 'No templates available');
    if (ids.isEmpty) return showSnack(context, 'Select at least one item');
    await runJob(
      context,
      ref,
      title: 'Portfolio PDF',
      start: () => ref.read(portfolioRepositoryProvider).export(templateId: templateId, itemIds: ids),
    );
  }

  @override
  Widget build(BuildContext context) {
    final items = ref.watch(portfolioProvider);
    final templates = ref.watch(portfolioTemplatesProvider).value ?? const <PortfolioTemplate>[];
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Portfolio',
        actions: [
          CircleIconButton(icon: LucideIcons.plus, ink: true, tooltip: 'Add item', onPressed: () => AddPortfolioSheet.show(context)),
        ],
      ),
      body: AsyncView<List<PortfolioItem>>(
        value: items,
        onRetry: () => ref.invalidate(portfolioProvider),
        builder: (list) {
          final selected = _selected ?? list.map((e) => e.id).toSet();
          final tpl = templates.where((t) => t.id == _templateId).firstOrNull ?? templates.firstOrNull;
          if (list.isEmpty) {
            return EmptyState(
              icon: LucideIcons.imagePlus,
              image: AppImages.emptyPortfolio,
              title: 'Build your portfolio',
              subtitle: 'Add your best brand collaborations to share with brands as a PDF.',
              action: PrimaryButton(
                label: 'Add first item',
                icon: LucideIcons.plus,
                expand: false,
                onPressed: () => AddPortfolioSheet.show(context),
              ),
            );
          }
          return CustomScrollView(
            slivers: [
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
                sliver: SliverToBoxAdapter(
                  child: GlassCard(
                    padding: const EdgeInsets.all(12),
                    blur: false,
                    onTap: templates.isEmpty
                        ? null
                        : () async {
                            final id = await TemplatePickerSheet.show(context, templates: templates, current: tpl?.id);
                            if (id != null) setState(() => _templateId = id);
                          },
                    child: Row(
                      children: [
                        if (tpl != null)
                          VelvetImage(
                            url: tpl.previewUrl,
                            fallback: TemplatePickerSheet.fallbackFor(tpl, templates.indexOf(tpl)),
                            width: 48,
                            height: 64,
                            borderRadius: BorderRadius.circular(12),
                          ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Template',
                                style: Theme.of(context).textTheme.bodySmall?.copyWith(color: context.velvet.onSurfaceVariant),
                              ),
                              Text(tpl?.name ?? 'Loading…', style: Theme.of(context).textTheme.titleMedium),
                            ],
                          ),
                        ),
                        const Icon(LucideIcons.chevronRight),
                      ],
                    ),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: SectionHeader(
                  title: '${selected.length} of ${list.length} selected',
                  action: selected.length == list.length ? 'Clear' : 'Select all',
                  onAction: () => setState(() => _selected = selected.length == list.length ? <String>{} : list.map((e) => e.id).toSet()),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 120),
                sliver: SliverGrid.count(
                  crossAxisCount: 2,
                  mainAxisSpacing: 12,
                  crossAxisSpacing: 12,
                  childAspectRatio: 0.72,
                  children: [
                    for (final p in list)
                      _Tile(
                        item: p,
                        selected: selected.contains(p.id),
                        onToggle: () => setState(() {
                          final s = {...selected};
                          s.contains(p.id) ? s.remove(p.id) : s.add(p.id);
                          _selected = s;
                        }),
                        onOpen: () => context.push(Routes.portfolioItem, extra: p),
                        onDelete: () => _confirmDelete(p),
                      ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
      bottomNavigationBar: (items.value?.isEmpty ?? true)
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                child: PillButton(
                  label: 'Export PDF',
                  trailingIcon: LucideIcons.fileDown,
                  onPressed: () => _export(items.value!, templates),
                ),
              ),
            ),
    );
  }
}

class _Tile extends StatelessWidget {
  final PortfolioItem item;
  final bool selected;
  final VoidCallback onToggle;
  final VoidCallback onOpen;
  final VoidCallback onDelete;
  const _Tile({required this.item, required this.selected, required this.onToggle, required this.onOpen, required this.onDelete});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      padding: const EdgeInsets.all(8),
      blur: false,
      onTap: onOpen,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Stack(
              fit: StackFit.expand,
              children: [
                VelvetImage(url: item.coverUrl, fallback: AppImages.emptyPortfolio, borderRadius: BorderRadius.circular(20)),
                Positioned(
                  top: 8,
                  right: 8,
                  child: GestureDetector(
                    onTap: onToggle,
                    child: Container(
                      width: 30,
                      height: 30,
                      decoration: BoxDecoration(
                        color: selected ? b.primary : b.surfaceSolid.withValues(alpha: 0.7),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(selected ? LucideIcons.check : LucideIcons.plus, size: 16, color: selected ? b.onPrimary : b.onSurface),
                    ),
                  ),
                ),
                Positioned(
                  left: 8,
                  bottom: 8,
                  right: 8,
                  child: Wrap(
                    spacing: 4,
                    children: [
                      if (item.views != null) StatPill(icon: LucideIcons.eye, label: formatCount(item.views!), onMedia: true),
                      if (item.likes != null) StatPill(icon: LucideIcons.heart, label: formatCount(item.likes!), onMedia: true),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 8, 0, 0),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                      Text(
                        item.brandName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
                GestureDetector(
                  onTap: onDelete,
                  child: Padding(
                    padding: const EdgeInsets.all(4),
                    child: Icon(LucideIcons.x, size: 16, color: b.onSurfaceVariant),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
