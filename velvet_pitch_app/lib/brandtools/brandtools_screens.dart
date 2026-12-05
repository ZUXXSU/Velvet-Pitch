import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';

import '../core/network/api_exception.dart';
import '../core/providers/session_controller.dart';
import '../core/router/routes.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/mini_bar_chart.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'brandtools_models.dart';
import 'brandtools_providers.dart';
import 'brandtools_repository.dart';

const _permLabels = {
  'brand.read': 'View brand profile',
  'campaign.read': 'View campaigns',
  'campaign.create': 'Create campaigns',
  'campaign.update': 'Edit campaigns',
  'campaign.publish': 'Publish campaigns',
  'campaign_request.manage': 'Managed campaign requests',
  'application.read': 'View applicants',
  'application.decide': 'Decide on applicants',
  'creator.read': 'View creators',
  'report.read': 'Reports and ROI',
  'billing.read': 'View billing',
  'invoice.read': 'View invoices',
};

String _cap(String s) => s.isEmpty ? s : '${s[0].toUpperCase()}${s.substring(1).replaceAll('_', ' ')}';
String _paiseOrDash(int? p) => p == null ? '—' : formatPaise(p);

class _Fade extends StatelessWidget {
  final int index;
  final Widget child;
  const _Fade({required this.index, required this.child});
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: 1),
    duration: Duration(milliseconds: 260 + (index.clamp(0, 8) * 50)),
    curve: Curves.easeOutCubic,
    builder: (c, v, ch) => Opacity(opacity: v, child: Transform.translate(offset: Offset(0, (1 - v) * 12), child: ch)),
    child: child,
  );
}

class TemplatesScreen extends ConsumerStatefulWidget {
  const TemplatesScreen({super.key});
  @override
  ConsumerState<TemplatesScreen> createState() => _TemplatesScreenState();
}

class _TemplatesScreenState extends ConsumerState<TemplatesScreen> {
  String _scope = 'starter';
  String? _category;
  String? _busy;

  TemplatesQuery get _q => (scope: _scope, category: _scope == 'starter' ? _category : null);

  Future<void> _use(CampaignTemplate t) async {
    setState(() => _busy = t.id);
    try {
      final id = await ref.read(brandToolsRepositoryProvider).useTemplate(t.id);
      ref.invalidate(templatesProvider(_q));
      if (!mounted) return;
      showSnack(context, 'Draft created from template');
      context.push(Routes.brandCampaign(id));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _delete(CampaignTemplate t) async {
    try {
      await ref.read(brandToolsRepositoryProvider).deleteTemplate(t.id);
      ref.invalidate(templatesProvider(_q));
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(templatesProvider(_q));
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Campaign templates'),
      body: Column(
        children: [
          SizedBox(
            height: 52,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              children: [
                GlassChip(label: 'Starter gallery', icon: LucideIcons.sparkles, selected: _scope == 'starter', onTap: () => setState(() => _scope = 'starter')),
                const SizedBox(width: 8),
                GlassChip(label: 'Saved by you', selected: _scope == 'mine', onTap: () => setState(() => _scope = 'mine')),
                if (_scope == 'starter')
                  for (final c in [null, ...?value.value?.categories]) ...[
                    const SizedBox(width: 8),
                    GlassChip(label: c == null ? 'All' : _cap(c), selected: _category == c, onTap: () => setState(() => _category = c)),
                  ],
              ],
            ),
          ),
          Expanded(
            child: AsyncView<TemplatesPage>(
              value: value,
              onRetry: () => ref.invalidate(templatesProvider(_q)),
              builder: (page) => page.items.isEmpty
                  ? EmptyState(icon: LucideIcons.layoutTemplate, title: _scope == 'mine' ? 'No saved templates yet' : 'No starters here', subtitle: _scope == 'mine' ? 'Open a campaign and tap “Save as template”.' : 'Try another category.')
                  : RefreshIndicator(
                      onRefresh: () async => ref.invalidate(templatesProvider(_q)),
                      child: ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                        itemCount: page.items.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 12),
                        itemBuilder: (c, i) {
                          final t = page.items[i];
                          return _Fade(
                            index: i,
                            child: GlassCard(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(t.name, style: tt.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                                  const SizedBox(height: 4),
                                  Text(t.description.isEmpty ? t.brief.title : t.description, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant), maxLines: 2, overflow: TextOverflow.ellipsis),
                                  const SizedBox(height: 10),
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      for (final s in [t.brief.type == 'paid' ? _paiseOrDash(t.brief.budgetPaise) : 'Barter', _cap(t.brief.contentType), '${t.brief.slots} slots', '${t.brief.deliverables.length} deliverables', if (t.categoryKey != null) _cap(t.categoryKey!)])
                                        Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                          decoration: BoxDecoration(color: b.surfaceMuted, borderRadius: BorderRadius.circular(99)),
                                          child: Text(s, style: tt.labelSmall),
                                        ),
                                    ],
                                  ),
                                  const SizedBox(height: 12),
                                  Row(
                                    children: [
                                      Expanded(child: Text('Used ${t.usageCount}×', style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant), overflow: TextOverflow.ellipsis)),
                                      if (!t.starter) CircleIconButton(icon: LucideIcons.trash2, tooltip: 'Delete template', onPressed: () => _delete(t)),
                                      const SizedBox(width: 8),
                                      Flexible(child: PrimaryButton(label: 'Use', expand: false, loading: _busy == t.id, onPressed: _busy == null ? () => _use(t) : null)),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

class CampaignToolsButton extends ConsumerWidget {
  final String campaignId;
  final String title;
  const CampaignToolsButton({super.key, required this.campaignId, this.title = ''});

  Future<void> _duplicate(BuildContext context, WidgetRef ref) async {
    try {
      final id = await ref.read(brandToolsRepositoryProvider).duplicate(campaignId);
      if (!context.mounted) return;
      showSnack(context, 'Draft copy created');
      context.push(Routes.brandCampaign(id));
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  Future<void> _save(BuildContext context, WidgetRef ref) async {
    final name = TextEditingController(text: title.isEmpty ? 'My template' : '$title template');
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
        child: VelvetSheet(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Save as template', style: Theme.of(ctx).textTheme.titleLarge),
              const SizedBox(height: 6),
              Text('Copies the brief, deliverables, budget and criteria. Applicants are never copied.', style: Theme.of(ctx).textTheme.bodySmall),
              const SizedBox(height: 14),
              PillInput(controller: name, label: 'Template name', maxLength: 80),
              const SizedBox(height: 14),
              PrimaryButton(label: 'Save template', onPressed: () => Navigator.pop(ctx, true)),
            ],
          ),
        ),
      ),
    );
    if (ok != true || name.text.trim().length < 2) return;
    try {
      await ref.read(brandToolsRepositoryProvider).saveTemplate(campaignId, name.text.trim());
      if (context.mounted) showSnack(context, 'Saved as template');
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => PopupMenuButton<String>(
    tooltip: 'Campaign tools',
    icon: const Icon(LucideIcons.copy),
    onSelected: (v) => switch (v) {
      'dup' => _duplicate(context, ref),
      'tpl' => _save(context, ref),
      _ => context.push(Routes.campaignRoi(campaignId)),
    },
    itemBuilder: (_) => const [
      PopupMenuItem(value: 'dup', child: Text('Duplicate campaign')),
      PopupMenuItem(value: 'tpl', child: Text('Save as template')),
      PopupMenuItem(value: 'roi', child: Text('ROI analytics')),
    ],
  );
}

class RoiScreen extends ConsumerStatefulWidget {
  final String? campaignId;
  const RoiScreen({super.key, this.campaignId});
  @override
  ConsumerState<RoiScreen> createState() => _RoiScreenState();
}

class _RoiScreenState extends ConsumerState<RoiScreen> {
  String _range = '30d';

  Future<void> _export(BuildContext bc, String format) async {
    final box = bc.findRenderObject() as RenderBox?;
    try {
      final f = await ref.read(brandToolsRepositoryProvider).exportRoi(format, campaignId: widget.campaignId, range: _range);
      await SharePlus.instance.share(ShareParams(files: [XFile.fromData(f.bytes, mimeType: f.mime, name: f.name)], fileNameOverrides: [f.name], subject: 'ROI report', sharePositionOrigin: box == null ? null : box.localToGlobal(Offset.zero) & box.size));
    } catch (e) {
      if (!mounted) return;
      if (e is ApiException && e.status == 402) {
        showError(context, e);
        context.push(Routes.plans);
        return;
      }
      showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final id = widget.campaignId;
    final value = id == null ? ref.watch(brandRoiProvider(_range)) : ref.watch(campaignRoiProvider(id));
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: id == null ? 'ROI analytics' : 'Campaign ROI',
        actions: [
          Builder(
            builder: (bc) => PopupMenuButton<String>(
              tooltip: 'Export',
              icon: const Icon(LucideIcons.download),
              onSelected: (f) => _export(bc, f),
              itemBuilder: (_) => const [PopupMenuItem(value: 'csv', child: Text('Export CSV')), PopupMenuItem(value: 'pdf', child: Text('Export PDF'))],
            ),
          ),
        ],
      ),
      body: AsyncView<RoiReport>(
        value: value,
        onRetry: () => id == null ? ref.invalidate(brandRoiProvider(_range)) : ref.invalidate(campaignRoiProvider(id)),
        builder: (r) => RefreshIndicator(
          onRefresh: () async => id == null ? ref.invalidate(brandRoiProvider(_range)) : ref.invalidate(campaignRoiProvider(id)),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 40),
            children: [
              if (id == null)
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final (k, l) in const [('30d', '30 days'), ('90d', '90 days'), ('12m', '12 months')]) GlassChip(label: l, selected: _range == k, onTap: () => setState(() => _range = k)),
                  ],
                )
              else
                Text(r.title, style: Theme.of(context).textTheme.titleLarge, maxLines: 2, overflow: TextOverflow.ellipsis),
              const SizedBox(height: 12),
              _Tiles(t: r.totals),
              const SizedBox(height: 16),
              _Fade(
                index: 2,
                child: GlassCard(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Reach timeline', style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: 12),
                      r.timeline.isEmpty ? const Text('Metrics appear once creators go live.') : MiniBarChart(data: [for (final p in r.timeline.length > 14 ? r.timeline.sublist(r.timeline.length - 14) : r.timeline) (p.date.length >= 10 ? p.date.substring(8) : p.date, p.reach)]),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              _Fade(index: 3, child: _BenchmarkCard(b: r.benchmark, t: r.totals)),
              if (r.campaigns.isNotEmpty) ...[
                const SizedBox(height: 16),
                const SectionHeader(title: 'By campaign'),
                for (final c in r.campaigns)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(c.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text('${formatPaise(c.totals.spendPaise)} · ${formatCount(c.totals.reach)} reach', maxLines: 1, overflow: TextOverflow.ellipsis),
                    trailing: StatusChip(status: c.status),
                    onTap: () => context.push(Routes.campaignRoi(c.id)),
                  ),
              ],
              const SizedBox(height: 16),
              const SectionHeader(title: 'Best-performing creators'),
              if (r.topCreators.isEmpty) const Text('No tracked posts yet.'),
              for (final c in r.topCreators)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Avatar(url: c.avatarUrl, fallback: c.name, radius: 18),
                  title: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('${c.posts} posts · ${formatCount(c.engagement)} engagement', maxLines: 1, overflow: TextOverflow.ellipsis),
                  trailing: Text(_paiseOrDash(c.cpePaise)),
                ),
              const SizedBox(height: 16),
              const SectionHeader(title: 'Best-performing content'),
              if (r.topContent.isEmpty) const Text('No tracked posts yet.'),
              for (final p in r.topContent)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(LucideIcons.playCircle),
                  title: Text('${p.creatorName} · ${_cap(p.platform)}', maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('${formatCount(p.reach)} reach · ${p.engagementRate.toStringAsFixed(2)}% ER', maxLines: 1, overflow: TextOverflow.ellipsis),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Tiles extends StatelessWidget {
  final RoiTotals t;
  const _Tiles({required this.t});
  @override
  Widget build(BuildContext context) {
    final tiles = [
      StatTile(icon: LucideIcons.indianRupee, label: 'Spend', value: formatPaise(t.spendPaise)),
      StatTile(icon: LucideIcons.trendingUp, label: 'Reach', value: formatCount(t.reach)),
      StatTile(icon: LucideIcons.eye, label: 'Impressions', value: formatCount(t.impressions)),
      StatTile(icon: LucideIcons.activity, label: 'Engagement', value: formatCount(t.engagement)),
      StatTile(icon: LucideIcons.target, label: 'Cost / eng.', value: _paiseOrDash(t.cpePaise)),
      StatTile(icon: LucideIcons.users, label: 'Cost / 1k reach', value: _paiseOrDash(t.cpmReachPaise)),
    ];
    return LayoutBuilder(
      builder: (c, box) {
        final cols = box.maxWidth > 720 ? 3 : 2;
        final w = (box.maxWidth - (cols - 1) * 10) / cols;
        return Wrap(spacing: 10, runSpacing: 10, children: [for (final (i, tile) in tiles.indexed) _Fade(index: i, child: SizedBox(width: w, child: tile))]);
      },
    );
  }
}

class _BenchmarkCard extends StatelessWidget {
  final RoiBenchmark b;
  final RoiTotals t;
  const _BenchmarkCard({required this.b, required this.t});
  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final v = context.velvet;
    Widget row(String k, String you, String cat, String? delta, bool? good) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Expanded(child: Text(k, style: tt.bodyMedium, overflow: TextOverflow.ellipsis)),
          Flexible(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(you, style: tt.titleSmall),
                Text('Category $cat', style: tt.labelSmall?.copyWith(color: v.onSurfaceVariant), overflow: TextOverflow.ellipsis),
                if (delta != null) Text(delta, style: tt.labelSmall?.copyWith(color: good == true ? v.success : v.live)),
              ],
            ),
          ),
        ],
      ),
    );
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Category benchmark', style: tt.titleMedium),
          const SizedBox(height: 4),
          Text(b.available ? 'Anonymized medians across ${b.sampleBrands} brands in ${_cap(b.categoryKey)}. No brand is identified.' : 'Not enough brands in this category yet for a private benchmark.', style: tt.bodySmall?.copyWith(color: v.onSurfaceVariant)),
          if (b.available) ...[
            const SizedBox(height: 8),
            row('Engagement rate', '${t.engagementRate.toStringAsFixed(2)}%', '${b.engagementRate?.toStringAsFixed(2) ?? '—'}%', b.deltaEngagementRate == null ? null : '${b.deltaEngagementRate! > 0 ? '+' : ''}${b.deltaEngagementRate!.toStringAsFixed(2)} pts', (b.deltaEngagementRate ?? 0) > 0),
            row('Cost / engagement', _paiseOrDash(t.cpePaise), _paiseOrDash(b.cpePaise), b.deltaCpePaise == null ? null : '${b.deltaCpePaise! > 0 ? '+' : '−'}${formatPaise(b.deltaCpePaise!.abs())}', (b.deltaCpePaise ?? 0) < 0),
            row('Cost / 1k reach', _paiseOrDash(t.cpmReachPaise), _paiseOrDash(b.cpmReachPaise), null, null),
          ],
        ],
      ),
    );
  }
}

Future<void> switchToBrand(BuildContext context, WidgetRef ref, AgencyBrand brand) async {
  if (brand.active) return;
  try {
    await ref.read(sessionProvider.notifier).chooseRole('brand', brandId: brand.brandId);
    ref.invalidate(myBrandsProvider);
    if (context.mounted) {
      showSnack(context, 'Switched to ${brand.name}');
      context.go(Routes.brand);
    }
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}

class BrandSwitcherAction extends ConsumerWidget {
  const BrandSwitcherAction({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final brands = ref.watch(myBrandsProvider).value ?? const <AgencyBrand>[];
    if (brands.length < 2) return const SizedBox.shrink();
    return CircleIconButton(icon: LucideIcons.repeat, tooltip: 'Switch brand', onPressed: () => showBrandSwitcher(context, ref));
  }
}

Future<void> showBrandSwitcher(BuildContext context, WidgetRef ref) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  builder: (ctx) => Consumer(
    builder: (ctx, ref, _) {
      final brands = ref.watch(myBrandsProvider).value ?? const <AgencyBrand>[];
      return VelvetSheet(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Switch brand', style: Theme.of(ctx).textTheme.titleLarge),
            const SizedBox(height: 8),
            Flexible(
              child: ListView(
                shrinkWrap: true,
                children: [
                  for (final b in brands)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Avatar(url: b.logoUrl, fallback: b.name, radius: 20),
                      title: Text(b.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                      subtitle: Text([_cap(b.role), ?b.agencyName].join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis),
                      trailing: b.active ? const Icon(LucideIcons.check) : null,
                      onTap: () {
                        Navigator.pop(ctx);
                        switchToBrand(context, ref, b);
                      },
                    ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            PillButton(
              label: 'All brands',
              secondary: true,
              onPressed: () {
                Navigator.pop(ctx);
                context.push(Routes.agencyBrands);
              },
            ),
          ],
        ),
      );
    },
  ),
);

class AgencyBrandsScreen extends ConsumerWidget {
  const AgencyBrandsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tt = Theme.of(context).textTheme;
    final v = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Your brands'),
      body: AsyncView<List<AgencyBrand>>(
        value: ref.watch(myBrandsProvider),
        onRetry: () => ref.invalidate(myBrandsProvider),
        builder: (list) => ListView.separated(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 40),
          itemCount: list.length,
          separatorBuilder: (_, _) => const SizedBox(height: 12),
          itemBuilder: (c, i) {
            final b = list[i];
            return _Fade(
              index: i,
              child: GlassCard(
                padding: const EdgeInsets.all(16),
                onTap: () => b.active ? context.go(Routes.brand) : switchToBrand(context, ref, b),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Avatar(url: b.logoUrl, fallback: b.name, radius: 22),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(b.name, style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis),
                              Text([_cap(b.categoryKey), _cap(b.role), ?b.agencyName].join(' · '), style: tt.labelSmall?.copyWith(color: v.onSurfaceVariant), maxLines: 1, overflow: TextOverflow.ellipsis),
                            ],
                          ),
                        ),
                        if (b.active) Icon(LucideIcons.checkCircle2, color: v.success),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 16,
                      runSpacing: 6,
                      children: [
                        Text('${b.activeCampaigns} live', style: tt.labelMedium),
                        Text('${formatPaise(b.spend30dPaise)} spend 30d', style: tt.labelMedium),
                        Text('${formatCount(b.reach30d)} reach 30d', style: tt.labelMedium),
                      ],
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class AgencyAccessScreen extends ConsumerStatefulWidget {
  const AgencyAccessScreen({super.key});
  @override
  ConsumerState<AgencyAccessScreen> createState() => _AgencyAccessScreenState();
}

class _AgencyAccessScreenState extends ConsumerState<AgencyAccessScreen> {
  Future<List<String>?> _pickPermissions(List<String> options, List<String> initial, {bool invite = false}) async {
    final email = TextEditingController();
    final agency = TextEditingController();
    var role = 'campaign_manager';
    final selected = {...initial};
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
          child: VelvetSheet(
            child: ConstrainedBox(
              constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(ctx).height * 0.8),
              child: ListView(
                shrinkWrap: true,
                children: [
                  Text(invite ? 'Invite an agency' : 'Permissions', style: Theme.of(ctx).textTheme.titleLarge),
                  const SizedBox(height: 10),
                  if (invite) ...[
                    PillInput(controller: email, label: 'Work email', keyboardType: TextInputType.emailAddress),
                    const SizedBox(height: 10),
                    PillInput(controller: agency, label: 'Agency name', maxLength: 80),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        GlassChip(label: 'Campaign manager', selected: role == 'campaign_manager', onTap: () => set(() => role = 'campaign_manager')),
                        GlassChip(label: 'Analyst', selected: role == 'analyst', onTap: () => set(() => role = 'analyst')),
                      ],
                    ),
                  ],
                  for (final p in options)
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      value: selected.contains(p),
                      title: Text(_permLabels[p] ?? p),
                      onChanged: (v) => set(() => v == true ? selected.add(p) : selected.remove(p)),
                    ),
                  const SizedBox(height: 10),
                  PrimaryButton(label: invite ? 'Send invite' : 'Save', onPressed: () => Navigator.pop(ctx, true)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    if (ok != true || selected.isEmpty) return null;
    if (invite) {
      if (!email.text.contains('@') || agency.text.trim().length < 2) {
        if (mounted) showSnack(context, 'Enter an email and agency name');
        return null;
      }
      try {
        await ref.read(brandToolsRepositoryProvider).inviteAgency(email: email.text.trim(), agencyName: agency.text.trim(), role: role, permissions: selected.toList());
        ref.invalidate(agencyGrantsProvider);
        if (mounted) showSnack(context, 'Agency invited');
      } catch (e) {
        if (mounted) showError(context, e);
      }
      return null;
    }
    return selected.toList();
  }

  Future<void> _edit(AgencyGrant g, List<String> options) async {
    final p = await _pickPermissions(options, g.permissions);
    if (p == null) return;
    try {
      await ref.read(brandToolsRepositoryProvider).patchGrant(g.id, p);
      ref.invalidate(agencyGrantsProvider);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _revoke(AgencyGrant g) async {
    await showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => ConfirmSheet(
        title: 'Revoke ${g.agencyName}?',
        body: 'They are removed from your team and lose access immediately.',
        confirmLabel: 'Revoke',
        onConfirm: () async {
          Navigator.pop(ctx);
          try {
            await ref.read(brandToolsRepositoryProvider).revokeGrant(g.id);
            ref.invalidate(agencyGrantsProvider);
          } catch (e) {
            if (mounted) showError(context, e);
          }
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(agencyGrantsProvider);
    final options = value.value?.permissionOptions ?? const <String>[];
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Agency access',
        actions: [VelvetAction(primary: true, icon: LucideIcons.plus, label: 'Invite agency', onPressed: () => _pickPermissions(options, const ['brand.read', 'campaign.read', 'report.read'], invite: true))],
      ),
      body: AsyncView<AgencyGrants>(
        value: value,
        onRetry: () => ref.invalidate(agencyGrantsProvider),
        builder: (g) => g.items.isEmpty
            ? const EmptyState(icon: LucideIcons.briefcase, title: 'No agencies yet', subtitle: 'Invite an agency partner to manage campaigns for you.')
            : ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 40),
                itemCount: g.items.length,
                separatorBuilder: (_, _) => const SizedBox(height: 12),
                itemBuilder: (c, i) {
                  final a = g.items[i];
                  return _Fade(
                    index: i,
                    child: GlassCard(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(child: Text(a.agencyName, style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis)),
                              StatusChip(status: a.joined ? 'active' : 'pending'),
                            ],
                          ),
                          Text('${a.name ?? a.email} · ${a.permissions.length} permissions', style: tt.bodySmall, maxLines: 2, overflow: TextOverflow.ellipsis),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              GlassChip(label: 'Permissions', icon: LucideIcons.shieldCheck, onTap: () => _edit(a, options)),
                              GlassChip(label: 'Revoke', icon: LucideIcons.trash2, onTap: () => _revoke(a)),
                            ],
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
      ),
    );
  }
}
