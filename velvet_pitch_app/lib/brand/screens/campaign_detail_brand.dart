import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/creator_card.dart';
import '../../brandtools/brandtools_screens.dart';
import '../../trustsafety/trustsafety_widgets.dart';
import '../sheets/bulk_action_sheet.dart';
import '../sheets/delegate_sheet.dart';
import '../sheets/export_sheet.dart';

class CampaignDetailBrandScreen extends ConsumerStatefulWidget {
  final String campaignId;
  const CampaignDetailBrandScreen({super.key, required this.campaignId});
  @override
  ConsumerState<CampaignDetailBrandScreen> createState() => _CampaignDetailBrandScreenState();
}

class _CampaignDetailBrandScreenState extends ConsumerState<CampaignDetailBrandScreen> {
  static const _postsPageSize = 10;
  int _tab = 0;
  int _postsPage = 1;
  String _filter = 'all';
  Set<String>? _selection;
  String? _busy;

  ApplicantsQuery get _query => (campaignId: widget.campaignId, status: null);

  Future<void> _action(String action) async {
    setState(() => _busy = action);
    try {
      await ref.read(brandCampaignsRepositoryProvider).action(widget.campaignId, action);
      ref.invalidate(brandCampaignProvider(widget.campaignId));
      ref.invalidate(brandCampaignsProvider);
      if (mounted) {
        showSnack(context, switch (action) {
          'publish' => 'Campaign published',
          'pause' => 'Campaign paused',
          'resume' => 'Campaign resumed',
          _ => 'Campaign closed',
        });
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _quick(Application a, String action) async {
    try {
      await ref.read(brandApplicationsRepositoryProvider).decide(a.id, action);
      ref.invalidate(brandApplicationsProvider);
      ref.invalidate(brandApplicationProvider(a.id));
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _bulk() async {
    final ids = _selection?.toList() ?? const <String>[];
    if (ids.isEmpty) return;
    final action = await BulkActionSheet.show(context, count: ids.length);
    if (action == null || !mounted) return;
    try {
      await ref.read(brandApplicationsRepositoryProvider).bulk(ids, action);
      ref.invalidate(brandApplicationsProvider);
      if (mounted) {
        setState(() => _selection = null);
        showSnack(context, '${ids.length} applications updated');
      }
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(brandCampaignProvider(widget.campaignId));
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Campaign',
        actions: [
          CampaignToolsButton(campaignId: widget.campaignId, title: value.value?.title ?? ''),
          VelvetAction(icon: LucideIcons.columns3, label: 'Shortlist board', onPressed: () => context.push(Routes.campaignBoard(widget.campaignId))),
          VelvetAction(
            icon: LucideIcons.rocket,
            label: 'Boost campaign',
            onPressed: () => context.push(Routes.newBoost(kind: 'campaign_boost', targetId: widget.campaignId)),
          ),
          VelvetAction(icon: LucideIcons.sparkles, label: 'Delegate to Velvet Pitch', onPressed: () => DelegateSheet.show(context, campaignId: widget.campaignId)),
          VelvetAction(
            icon: LucideIcons.download,
            label: 'Export applicants',
            onPressed: () => ExportSheet.show(context, scope: 'brand_applicants', campaignId: widget.campaignId),
          ),
        ],
      ),
      body: AsyncView<Campaign>(
        value: value,
        onRetry: () => ref.invalidate(brandCampaignProvider(widget.campaignId)),
        builder: (c) => GlassRefresh(
          onRefresh: () async {
            ref.invalidate(brandCampaignProvider(widget.campaignId));
            ref.invalidate(brandApplicationsProvider(_query));
          },
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 120),
            children: [
              _Hero(campaign: c),
              const SizedBox(height: 12),
              PaymentProtectedBadge(campaignId: widget.campaignId),
              _StatusActions(campaign: c, busy: _busy, onAction: _action),
              const SizedBox(height: 16),
              SegmentedPills<int>(
                segments: const [(0, 'Overview'), (1, 'Applicants'), (2, 'Performance')],
                value: _tab,
                onChanged: (v) => setState(() => _tab = v),
              ),
              const SizedBox(height: 12),
              ...switch (_tab) {
                0 => _overview(c),
                1 => _applicants(),
                _ => _performance(c),
              },
            ],
          ),
        ),
      ),
      bottomNavigationBar: _tab == 1 && (_selection?.isNotEmpty ?? false)
          ? SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                child: PillButton(label: 'Act on ${_selection!.length} selected', trailingIcon: LucideIcons.listChecks, onPressed: _bulk),
              ),
            )
          : null,
    );
  }

  List<Widget> _overview(Campaign c) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    Widget kv(IconData i, String k, String v) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(i, size: 18, color: b.onSurfaceVariant),
          const SizedBox(width: 10),
          SizedBox(
            width: 110,
            child: Text(k, style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
          ),
          Expanded(child: Text(v, style: tt.bodyMedium)),
        ],
      ),
    );
    final cr = c.criteria;
    return <Widget>[
      Row(
        children: [
          Expanded(
            child: StatTile(icon: LucideIcons.indianRupee, label: c.isPaid ? 'Budget' : 'Product value', value: formatPaise(c.valuePaise)),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: StatTile(icon: LucideIcons.users, label: 'Slots', value: '${c.slotsFilled}/${c.slots}'),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: StatTile(icon: LucideIcons.calendarCheck, label: 'Deadline', value: fmtDay(c.deadline)),
          ),
        ],
      ),
      const SectionHeader(title: 'Deliverables'),
      GlassCard(
        blur: false,
        child: Column(
          children: [
            for (final d in c.deliverables)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    Icon(LucideIcons.checkCircle2, size: 18, color: b.success),
                    const SizedBox(width: 10),
                    Expanded(child: Text(d)),
                  ],
                ),
              ),
          ],
        ),
      ),
      const SectionHeader(title: 'Creator criteria'),
      GlassCard(
        blur: false,
        child: Column(
          children: [
            kv(LucideIcons.folderTree, 'Category', cr.category ?? 'Any'),
            kv(LucideIcons.lineChart, 'Tiers', cr.tiers.isEmpty ? 'Any' : cr.tiers.join(', ')),
            kv(LucideIcons.globe, 'Languages', cr.languages.isEmpty ? 'Any' : cr.languages.join(', ')),
            kv(LucideIcons.mapPin, 'Locations', cr.locations.isEmpty ? 'Anywhere' : cr.locations.join(', ')),
            if (cr.minEngagement != null) kv(LucideIcons.heart, 'Min engagement', '${cr.minEngagement}%'),
            if (cr.minFollowers != null) kv(LucideIcons.users, 'Min followers', formatCount(cr.minFollowers!)),
          ],
        ),
      ),
      if (c.guidelines.isNotEmpty) ...[
        const SectionHeader(title: 'Guidelines'),
        GlassCard(blur: false, child: Text(c.guidelines, style: tt.bodyMedium)),
      ],
    ];
  }

  List<Widget> _applicants() {
    final b = context.velvet;
    final apps = ref.watch(brandApplicationsProvider(_query));
    final all = apps.value ?? const <Application>[];
    final list = _filter == 'all' ? all : all.where((a) => a.status == _filter).toList();
    final selecting = _selection != null;
    return <Widget>[
      Row(
        children: [
          Expanded(
            child: FilterPills<String>(
              padding: EdgeInsets.zero,
              options: const [
                ('all', 'All'),
                ('applied', 'Applied'),
                ('shortlisted', 'Shortlisted'),
                ('content_submitted', 'Submitted'),
                ('live', 'Live'),
                ('rejected', 'Rejected'),
              ],
              isSelected: (s) => s == _filter,
              onTap: (s) => setState(() => _filter = s),
            ),
          ),
          const SizedBox(width: 8),
          CircleIconButton(
            icon: selecting ? LucideIcons.x : LucideIcons.listChecks,
            size: 44,
            iconSize: 18,
            tooltip: selecting ? 'Cancel selection' : 'Select',
            onPressed: () => setState(() => _selection = selecting ? null : <String>{}),
          ),
        ],
      ),
      const SizedBox(height: 8),
      if (!apps.hasValue && apps.hasError)
        ErrorView(error: apps.error!, onRetry: () => ref.invalidate(brandApplicationsProvider(_query)))
      else if (!apps.hasValue)
        const LoadingView()
      else if (list.isEmpty)
        const EmptyState(
          icon: LucideIcons.users,
          image: AppImages.emptyApplicants,
          title: 'No applicants yet',
          subtitle: 'Applications will appear here as creators apply.',
        )
      else
        for (final a in list)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 2),
            child: CreatorCard(
              margin: EdgeInsets.zero,
              creator: a.creator ?? const CreatorPublic(id: '', name: 'Creator', handle: ''),
              onTap: selecting
                  ? () => setState(() => _selection!.contains(a.id) ? _selection!.remove(a.id) : _selection!.add(a.id))
                  : () => context.push(Routes.brandApplication(a.id)),
              trailing: selecting
                  ? GlassCheckbox(
                      value: _selection!.contains(a.id),
                      onChanged: (_) => setState(() => _selection!.contains(a.id) ? _selection!.remove(a.id) : _selection!.add(a.id)),
                    )
                  : null,
              footer: Row(
                children: [
                  StatusChip(status: a.status),
                  const SizedBox(width: 8),
                  Text(fmtAgo(a.appliedAt), style: TextStyle(color: b.onSurfaceVariant, fontSize: 12)),
                  const Spacer(),
                  if (!selecting && const {'applied', 'under_review'}.contains(a.status)) ...[
                    CircleIconButton(icon: LucideIcons.x, size: 40, iconSize: 16, tooltip: 'Reject', onPressed: () => _quick(a, 'reject')),
                    const SizedBox(width: 6),
                    CircleIconButton(
                      icon: LucideIcons.star,
                      size: 40,
                      iconSize: 16,
                      ink: true,
                      tooltip: 'Shortlist',
                      onPressed: () => _quick(a, 'shortlist'),
                    ),
                  ],
                ],
              ),
            ),
          ),
    ];
  }

  List<Widget> _performance(Campaign c) {
    final reports = ref.watch(campaignReportsProvider(allCampaignReportsQuery));
    final r = reports.value?.data.where((r) => r.campaignId == c.id).firstOrNull;
    if (reports.isLoading && r == null) return const <Widget>[LoadingView()];
    return <Widget>[
      if (r == null)
        const EmptyState(icon: LucideIcons.barChart2, title: 'No performance yet', subtitle: 'Metrics appear once creators go live.')
      else
        GridView(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            mainAxisExtent: 128,
          ),
          children: [
            StatTile(icon: LucideIcons.users, label: 'Reach', value: formatCount(r.reach)),
            StatTile(icon: LucideIcons.heart, label: 'Engagement', value: formatCount(r.engagement)),
            StatTile(icon: LucideIcons.zap, label: 'CTR', value: '${r.ctr.toStringAsFixed(1)}%'),
            StatTile(icon: LucideIcons.video, label: 'Posts', value: '${r.posts}'),
            StatTile(icon: LucideIcons.indianRupee, label: 'Cost / engagement', value: formatPaise(r.cpePaise)),
          ],
        ),
      ..._posts(c),
    ];
  }

  List<Widget> _posts(Campaign c) {
    final b = context.velvet;
    final posts = ref.watch(campaignPostsProvider((campaignId: c.id, page: _postsPage, pageSize: _postsPageSize)));
    return <Widget>[
      const SectionHeader(title: 'Live posts'),
      AsyncView<Paged<TrackedPost>>(
        value: posts,
        onRetry: () => ref.invalidate(campaignPostsProvider),
        builder: (paged) => paged.data.isEmpty
            ? const EmptyState(icon: LucideIcons.video, title: 'No posts yet', subtitle: 'Posts appear here once creators go live.')
            : Column(
                children: [
                  for (final p in paged.data)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: GlassCard(
                        blur: false,
                        padding: const EdgeInsets.all(4),
                        child: AvatarListTile(
                          leading: VelvetImage(
                            url: p.creatorCoverUrl ?? p.creatorAvatarUrl,
                            fallback: AppImages.coverCategory(p.creatorCategory ?? c.category),
                            width: 56,
                            height: 56,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          title: p.creatorName,
                          subtitle: '${p.creatorHandle.isEmpty ? '' : '@${p.creatorHandle.replaceFirst('@', '')} · '}${p.status}',
                          trailing: Text(
                            '${formatCount(p.metrics?.views ?? 0)} views',
                            style: TextStyle(color: b.onSurfaceVariant, fontSize: 12),
                          ),
                        ),
                      ),
                    ),
                  if (paged.total > paged.pageSize)
                    Row(
                      children: [
                        Expanded(
                          child: PillButton(
                            label: 'Previous',
                            secondary: true,
                            trailingIcon: LucideIcons.arrowLeft,
                            onPressed: _postsPage > 1 ? () => setState(() => _postsPage -= 1) : null,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: PillButton(
                            label: 'Next',
                            secondary: true,
                            trailingIcon: LucideIcons.arrowRight,
                            onPressed: paged.hasMore ? () => setState(() => _postsPage += 1) : null,
                          ),
                        ),
                      ],
                    ),
                ],
              ),
      ),
    ];
  }
}

class _Hero extends StatelessWidget {
  final Campaign campaign;
  const _Hero({required this.campaign});

  @override
  Widget build(BuildContext context) {
    final c = campaign;
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return MediaCard(
      imageUrl: c.coverUrl,
      fallbackAsset: AppImages.coverCategory(c.category),
      topLeft: [TypeBadge(type: c.type)],
      topRight: [if (c.status == 'live') const LivePill() else StatusChip(status: c.status)],
      bottomStats: [
        StatPill(icon: LucideIcons.send, label: '${c.applicantsCount} applied', onMedia: true),
        StatPill(icon: LucideIcons.users, label: '${c.slotsFilled}/${c.slots} slots', onMedia: true),
      ],
      footer: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(c.title, style: tt.headlineSmall),
          const SizedBox(height: 4),
          Text('${c.contentType} · created ${fmtDate(c.createdAt)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
        ],
      ),
    );
  }
}

class _StatusActions extends StatelessWidget {
  final Campaign campaign;
  final String? busy;
  final ValueChanged<String> onAction;
  const _StatusActions({required this.campaign, required this.busy, required this.onAction});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final actions = switch (campaign.status) {
      'draft' => const [('publish', 'Publish', LucideIcons.send)],
      'live' => const [('pause', 'Pause', LucideIcons.timer), ('close', 'Close', LucideIcons.x)],
      'paused' => const [('resume', 'Resume', LucideIcons.refreshCw), ('close', 'Close', LucideIcons.x)],
      _ => const <(String, String, IconData)>[],
    };
    if (actions.isEmpty) return const SizedBox.shrink();
    return Row(
      children: [
        for (final (i, a) in actions.indexed) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(
            child: PillButton(
              label: a.$2,
              trailingIcon: a.$3,
              secondary: i > 0,
              foreground: a.$1 == 'close' ? b.live : null,
              loading: busy == a.$1,
              onPressed: busy == null ? () => onAction(a.$1) : null,
            ),
          ),
        ],
      ],
    );
  }
}
