import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../shared/growth/growth_push_screens.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/creator_card.dart';
import '../../shared/widgets/feed_card.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../network/network_widgets.dart';

enum SearchTab { all, pages, campaigns }

class SearchScreen extends ConsumerStatefulWidget {
  final String? initialQuery;
  const SearchScreen({super.key, this.initialQuery});
  @override
  ConsumerState<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends ConsumerState<SearchScreen> {
  late final _ctrl = TextEditingController(text: widget.initialQuery ?? '');
  late String _q = widget.initialQuery?.trim() ?? '';
  SearchTab _tab = SearchTab.all;
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    _ctrl.dispose();
    super.dispose();
  }

  void _onChanged(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), () {
      if (mounted) setState(() => _q = v.trim());
    });
  }

  @override
  Widget build(BuildContext context) {
    final res = _q.isEmpty ? null : ref.watch(searchProvider(_q));
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Search'),
      body: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
              child: PillInput(
                key: const ValueKey('search-input'),
                controller: _ctrl,
                hint: 'Brands, pages, opportunities',
                leadingIcon: LucideIcons.search,
                autofocus: widget.initialQuery == null,
                textInputAction: TextInputAction.search,
                onChanged: _onChanged,
                onSubmitted: (v) {
                  _debounce?.cancel();
                  setState(() => _q = v.trim());
                },
                trailingIcon: _ctrl.text.isEmpty ? null : LucideIcons.x,
                onTrailing: () {
                  _ctrl.clear();
                  setState(() => _q = '');
                },
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: SegmentedPills<SearchTab>(
                segments: const [(SearchTab.all, 'All'), (SearchTab.pages, 'Pages'), (SearchTab.campaigns, 'Opportunities')],
                value: _tab,
                onChanged: (t) => setState(() => _tab = t),
              ),
            ),
          ),
          if (_q.isNotEmpty) SliverToBoxAdapter(child: SponsoredSearchStrip(query: _q)),
          if (res == null) ...[
            const SliverToBoxAdapter(
              child: EmptyState(
                icon: LucideIcons.search,
                title: 'Find your next collab',
                subtitle: 'Search brand pages and live opportunities.',
              ),
            ),
            const SliverToBoxAdapter(child: TrendingSection()),
          ]
          else if (res.hasError)
            SliverFillRemaining(
              hasScrollBody: false,
              child: ErrorView(error: res.error!, onRetry: () => ref.invalidate(searchProvider(_q))),
            )
          else if (!res.hasValue)
            SliverList.list(
              children: [
                for (var i = 0; i < 4; i++) const Padding(padding: EdgeInsets.fromLTRB(16, 6, 16, 6), child: ShimmerSkeleton(height: 72)),
              ],
            )
          else
            ..._results(res.requireValue),
          const SliverToBoxAdapter(child: SizedBox(height: 32)),
        ],
      ),
    );
  }

  List<Widget> _results(SearchResults r) {
    final pages = _tab == SearchTab.campaigns ? const <PageSummary>[] : r.pages;
    final campaigns = _tab == SearchTab.pages ? const <FeedItem>[] : r.campaigns;
    final creators = _tab == SearchTab.all ? r.creators : const <CreatorPublic>[];
    if (pages.isEmpty && campaigns.isEmpty && creators.isEmpty) {
      return [
        SliverFillRemaining(
          hasScrollBody: false,
          child: EmptyState(
            icon: LucideIcons.searchX,
            image: AppImages.emptySearch,
            title: 'Nothing for "$_q"',
            subtitle: 'Try a brand name or a different word.',
          ),
        ),
      ];
    }
    var i = 0;
    return [
      if (pages.isNotEmpty) ...[
        const SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(4, 4, 4, 0),
            child: SectionHeader(title: 'Pages'),
          ),
        ),
        SliverList.list(
          children: [
            for (final p in pages)
              StaggerIn(
                index: i++,
                child: PageAvatarTile(page: p, onTap: () => context.push(Routes.page(p.slug))),
              ),
          ],
        ),
      ],
      if (creators.isNotEmpty) ...[
        const SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(4, 8, 4, 0),
            child: SectionHeader(title: 'Creators'),
          ),
        ),
        SliverList.list(
          children: [
            for (final c in creators)
              StaggerIn(
                index: i++,
                child: CreatorCard(
                  key: ValueKey('search-creator-${c.id}'),
                  margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
                  creator: c,
                  onTap: c.handle.isEmpty ? null : () => context.push(Routes.creatorPublic(c.handle)),
                ),
              ),
          ],
        ),
      ],
      if (campaigns.isNotEmpty) ...[
        const SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(4, 8, 4, 0),
            child: SectionHeader(title: 'Opportunities'),
          ),
        ),
        SliverList.list(
          children: [
            for (final c in campaigns)
              StaggerIn(
                index: i++,
                child: FeedPostCard(
                  item: c,
                  onTap: () => context.push(Routes.creatorCampaign(c.id)),
                  onAuthorTap: c.page == null ? null : () => context.push(Routes.page(c.page!.slug)),
                ),
              ),
          ],
        ),
      ],
    ];
  }
}
