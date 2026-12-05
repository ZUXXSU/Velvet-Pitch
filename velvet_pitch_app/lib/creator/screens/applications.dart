import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/page_avatar.dart';
import '../../l10n/l10n.dart';

enum _Group { all, applied, shortlisted, inProgress, completed, closed }

const _groupLabels = {
  _Group.all: 'All',
  _Group.applied: 'Applied',
  _Group.shortlisted: 'Shortlisted',
  _Group.inProgress: 'In progress',
  _Group.completed: 'Completed',
  _Group.closed: 'Closed',
};

const _groupStatuses = {
  _Group.applied: {'applied', 'under_review', 'pending_review', 'pending'},
  _Group.shortlisted: {'shortlisted'},
  _Group.inProgress: {'accepted', 'content_submitted', 'live'},
  _Group.completed: {'completed', 'paid'},
  _Group.closed: {'rejected', 'withdrawn', 'cancelled', 'expired'},
};

bool _inGroup(Application a, _Group g) => g == _Group.all || (_groupStatuses[g]?.contains(a.status) ?? false);

class ApplicationsScreen extends ConsumerStatefulWidget {
  const ApplicationsScreen({super.key});
  @override
  ConsumerState<ApplicationsScreen> createState() => _ApplicationsScreenState();
}

class _ApplicationsScreenState extends ConsumerState<ApplicationsScreen> {
  _Group _group = _Group.all;

  Future<void> _refresh() async {
    ref.invalidate(creatorApplicationsProvider);
    try {
      await ref.read(creatorApplicationsProvider.future);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final apps = ref.watch(creatorApplicationsProvider);
    final all = apps.value ?? const <Application>[];
    final counts = {for (final g in _Group.values) g: all.where((a) => _inGroup(a, g)).length};
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: VelvetAppBar(title: context.l10n.applicationsTitle, showBack: false),
      body: Column(
        children: [
          _StatusTabs(value: _group, counts: counts, onChanged: (g) => setState(() => _group = g)),
          const SizedBox(height: 12),
          Expanded(
            child: AsyncView<List<Application>>(
              value: apps,
              onRetry: () => ref.invalidate(creatorApplicationsProvider),
              builder: (list) {
                final shown = list.where((a) => _inGroup(a, _group)).toList();
                return GlassRefresh(
                  onRefresh: _refresh,
                  child: shown.isEmpty
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.only(bottom: FloatingPillNav.reservedHeight),
                          children: const [
                            EmptyState(
                              icon: LucideIcons.inbox,
                              image: AppImages.emptyApplications,
                              title: 'Nothing here yet',
                              subtitle: 'Apply to campaigns from Discover.',
                            ),
                          ],
                        )
                      : ListView.builder(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.fromLTRB(20, 0, 20, FloatingPillNav.reservedHeight + 8),
                          itemCount: shown.length,
                          itemBuilder: (_, i) => _ApplicationTile(app: shown[i]),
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

class _ApplicationTile extends StatelessWidget {
  final Application app;
  const _ApplicationTile({required this.app});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final a = app;
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 12),
      padding: EdgeInsets.zero,
      child: AvatarListTile(
        leading: PageAvatar(
          url: a.campaign.page?.logoUrl ?? a.campaign.brand.logoUrl,
          name: a.campaign.page?.name ?? a.campaign.brand.name,
          seed: a.campaign.page?.id ?? a.campaign.brand.id,
          fallback: a.campaign.page?.avatarFallback,
          category: a.campaign.page?.categoryKey ?? a.campaign.category,
          verified: a.campaign.page?.verified ?? a.campaign.brand.verified,
        ),
        title: a.campaign.title,
        subtitle: a.campaign.brand.name,
        trailing: Column(
          crossAxisAlignment: CrossAxisAlignment.end,
          mainAxisSize: MainAxisSize.min,
          children: [
            StatusChip(status: a.status),
            const SizedBox(height: 6),
            Text(fmtAgo(a.appliedAt), maxLines: 1, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
          ],
        ),
        onTap: () => context.push(Routes.creatorApplication(a.id)),
      ),
    );
  }
}

class _StatusTabs extends StatelessWidget {
  final _Group value;
  final Map<_Group, int> counts;
  final ValueChanged<_Group> onChanged;
  const _StatusTabs({required this.value, required this.counts, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 48,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 4),
        clipBehavior: Clip.none,
        itemCount: _Group.values.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (_, i) {
          final g = _Group.values[i];
          return _StatusTab(label: _groupLabels[g]!, count: counts[g] ?? 0, selected: g == value, onTap: () => onChanged(g));
        },
      ),
    );
  }
}

class _StatusTab extends StatelessWidget {
  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;
  const _StatusTab({required this.label, required this.count, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    final fg = selected ? g.onRose : g.ink;
    final reduce = VelvetMotion.reduce(context);
    final duration = reduce ? Duration.zero : VelvetMotion.enterSmall;
    final style = Theme.of(context).textTheme.labelLarge?.copyWith(color: fg, fontWeight: selected ? FontWeight.w700 : FontWeight.w500, height: 1);
    return Pressable(
      onTap: onTap,
      selected: selected,
      semanticLabel: count > 0 ? '$label, $count' : label,
      excludeSemantics: true,
      glint: false,
      pressScale: 0.95,
      child: AnimatedSwitcher(
        duration: duration,
        child: GlassSurface(
          key: ValueKey(selected),
          tint: selected ? GlassTint.rose : GlassTint.frost,
          blur: false,
          child: SizedBox(
            height: 40,
            child: Padding(
              padding: EdgeInsets.only(left: 16, right: count > 0 ? 6 : 16),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Text(label, maxLines: 1, softWrap: false, style: style),
                  if (count > 0) ...[
                    const SizedBox(width: 8),
                    AnimatedContainer(
                      duration: duration,
                      constraints: const BoxConstraints(minWidth: 26, minHeight: 26),
                      padding: const EdgeInsets.symmetric(horizontal: 7),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: selected ? g.onRose.withValues(alpha: 0.22) : g.ink.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(13),
                      ),
                      child: Text(
                        count > 99 ? '99+' : '$count',
                        style: style?.copyWith(fontSize: 12, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
