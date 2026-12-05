import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_exception.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/bio_links.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/velvet/velvet.dart';

class LinkInBioScreen extends ConsumerStatefulWidget {
  const LinkInBioScreen({super.key});
  @override
  ConsumerState<LinkInBioScreen> createState() => _LinkInBioScreenState();
}

class _LinkInBioScreenState extends ConsumerState<LinkInBioScreen> {
  List<BioLink>? _links;
  String? _theme;

  CreatorToolsRepository get _repo => ref.read(creatorToolsRepositoryProvider);

  void _refresh() {
    setState(() {
      _links = null;
      _theme = null;
    });
    ref.invalidate(bioSettingsProvider);
    ref.invalidate(bioAnalyticsProvider);
  }

  Future<void> _reorder(int oldIndex, int newIndex) async {
    final list = List.of(_links!);
    if (newIndex > oldIndex) newIndex--;
    final moved = list.removeAt(oldIndex);
    list.insert(newIndex, moved);
    final prev = _links;
    setState(() => _links = list);
    try {
      final saved = await _repo.reorderBioLinks([for (final l in list) l.id]);
      if (mounted && saved.isNotEmpty) setState(() => _links = saved);
    } catch (e) {
      if (!mounted) return;
      setState(() => _links = prev);
      showError(context, e);
    }
  }

  Future<void> _toggle(BioLink l) async {
    try {
      final n = await _repo.updateBioLink(l.id, active: !l.active);
      if (mounted) setState(() => _links = [for (final x in _links!) x.id == l.id ? n : x]);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _delete(BioLink l) async {
    try {
      await _repo.deleteBioLink(l.id);
      if (mounted) setState(() => _links = _links!.where((x) => x.id != l.id).toList());
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _edit([BioLink? l]) async {
    final res = await showGlassSheet<BioLink>(context, builder: (_) => _LinkSheet(link: l));
    if (res == null || !mounted) return;
    setState(() {
      final list = _links ?? [];
      _links = l == null ? [...list, res] : [for (final x in list) x.id == res.id ? res : x];
    });
  }

  Future<void> _setTheme(BioSettings s, String theme) async {
    if (theme == (_theme ?? s.theme)) return;
    if (!s.themesAllowed && theme != 'velvet') {
      _upgrade();
      return;
    }
    final prev = _theme;
    setState(() => _theme = theme);
    try {
      final t = await _repo.setBioTheme(theme);
      if (mounted) setState(() => _theme = t);
    } catch (e) {
      if (!mounted) return;
      setState(() => _theme = prev);
      final ex = ApiException.from(e);
      if (ex.status == 402 || ex.code == 'ENTITLEMENT_REQUIRED') {
        _upgrade();
      } else {
        showError(context, e);
      }
    }
  }

  void _upgrade() => showGlassSheet<void>(
    context,
    builder: (c) => Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Unlock profile themes', style: Theme.of(c).textTheme.headlineSmall),
          const SizedBox(height: 8),
          Text(
            'Noir, Rose gold, Aurora and Pearl themes are part of Creator Plus and Creator Pro.',
            style: TextStyle(color: c.velvet.onSurfaceVariant),
          ),
          const SizedBox(height: 18),
          GlassButton(
            label: 'See plans',
            trailingIcon: LucideIcons.crown,
            onPressed: () {
              Navigator.pop(c);
              context.push(Routes.plans);
            },
          ),
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(bioSettingsProvider);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Link in bio'),
      floatingActionButton: Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: GlassFab(icon: LucideIcons.plus, tooltip: 'Add link', onPressed: () => _edit()),
      ),
      body: AsyncView<BioSettings>(
        value: value,
        onRetry: () => ref.invalidate(bioSettingsProvider),
        builder: (s) {
          final links = _links ??= s.links;
          return GlassRefresh(
            onRefresh: () async {
              _refresh();
              await ref.read(bioSettingsProvider.future);
            },
            child: _body(s, links),
          );
        },
      ),
    );
  }

  Widget _body(BioSettings s, List<BioLink> links) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final theme = _theme ?? s.theme;
    final themes = s.themes.isEmpty ? const ['velvet', 'noir', 'rose_gold', 'aurora', 'pearl'] : s.themes;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 120),
      children: [
        const SectionHeader(title: 'Theme'),
        SizedBox(
          height: 96,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: themes.length,
            separatorBuilder: (_, _) => const SizedBox(width: 10),
            itemBuilder: (_, i) => _ThemeSwatch(
              theme: themes[i],
              selected: themes[i] == theme,
              locked: !s.themesAllowed && themes[i] != 'velvet',
              onTap: () => _setTheme(s, themes[i]),
            ),
          ),
        ),
        const SectionHeader(title: 'Links'),
        if (links.isEmpty)
          const EmptyState(icon: LucideIcons.link, title: 'No links yet', subtitle: 'Add your shop, latest video or booking link.')
        else
          ReorderableListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            buildDefaultDragHandles: false,
            itemCount: links.length,
            onReorder: _reorder,
            proxyDecorator: (child, _, anim) => AnimatedBuilder(
              animation: anim,
              builder: (_, c) => Transform.scale(scale: 1 + 0.03 * anim.value, child: Material(color: Colors.transparent, child: c)),
              child: child,
            ),
            itemBuilder: (_, i) {
              final l = links[i];
              return Padding(
                key: ValueKey(l.id),
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: GlassCard(
                  blur: false,
                  radius: 20,
                  padding: const EdgeInsets.fromLTRB(4, 6, 4, 6),
                  onTap: () => _edit(l),
                  child: Row(
                    children: [
                      ReorderableDragStartListener(
                        index: i,
                        child: Padding(
                          padding: const EdgeInsets.all(10),
                          child: Icon(LucideIcons.gripVertical, size: 18, color: b.onSurfaceVariant, semanticLabel: 'Drag to reorder'),
                        ),
                      ),
                      Expanded(
                        child: Opacity(
                          opacity: l.active ? 1 : 0.5,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(l.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                              Text(
                                '${l.clicks} clicks · ${l.url}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                              ),
                            ],
                          ),
                        ),
                      ),
                      GlassSwitch(value: l.active, onChanged: (_) => _toggle(l), semanticLabel: 'Show link'),
                      IconButton(
                        icon: const Icon(LucideIcons.trash2, size: 18),
                        tooltip: 'Delete',
                        onPressed: () => showModalBottomSheet<void>(
                          context: context,
                          backgroundColor: Colors.transparent,
                          builder: (_) => ConfirmSheet(title: 'Delete link?', body: l.title, confirmLabel: 'Delete', onConfirm: () => _delete(l)),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        if (links.any((l) => l.active)) ...[
          const SectionHeader(title: 'Preview'),
          BioLinksPanel(theme: theme, links: links.where((l) => l.active).toList()),
        ],
        const SectionHeader(title: 'Clicks · last 30 days'),
        const _Analytics(),
      ],
    );
  }
}

class _ThemeSwatch extends StatelessWidget {
  final String theme;
  final bool selected;
  final bool locked;
  final VoidCallback onTap;
  const _ThemeSwatch({required this.theme, required this.selected, required this.locked, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final s = BioThemeSpec.of(theme);
    final b = context.velvet;
    return Semantics(
      button: true,
      selected: selected,
      label: '${s.label} theme${locked ? ', locked' : ''}',
      child: GestureDetector(
        onTap: onTap,
        child: SizedBox(
          width: 76,
          child: Column(
            children: [
              AnimatedContainer(
                duration: VelvetMotion.enterSmall,
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  gradient: LinearGradient(colors: s.gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: selected ? b.accent : Colors.transparent, width: 2.5),
                ),
                child: locked
                    ? Icon(LucideIcons.lock, size: 18, color: s.ink)
                    : selected
                    ? PopIn(child: Icon(LucideIcons.check, size: 20, color: s.ink))
                    : null,
              ),
              const SizedBox(height: 6),
              Text(s.label, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelSmall),
            ],
          ),
        ),
      ),
    );
  }
}

class _Analytics extends ConsumerWidget {
  const _Analytics();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return AsyncView<BioAnalytics>(
      value: ref.watch(bioAnalyticsProvider),
      onRetry: () => ref.invalidate(bioAnalyticsProvider),
      loading: const SizedBox(height: 120),
      builder: (a) => GlassCard(
        blur: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            CountUp(value: a.total, format: (v) => '${v.round()} clicks', style: tt.headlineSmall),
            const SizedBox(height: 12),
            _ClickBars(values: [for (final d in a.days) d.$2]),
            if (a.links.isNotEmpty) ...[
              const SizedBox(height: 14),
              for (final l in a.links)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 5),
                  child: Row(
                    children: [
                      Expanded(child: Text(l.$2, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodyMedium)),
                      const SizedBox(width: 8),
                      Text('${l.$3}', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
                    ],
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ClickBars extends StatelessWidget {
  final List<int> values;
  const _ClickBars({required this.values});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final max = values.fold(0, (a, v) => v > a ? v : a);
    return SizedBox(
      height: 80,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (var i = 0; i < values.length; i++)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 1),
                child: TweenAnimationBuilder<double>(
                  tween: Tween(begin: 0, end: max == 0 ? 0 : values[i] / max),
                  duration: VelvetMotion.reduce(context) ? Duration.zero : Duration(milliseconds: 400 + i * 12),
                  curve: Curves.easeOutCubic,
                  builder: (_, v, _) => Container(
                    height: 4 + 76 * v,
                    decoration: BoxDecoration(
                      color: b.accent.withValues(alpha: 0.35 + 0.65 * v),
                      borderRadius: BorderRadius.circular(3),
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

class _LinkSheet extends ConsumerStatefulWidget {
  final BioLink? link;
  const _LinkSheet({this.link});
  @override
  ConsumerState<_LinkSheet> createState() => _LinkSheetState();
}

class _LinkSheetState extends ConsumerState<_LinkSheet> {
  late final _title = TextEditingController(text: widget.link?.title ?? '');
  late final _url = TextEditingController(text: widget.link?.url ?? 'https://');
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    _url.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final title = _title.text.trim();
    final url = _url.text.trim();
    final uri = Uri.tryParse(url);
    if (title.isEmpty) {
      showSnack(context, 'Add a title');
      return;
    }
    if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https') || uri.host.isEmpty) {
      showSnack(context, 'Enter a valid http(s) link');
      return;
    }
    setState(() => _busy = true);
    final repo = ref.read(creatorToolsRepositoryProvider);
    try {
      final l = widget.link == null ? await repo.addBioLink(title, url) : await repo.updateBioLink(widget.link!.id, title: title, url: url);
      if (mounted) Navigator.pop(context, l);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.link == null ? 'Add link' : 'Edit link', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 14),
          PillInput(controller: _title, hint: 'Title', leadingIcon: LucideIcons.type, textCapitalization: TextCapitalization.sentences, maxLength: 80),
          const SizedBox(height: 10),
          PillInput(controller: _url, hint: 'https://', leadingIcon: LucideIcons.link, keyboardType: TextInputType.url),
          const SizedBox(height: 18),
          GlassButton(label: 'Save', trailingIcon: LucideIcons.check, loading: _busy, onPressed: _busy ? null : _save),
        ],
      ),
    );
  }
}
