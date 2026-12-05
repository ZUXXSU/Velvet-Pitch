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
import '../../shared/widgets/feed_card.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../social/post_card.dart';
import '../../social/social_models.dart';
import '../../social/social_providers.dart';
import '../../discovery/discovery_providers.dart';
import '../../discovery/discovery_widgets.dart';
import '../../shared/util/feedback.dart';
import '../../network/network_widgets.dart';
import '../../workflow/workflow_providers.dart';

class DiscoverScreen extends ConsumerStatefulWidget {
  const DiscoverScreen({super.key});
  @override
  ConsumerState<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends ConsumerState<DiscoverScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _q = '';
  String? _type;
  String? _category;
  bool _byMatch = false;

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  FeedQuery get _query => (q: _q.isEmpty ? null : _q, category: _category, type: _type);

  bool get _noFilters => _type == null && _category == null;

  void _onSearch(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (mounted) setState(() => _q = v.trim());
    });
  }

  bool _onScroll(ScrollNotification n) {
    if (n.metrics.axis == Axis.vertical && n.metrics.extentAfter < 600) {
      ref.read(feedProvider(_query).notifier).loadMore();
      final posts = ref.read(postsProvider('feed'));
      if (posts.items.length * 3 < ref.read(feedProvider(_query)).items.length + 3) ref.read(postsProvider('feed').notifier).loadMore();
    }
    return false;
  }

  void _clear() {
    _search.clear();
    setState(() {
      _q = '';
      _type = null;
      _category = null;
    });
  }

  Future<void> _saveSearch() async {
    try {
      final filters = <String, dynamic>{'q': _q.isEmpty ? null : _q, 'category': _category, 'type': _type}..removeWhere((_, v) => v == null);
      final name = [_category, _type, if (_q.isNotEmpty) _q].whereType<String>().join(' · ');
      await ref.read(discoveryRepositoryProvider).createSavedSearch('campaigns', name.isEmpty ? 'All opportunities' : name, filters);
      ref.invalidate(savedSearchesProvider);
      if (mounted) showSnack(context, 'Search saved — we will alert you about new campaigns');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  void _openAuthor(FeedItem it) {
    final page = it.page;
    if (page != null) context.push(Routes.page(page.slug));
  }

  @override
  Widget build(BuildContext context) {
    final unread = ref.watch(unreadNotificationsProvider);
    final categories = ref.watch(lookupsProvider).value?.categories.take(8).toList() ?? const <CategoryOption>[];
    final feed = ref.watch(feedProvider(_query));
    final posts = ref.watch(postsProvider('feed')).items;
    final matches = ref.watch(campaignMatchesProvider(feed.items.take(50).map((e) => e.id).join(','))).value ?? const {};
    final ordered = _byMatch ? ([...feed.items]..sort((a, b) => (matches[b.id]?.score ?? -1).compareTo(matches[a.id]?.score ?? -1))) : feed.items;
    final entries = <Object>[];
    for (var i = 0; i < ordered.length; i++) {
      entries.add(ordered[i]);
      if ((i + 1) % 3 == 0 && (i + 1) ~/ 3 <= posts.length) entries.add(posts[(i + 1) ~/ 3 - 1]);
    }

    final options = <(String, String)>[
      ('all', 'For you'),
      ('match', '✨ Best match'),
      ('paid', 'Paid'),
      ('barter', 'Barter'),
      for (final c in categories) ('cat:${c.key}', '${c.emoji} ${c.label}'.trim()),
    ];
    bool selected(String k) => switch (k) {
      'all' => _noFilters,
      'match' => _byMatch,
      'paid' || 'barter' => _type == k,
      _ => _category == k.substring(4),
    };
    void tap(String k) => setState(() {
      switch (k) {
        case 'all':
          _type = null;
          _category = null;
        case 'match':
          _byMatch = !_byMatch;
        case 'paid' || 'barter':
          _type = _type == k ? null : k;
        default:
          final key = k.substring(4);
          _category = _category == key ? null : key;
      }
    });

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: VelvetAppBar(
        showBack: false,
        centerTitle: false,
        titleWidget: const VelvetLogo(size: 32),
        actions: [
          VelvetAction(icon: LucideIcons.messageCircle, label: 'Messages', badgeCount: ref.watch(unreadMessagesProvider).value, onPressed: () => context.push(Routes.messages)),
          VelvetAction(icon: LucideIcons.bell, label: 'Notifications', badgeCount: unread, onPressed: () => context.push(Routes.notifications)),
        ],
        more: [
          VelvetAction(icon: LucideIcons.search, label: 'Search', onPressed: () => context.push(Routes.search)),
          VelvetAction(icon: LucideIcons.bookmark, label: 'Saved', onPressed: () => context.push(Routes.saved)),
          VelvetAction(icon: LucideIcons.bellPlus, label: 'Save this search', onPressed: _saveSearch),
          VelvetAction(icon: LucideIcons.gem, label: 'Gems & store', onPressed: () => context.push(Routes.store)),
        ],
      ),
      body: NotificationListener<ScrollNotification>(
        onNotification: _onScroll,
        child: GlassRefresh(
          onRefresh: () => Future.wait([ref.read(feedProvider(_query).notifier).refresh(), ref.read(postsProvider('feed').notifier).refresh()]),
          child: CustomScrollView(
            key: const PageStorageKey('opportunities-feed'),
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              const SliverToBoxAdapter(child: FestiveBanner()),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
                  child: PillInput(
                    controller: _search,
                    hint: 'Search opportunities',
                    leadingIcon: LucideIcons.search,
                    textInputAction: TextInputAction.search,
                    onChanged: _onSearch,
                    onSubmitted: (v) {
                      _debounce?.cancel();
                      setState(() => _q = v.trim());
                    },
                    trailingIcon: LucideIcons.store,
                    onTrailing: () => context.push(Routes.search),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: FilterPills<String>(options: options, isSelected: selected, onTap: tap),
              ),
              const SliverToBoxAdapter(child: StoriesStrip()),
              const SliverToBoxAdapter(child: SuggestedForYouRail()),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(4, 8, 4, 0),
                  child: SectionHeader(title: feed.loading ? 'Opportunities' : '${feed.items.length}${feed.done ? '' : '+'} opportunities'),
                ),
              ),
              if (feed.loading && feed.items.isEmpty)
                SliverList.list(children: const [FeedCardSkeleton(), FeedCardSkeleton()])
              else if (feed.error != null && feed.items.isEmpty)
                SliverFillRemaining(
                  hasScrollBody: false,
                  child: ErrorView(error: feed.error!, onRetry: () => ref.read(feedProvider(_query).notifier).refresh()),
                )
              else if (feed.items.isEmpty)
                SliverFillRemaining(
                  hasScrollBody: false,
                  child: EmptyState(
                    icon: LucideIcons.inbox,
                    image: AppImages.emptySearch,
                    title: 'No opportunities match',
                    subtitle: 'Try another category or search term.',
                    action: _noFilters && _q.isEmpty
                        ? null
                        : PrimaryButton(label: 'Clear filters', icon: LucideIcons.x, expand: false, onPressed: _clear),
                  ),
                )
              else
                SliverList.builder(
                  itemCount: entries.length,
                  itemBuilder: (_, i) {
                    final e = entries[i];
                    if (e is Post) return PostCard(key: ValueKey('post-${e.id}'), post: e);
                    final it = e as FeedItem;
                    return StaggerIn(
                      key: ValueKey(it.id),
                      index: i % VelvetMotion.staggerMax,
                      child: FeedPostCard(
                        item: it,
                        onTap: () => context.push(Routes.creatorCampaign(it.id)),
                        onAuthorTap: it.page == null ? null : () => _openAuthor(it),
                        badge: matches[it.id] == null ? null : MatchChip(match: matches[it.id]!, onTap: () => showWhyMatch(context, matches[it.id]!, title: it.title)),
                      ),
                    );
                  },
                ),
              if (feed.loadingMore) const SliverToBoxAdapter(child: FeedCardSkeleton()),
              if (feed.done && feed.items.isNotEmpty)
                const SliverToBoxAdapter(
                  child: Padding(padding: EdgeInsets.symmetric(vertical: 8), child: SparkleDivider()),
                ),
              const SliverToBoxAdapter(child: SizedBox(height: FloatingPillNav.reservedHeight + 8)),
            ],
          ),
        ),
      ),
    );
  }
}
