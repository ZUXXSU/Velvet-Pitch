import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/providers/providers.dart';
import '../core/router/routes.dart';
import '../shared/assets/app_images.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/feed_card.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'discovery_models.dart';
import 'discovery_providers.dart';

class CreatorHitTile extends StatelessWidget {
  final CreatorHit c;
  const CreatorHitTile({super.key, required this.c});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final stats = [
      '${formatCount(c.followers)} followers',
      '${c.engagementRate.toStringAsFixed(1)}% ER',
      if (c.priceFromPaise != null) 'from ${formatPaise(c.priceFromPaise!)}',
      if (c.trustScore != null) 'Trust ${c.trustScore}',
    ].join(' · ');
    return GlassCard(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
      onTap: () => context.push(Routes.creatorPublic(c.handle)),
      child: Row(
        children: [
          Avatar(url: c.avatarUrl, radius: 26),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(child: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium)),
                    if (c.verified) ...[const SizedBox(width: 4), Icon(LucideIcons.badgeCheck, size: 15, color: b.info, semanticLabel: 'Verified')],
                  ],
                ),
                Text('@${c.handle} · ${c.category} · ${c.tier}${c.city == null ? '' : ' · ${c.city}'}', maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                const SizedBox(height: 2),
                Text(stats, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class CreatorSearchScreen extends ConsumerStatefulWidget {
  const CreatorSearchScreen({super.key});
  @override
  ConsumerState<CreatorSearchScreen> createState() => _CreatorSearchScreenState();
}

class _CreatorSearchScreenState extends ConsumerState<CreatorSearchScreen> {
  final _q = TextEditingController();
  final _city = TextEditingController();
  final _minF = TextEditingController();
  final _maxF = TextEditingController();
  final _minEr = TextEditingController();
  final _minPrice = TextEditingController();
  final _maxPrice = TextEditingController();
  String? _category;
  final Set<String> _tiers = {};
  bool _verified = false;
  String? _gender;
  String? _age;
  String _sort = 'relevance';
  bool _showFilters = false;
  Future<List<CreatorHit>>? _future;

  @override
  void initState() {
    super.initState();
    _run();
  }

  @override
  void dispose() {
    for (final c in [_q, _city, _minF, _maxF, _minEr, _minPrice, _maxPrice]) {
      c.dispose();
    }
    super.dispose();
  }

  int? _int(TextEditingController c) => int.tryParse(c.text.trim());

  Map<String, dynamic> get _filters => {
    'q': _q.text.trim(),
    'category': _category,
    'city': _city.text.trim(),
    'minFollowers': _int(_minF),
    'maxFollowers': _int(_maxF),
    'minEngagement': double.tryParse(_minEr.text.trim()),
    'tier': _tiers.isEmpty ? null : _tiers.join(','),
    'verified': _verified ? 'true' : null,
    'minPrice': _int(_minPrice) == null ? null : _int(_minPrice)! * 100,
    'maxPrice': _int(_maxPrice) == null ? null : _int(_maxPrice)! * 100,
    'gender': _gender,
    'age': _age,
    'sort': _sort,
  }..removeWhere((_, v) => v == null || v == '');

  void _run() {
    setState(() {
      _future = ref.read(discoveryRepositoryProvider).searchCreators(_filters);
    });
  }

  Future<void> _save() async {
    try {
      await ref.read(discoveryRepositoryProvider).createSavedSearch('creators', _category == null ? 'My creator search' : '$_category creators', _filters);
      ref.invalidate(savedSearchesProvider);
      if (mounted) showSnack(context, 'Saved — we will alert you about new matches');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final categories = ref.watch(lookupsProvider).value?.categories ?? const [];
    const sorts = [('relevance', 'Top'), ('engagement', 'Engagement'), ('trust', 'Trust'), ('price_low', 'Price ↑'), ('price_high', 'Price ↓')];
    Widget num(TextEditingController c, String label, {bool decimal = false}) => PillInput(
      controller: c,
      label: label,
      keyboardType: decimal ? const TextInputType.numberWithOptions(decimal: true) : TextInputType.number,
      inputFormatters: decimal ? null : [FilteringTextInputFormatter.digitsOnly],
      onSubmitted: (_) => _run(),
    );
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Find creators',
        actions: [
          CircleIconButton(icon: LucideIcons.slidersHorizontal, tooltip: 'Filters', onPressed: () => setState(() => _showFilters = !_showFilters)),
          CircleIconButton(icon: LucideIcons.bellPlus, tooltip: 'Save search', onPressed: _save),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
            child: PillInput(controller: _q, hint: 'Name, handle or bio', leadingIcon: LucideIcons.search, textInputAction: TextInputAction.search, onSubmitted: (_) => _run()),
          ),
          FilterPills<String>(
            options: [for (final c in categories) (c.key, '${c.emoji} ${c.label}'.trim())],
            isSelected: (k) => _category == k,
            onTap: (k) {
              _category = _category == k ? null : k;
              _run();
            },
          ),
          AnimatedSize(
            duration: VelvetMotion.enterLarge,
            child: !_showFilters
                ? const SizedBox(width: double.infinity)
                : GlassCard(
                    margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        PillInput(controller: _city, label: 'City', onSubmitted: (_) => _run()),
                        const SizedBox(height: 8),
                        Row(children: [Expanded(child: num(_minF, 'Min followers')), const SizedBox(width: 8), Expanded(child: num(_maxF, 'Max followers'))]),
                        const SizedBox(height: 8),
                        num(_minEr, 'Min engagement %', decimal: true),
                        const SizedBox(height: 8),
                        Row(children: [Expanded(child: num(_minPrice, 'Price from ₹')), const SizedBox(width: 8), Expanded(child: num(_maxPrice, 'Price to ₹'))]),
                        const SizedBox(height: 8),
                        FilterPills<String>(
                          padding: EdgeInsets.zero,
                          options: const [('nano', 'Nano'), ('micro', 'Micro'), ('macro', 'Macro'), ('mega', 'Mega'), ('celebrity', 'Celebrity')],
                          isSelected: _tiers.contains,
                          onTap: (t) => setState(() => _tiers.contains(t) ? _tiers.remove(t) : _tiers.add(t)),
                        ),
                        FilterPills<String>(
                          padding: EdgeInsets.zero,
                          options: const [('female', 'Mostly women'), ('male', 'Mostly men')],
                          isSelected: (g) => _gender == g,
                          onTap: (g) => setState(() => _gender = _gender == g ? null : g),
                        ),
                        FilterPills<String>(
                          padding: EdgeInsets.zero,
                          options: const [('13-17', '13–17'), ('18-24', '18–24'), ('25-34', '25–34'), ('35-44', '35–44'), ('45+', '45+')],
                          isSelected: (a) => _age == a,
                          onTap: (a) => setState(() => _age = _age == a ? null : a),
                        ),
                        Row(
                          children: [
                            Expanded(child: Text('Verified only', style: Theme.of(context).textTheme.bodyLarge)),
                            GlassSwitch(value: _verified, semanticLabel: 'Verified only', onChanged: (v) => setState(() => _verified = v)),
                          ],
                        ),
                        const SizedBox(height: 8),
                        PillButton(label: 'Apply filters', trailingIcon: LucideIcons.check, onPressed: _run),
                      ],
                    ),
                  ),
          ),
          FilterPills<String>(
            options: sorts,
            isSelected: (s) => _sort == s,
            onTap: (s) {
              _sort = s;
              _run();
            },
          ),
          FutureBuilder<List<CreatorHit>>(
            future: _future,
            builder: (c, snap) {
              if (snap.hasError) return ErrorView(error: snap.error!, onRetry: _run);
              if (!snap.hasData) return const Padding(padding: EdgeInsets.all(32), child: LoadingView());
              final rows = snap.data!;
              if (rows.isEmpty) return const EmptyState(image: AppImages.emptySearch, title: 'No creators match', subtitle: 'Loosen a filter or two.');
              return Column(children: [for (final (i, r) in rows.indexed) StaggerIn(index: i % VelvetMotion.staggerMax, child: CreatorHitTile(c: r))]);
            },
          ),
        ],
      ),
    );
  }
}

class SavedSearchesScreen extends ConsumerWidget {
  const SavedSearchesScreen({super.key});

  String _summary(SavedSearch s) {
    final parts = [for (final e in s.filters.entries) if (e.key != 'sort') '${e.key}: ${e.value}'];
    return parts.isEmpty ? 'All results' : parts.join(' · ');
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.read(discoveryRepositoryProvider);
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Saved searches'),
      body: AsyncView<List<SavedSearch>>(
        value: ref.watch(savedSearchesProvider),
        onRetry: () => ref.invalidate(savedSearchesProvider),
        builder: (rows) => rows.isEmpty
            ? const EmptyState(image: AppImages.emptySearch, title: 'No saved searches yet', subtitle: 'Save any search or filter set to get alerts for new matches.')
            : ListView.builder(
                padding: const EdgeInsets.only(top: 4, bottom: 24),
                itemCount: rows.length,
                itemBuilder: (_, i) {
                  final s = rows[i];
                  return StaggerIn(
                    index: i % VelvetMotion.staggerMax,
                    child: GlassCard(
                      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                      onTap: () => context.push(Routes.savedSearchResults(s.id)),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Flexible(child: Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium)),
                                    if (s.newCount > 0) ...[const SizedBox(width: 6), GlassBadge(label: '${s.newCount} new', rose: true)],
                                  ],
                                ),
                                Text(_summary(s), maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                              ],
                            ),
                          ),
                          GlassSwitch(
                            value: s.alerts,
                            semanticLabel: 'Alerts for ${s.name}',
                            onChanged: (v) async {
                              try {
                                await repo.updateSavedSearch(s.id, alerts: v);
                                ref.invalidate(savedSearchesProvider);
                              } catch (e) {
                                if (context.mounted) showError(context, e);
                              }
                            },
                          ),
                          CircleIconButton(
                            icon: LucideIcons.trash2,
                            size: 40,
                            iconSize: 18,
                            tooltip: 'Delete',
                            onPressed: () async {
                              try {
                                await repo.deleteSavedSearch(s.id);
                                ref.invalidate(savedSearchesProvider);
                              } catch (e) {
                                if (context.mounted) showError(context, e);
                              }
                            },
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

class SavedSearchResultsScreen extends ConsumerWidget {
  final String id;
  const SavedSearchResultsScreen({super.key, required this.id});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Matches'),
      body: FutureBuilder(
        future: ref.read(discoveryRepositoryProvider).savedSearchResults(id).whenComplete(() => ref.invalidate(savedSearchesProvider)),
        builder: (c, snap) {
          if (snap.hasError) return ErrorView(error: snap.error!);
          if (!snap.hasData) return const LoadingView();
          final (kind, campaigns, creators) = snap.data!;
          if (campaigns.isEmpty && creators.isEmpty) {
            return const EmptyState(image: AppImages.emptySearch, title: 'Nothing matches right now', subtitle: 'We will alert you when something new appears.');
          }
          return ListView(
            padding: const EdgeInsets.only(bottom: 24),
            children: kind == 'campaigns'
                ? [for (final it in campaigns) FeedPostCard(item: it, onTap: () => context.push(Routes.creatorCampaign(it.id)))]
                : [for (final h in creators) CreatorHitTile(c: h)],
          );
        },
      ),
    );
  }
}

class ShowcaseManageScreen extends ConsumerWidget {
  final bool creator;
  const ShowcaseManageScreen({super.key, required this.creator});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Collab showcase'),
      body: AsyncView<List<ShowcaseEntry>>(
        value: ref.watch(myShowcaseProvider),
        onRetry: () => ref.invalidate(myShowcaseProvider),
        builder: (rows) => rows.isEmpty
            ? const EmptyState(image: AppImages.emptyCampaigns, title: 'No completed collabs yet', subtitle: 'Finished collabs with their results appear here.')
            : ListView.builder(
                padding: const EdgeInsets.only(top: 4, bottom: 24),
                itemCount: rows.length,
                itemBuilder: (_, i) {
                  final e = rows[i];
                  return GlassCard(
                    margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(e.campaignTitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium),
                              Text(
                                '${creator ? e.brandName : e.creatorName} · ${formatCount(e.reach)} reach · ${formatCount(e.engagement)} eng.',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                              ),
                              if (e.hiddenByOther) Text('Hidden by the other side', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                            ],
                          ),
                        ),
                        GlassSwitch(
                          value: !e.hidden,
                          semanticLabel: 'Show ${e.campaignTitle}',
                          onChanged: (show) async {
                            try {
                              await ref.read(discoveryRepositoryProvider).toggleShowcase(e.applicationId, !show);
                              ref.invalidate(myShowcaseProvider);
                            } catch (err) {
                              if (context.mounted) showError(context, err);
                            }
                          },
                        ),
                      ],
                    ),
                  );
                },
              ),
      ),
    );
  }
}

class RateSuggestionsCard extends ConsumerStatefulWidget {
  const RateSuggestionsCard({super.key});
  @override
  ConsumerState<RateSuggestionsCard> createState() => _RateSuggestionsCardState();
}

class _RateSuggestionsCardState extends ConsumerState<RateSuggestionsCard> {
  final Map<String, TextEditingController> _ctl = {};
  bool _loaded = false;
  bool _busy = false;

  static const _labels = {'reel': 'Reel', 'post': 'Feed post', 'story': 'Story', 'video': 'YouTube video', 'ugc': 'UGC video', 'live': 'Live session'};

  TextEditingController _c(String d) => _ctl.putIfAbsent(d, TextEditingController.new);

  @override
  void dispose() {
    for (final c in _ctl.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final items = [
      for (final e in _ctl.entries)
        if ((int.tryParse(e.value.text.trim()) ?? 0) > 0) CreatorRateItem(deliverable: e.key, minPaise: int.parse(e.value.text.trim()) * 100),
    ];
    setState(() => _busy = true);
    try {
      await ref.read(discoveryRepositoryProvider).saveRates(items);
      if (mounted) showSnack(context, 'Rates saved');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sug = ref.watch(rateSuggestionsProvider).value;
    final rates = ref.watch(creatorRatesProvider).value;
    if (rates != null && !_loaded) {
      _loaded = true;
      for (final r in rates) {
        _c(r.deliverable).text = '${(r.minPaise / 100).round()}';
      }
    }
    if (sug == null || sug.items.isEmpty) return const SizedBox.shrink();
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [Icon(LucideIcons.lightbulb, size: 18, color: b.accent), const SizedBox(width: 8), Expanded(child: Text('Your rates', style: tt.titleLarge))]),
          const SizedBox(height: 4),
          Text(
            'Suggested for ${sug.band} followers · ${sug.engagementRate}% ER · ${sug.category}${sug.sample > 0 ? ' · ${sug.sample} campaign budgets' : ''}',
            style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
          ),
          const SizedBox(height: 12),
          for (final s in sug.items)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_labels[s.deliverable] ?? s.deliverable, style: tt.titleSmall),
                  Wrap(
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 8,
                    children: [
                      Text('${formatPaise(s.lowPaise)} – ${formatPaise(s.highPaise)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                      TextButton(onPressed: () => setState(() => _c(s.deliverable).text = '${(s.midPaise / 100).round()}'), child: Text('Use ${formatPaise(s.midPaise)}')),
                    ],
                  ),
                  PillInput(controller: _c(s.deliverable), hint: 'Your price', prefixText: '₹ ', keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly]),
                ],
              ),
            ),
          PillButton(label: 'Save rates', trailingIcon: LucideIcons.check, loading: _busy, onPressed: _busy ? null : _save),
        ],
      ),
    );
  }
}
