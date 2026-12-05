import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../discovery/discovery_widgets.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/util/share.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/feed_card.dart';
import '../../shared/widgets/trust_widgets.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/page_avatar.dart';
import '../../social/posts_section.dart';
import '../../social/social_providers.dart';
import '../../network/network_repository.dart';
import '../../network/network_widgets.dart';

enum PageTab { opportunities, posts, branches, reviews, about, managedBy }

class BrandPageScreen extends ConsumerStatefulWidget {
  final String slug;
  const BrandPageScreen({super.key, required this.slug});
  @override
  ConsumerState<BrandPageScreen> createState() => _BrandPageScreenState();
}

class _BrandPageScreenState extends ConsumerState<BrandPageScreen> {
  PageTab _tab = PageTab.opportunities;
  bool _following = false;
  bool _bump = false;

  Future<void> _refresh() async {
    ref.invalidate(brandPageBySlugProvider(widget.slug));
    await ref.read(pageCampaignsProvider(widget.slug).notifier).refresh();
    try {
      await ref.read(brandPageBySlugProvider(widget.slug).future);
    } catch (_) {}
  }

  Future<void> _toggleFollow(BrandPage p) async {
    if (_following) return;
    HapticFeedback.selectionClick();
    final reduce = VelvetMotion.reduce(context);
    setState(() {
      _following = true;
      _bump = !reduce;
    });
    Future.delayed(VelvetMotion.tap, () {
      if (mounted) setState(() => _bump = false);
    });
    try {
      await ref.read(followProvider.notifier).toggle(p);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _following = false);
    }
  }

  bool _onScroll(ScrollNotification n) {
    if (n.metrics.axis == Axis.vertical && n.metrics.extentAfter < 500) {
      if (_tab == PageTab.opportunities) ref.read(pageCampaignsProvider(widget.slug).notifier).loadMore();
      if (_tab == PageTab.branches) ref.read(branchCampaignsProvider(widget.slug).notifier).loadMore();
      if (_tab == PageTab.posts) ref.read(postsProvider(pagePostsSource(widget.slug)).notifier).loadMore();
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final page = ref.watch(brandPageBySlugProvider(widget.slug));
    return GradientScaffold(
      body: page.hasValue
          ? NotificationListener<ScrollNotification>(
              onNotification: _onScroll,
              child: GlassRefresh(onRefresh: _refresh, child: _body(page.requireValue)),
            )
          : page.hasError
          ? SafeArea(
              child: Column(
                children: [
                  const VelvetAppBar(),
                  Expanded(
                    child: ErrorView(error: page.error!, onRetry: () => ref.invalidate(brandPageBySlugProvider(widget.slug))),
                  ),
                ],
              ),
            )
          : const _PageSkeleton(),
    );
  }

  Widget _body(BrandPage p) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final reduce = VelvetMotion.reduce(context);
    final follow =
        ref.watch(followProvider.select((m) => m[p.slug])) ?? FollowResult(following: p.following, followersCount: p.followersCount);
    final canFollow = ref.watch(sessionProvider.select((s) => s.isCreator));
    final tabs = <(PageTab, String)>[
      (PageTab.opportunities, 'Opportunities'),
      (PageTab.posts, 'Posts'),
      if (p.isMaster) (PageTab.branches, 'Branches'),
      (PageTab.reviews, 'Reviews'),
      (PageTab.about, 'About'),
      (PageTab.managedBy, 'Managed by'),
    ];
    final tabExtent = MediaQuery.textScalerOf(context).scale(20) + 36;
    return CustomScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        SliverAppBar(
          pinned: true,
          stretch: !reduce,
          expandedHeight: 200,
          automaticallyImplyLeading: false,
          systemOverlayStyle: SystemUiOverlayStyle.light,
          backgroundColor: b.surfaceSolid,
          surfaceTintColor: Colors.transparent,
          leadingWidth: 72,
          leading: Padding(
            padding: const EdgeInsets.only(left: 20),
            child: Center(
              child: CircleIconButton(
                icon: LucideIcons.chevronLeft,
                tooltip: 'Back',
                size: 40,
                background: b.surfaceSolid.withValues(alpha: 0.85),
                onPressed: () => Navigator.of(context).maybePop(),
              ),
            ),
          ),
          flexibleSpace: FlexibleSpaceBar(
            collapseMode: reduce ? CollapseMode.pin : CollapseMode.parallax,
            stretchModes: reduce ? const [] : const [StretchMode.zoomBackground],
            background: VelvetImage(
              url: p.coverUrl,
              fallback: AppImages.coverCategory(p.categoryKey),
              borderRadius: const BorderRadius.vertical(bottom: Radius.circular(32)),
            ),
          ),
        ),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
          sliver: SliverList.list(
            children: StaggerIn.list([
              SizedBox(
                height: 56,
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Positioned(
                      left: 0,
                      top: -44,
                      child: Hero(
                        tag: pageLogoHeroTag(p.slug),
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: LinearGradient(colors: [b.primary, b.accent]),
                            boxShadow: [BoxShadow(color: b.primary.withValues(alpha: 0.25), blurRadius: 18, offset: const Offset(0, 8))],
                          ),
                          child: Container(
                            padding: const EdgeInsets.all(3),
                            decoration: BoxDecoration(shape: BoxShape.circle, color: b.surfaceSolid),
                            child: PageAvatar(
                              url: p.logoUrl,
                              name: p.name,
                              seed: p.id,
                              radius: 40,
                              fallback: p.summary.avatarFallback,
                              category: p.categoryKey,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Row(
                children: [
                  Flexible(
                    child: Text(p.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.headlineSmall),
                  ),
                  if (p.verified && p.tier == null)
                    Padding(
                      padding: const EdgeInsets.only(left: 8),
                      child: Icon(LucideIcons.badgeCheck, size: 20, color: b.info, semanticLabel: 'Verified'),
                    ),
                  if (p.tier != null)
                    Padding(
                      padding: const EdgeInsets.only(left: 8),
                      child: TierBadge(tier: p.tier, compact: true),
                    ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                ['@${p.slug}', if (p.categoryKey.isNotEmpty) p.categoryKey].join(' · '),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
              ),
              if (p.isMaster || p.parent != null) ...[
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (p.isMaster) const GlassBadge(label: 'Master page', icon: LucideIcons.network),
                    if (p.parent != null)
                      Pressable(
                        key: const ValueKey('parent-link'),
                        onTap: () => context.push(Routes.page(p.parent!.slug)),
                        borderRadius: BorderRadius.circular(999),
                        child: GlassBadge(label: 'Branch of ${p.parent!.name}', icon: LucideIcons.gitBranch),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 16),
              Wrap(
                spacing: 16,
                runSpacing: 8,
                children: [
                  _Stat(value: follow.followersCount, label: 'followers'),
                  _Stat(value: p.campaignsCount, label: 'live'),
                  _Stat(value: p.brands.length, label: p.brands.length == 1 ? 'brand' : 'brands'),
                  if (p.isMaster) _Stat(value: p.branchesCount, label: p.branchesCount == 1 ? 'branch' : 'branches'),
                  if (p.rating?.hasRatings ?? false)
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        StarRow(value: p.rating!.average!),
                        const SizedBox(width: 4),
                        Text('${p.rating!.average!.toStringAsFixed(1)} (${p.rating!.count})', style: tt.bodyMedium),
                      ],
                    ),
                ],
              ),
              if (p.bio != null && p.bio!.isNotEmpty) ...[
                const SizedBox(height: 16),
                Text(p.bio!, maxLines: 3, overflow: TextOverflow.ellipsis, style: tt.bodyLarge),
              ],
              const SizedBox(height: 16),
              Row(
                children: [
                  if (canFollow)
                    Expanded(
                      child: AnimatedScale(
                        scale: _bump ? 0.92 : 1,
                        duration: reduce ? VelvetMotion.reduced : VelvetMotion.tap,
                        curve: VelvetMotion.enter,
                        child: FollowButton(
                          key: const ValueKey('follow-button'),
                          following: follow.following,
                          busy: _following,
                          onPressed: () => _toggleFollow(p),
                        ),
                      ),
                    )
                  else
                    const Spacer(),
                  const SizedBox(width: 8),
                  Builder(
                    builder: (bc) => CircleIconButton(
                      key: const ValueKey('share-page'),
                      icon: LucideIcons.share2,
                      tooltip: 'Share page',
                      size: 40,
                      iconSize: 18,
                      onPressed: () => shareEntity(bc, ref, kind: 'page', id: p.slug, title: p.name),
                    ),
                  ),
                  const SizedBox(width: 8),
                  CircleIconButton(
                    icon: LucideIcons.flag,
                    tooltip: 'Report page',
                    size: 40,
                    iconSize: 18,
                    onPressed: () => showReportSheet(context, targetType: 'page', targetId: p.id, targetName: p.name),
                  ),
                ],
              ),
            ]),
          ),
        ),
        SliverToBoxAdapter(
          child: PageNetworkSection(
            slug: p.slug,
            pageId: p.id,
            author: NetworkActor(kind: 'page', id: p.id, slug: p.slug, name: p.name, avatarUrl: p.logoUrl, verified: p.verified),
            canEdit: ref.watch(sessionProvider.select((s) => s.isBrand && postablePages(s.session).any((m) => m.id == p.id))),
          ),
        ),
        SliverPersistentHeader(
          pinned: true,
          delegate: _TabsHeader(
            extent: tabExtent,
            child: _PageTabs(tabs: tabs, selected: _tab, onSelect: (t) => setState(() => _tab = t)),
          ),
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 8)),
        ...switch (_tab) {
          PageTab.opportunities => _opportunities(p),
          PageTab.posts => postsSlivers(
            context,
            ref,
            pagePostsSource(p.slug),
            canPost: ref.watch(sessionProvider.select((s) => s.isBrand && postablePages(s.session).any((m) => m.id == p.id))),
            asPageId: p.id,
          ),
          PageTab.branches => _branches(p),
          PageTab.reviews => _reviews(p),
          PageTab.about => [SliverToBoxAdapter(child: _About(page: p))],
          PageTab.managedBy => [SliverToBoxAdapter(child: _ManagedBy(page: p))],
        },
        SliverToBoxAdapter(child: ShowcaseSection(kind: 'pages', keyValue: p.slug, creatorPerspective: false)),
        SliverToBoxAdapter(child: SimilarBrandsRail(slug: p.slug)),
        const SliverToBoxAdapter(child: SizedBox(height: 40)),
      ],
    );
  }

  List<Widget> _branches(BrandPage p) {
    final branches = ref.watch(branchesProvider(p.slug));
    final feed = ref.watch(branchCampaignsProvider(p.slug));
    return [
      if (!branches.hasValue)
        const SliverToBoxAdapter(
          child: Padding(padding: EdgeInsets.symmetric(horizontal: 20, vertical: 8), child: ShimmerSkeleton(height: 72)),
        )
      else if (branches.requireValue.isEmpty)
        const SliverToBoxAdapter(
          child: EmptyState(icon: LucideIcons.gitBranch, title: 'No branches yet', subtitle: 'Regional and partner pages will show here.'),
        )
      else
        SliverList.list(
          children: [
            for (var i = 0; i < branches.requireValue.length; i++)
              StaggerIn(
                index: i,
                child: PageAvatarTile(
                  page: branches.requireValue[i],
                  onTap: () => context.push(Routes.page(branches.requireValue[i].slug)),
                ),
              ),
          ],
        ),
      if (feed.items.isNotEmpty) ...[
        const SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(4, 8, 4, 0),
            child: SectionHeader(title: 'Branch opportunities'),
          ),
        ),
        SliverList.builder(
          itemCount: feed.items.length,
          itemBuilder: (_, i) => StaggerIn(
            key: ValueKey('b-${feed.items[i].id}'),
            index: i % VelvetMotion.staggerMax,
            child: FeedPostCard(
              item: feed.items[i],
              onTap: () => context.push(Routes.creatorCampaign(feed.items[i].id)),
              onAuthorTap: feed.items[i].page == null ? null : () => context.push(Routes.page(feed.items[i].page!.slug)),
            ),
          ),
        ),
      ],
      if (feed.loading || feed.loadingMore) const SliverToBoxAdapter(child: FeedCardSkeleton()),
    ];
  }

  List<Widget> _reviews(BrandPage p) {
    final reviews = ref.watch(pageReviewsProvider(p.slug));
    if (reviews.hasError) {
      return [
        SliverToBoxAdapter(
          child: ErrorView(error: reviews.error!, onRetry: () => ref.invalidate(pageReviewsProvider(p.slug))),
        ),
      ];
    }
    if (!reviews.hasValue) {
      return [
        const SliverToBoxAdapter(
          child: Padding(padding: EdgeInsets.symmetric(horizontal: 20, vertical: 8), child: ShimmerSkeleton(height: 160)),
        ),
      ];
    }
    final list = reviews.requireValue;
    if (list.isEmpty) {
      return [
        const SliverToBoxAdapter(
          child: EmptyState(icon: LucideIcons.star, title: 'No reviews yet', subtitle: 'Reviews from completed collabs appear here.'),
        ),
      ];
    }
    return [
      SliverToBoxAdapter(child: TrustSummaryCard(kind: 'pages', keyValue: p.slug)),
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
          child: RatingSummary(aggregate: p.rating, reviews: list),
        ),
      ),
      SliverList.list(
        children: [
          for (var i = 0; i < list.length; i++)
            StaggerIn(
              index: i,
              child: ReviewTile(review: list[i]),
            ),
        ],
      ),
    ];
  }

  List<Widget> _opportunities(BrandPage p) {
    final feed = ref.watch(pageCampaignsProvider(p.slug));
    if (feed.loading && feed.items.isEmpty) {
      return [
        SliverList.list(children: const [FeedCardSkeleton()]),
      ];
    }
    if (feed.error != null && feed.items.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: ErrorView(error: feed.error!, onRetry: () => ref.read(pageCampaignsProvider(p.slug).notifier).refresh()),
        ),
      ];
    }
    if (feed.items.isEmpty) {
      return [
        const SliverToBoxAdapter(
          child: EmptyState(
            icon: LucideIcons.megaphone,
            title: 'No live opportunities',
            subtitle: 'Follow this page to hear about the next one.',
          ),
        ),
      ];
    }
    return [
      SliverList.builder(
        itemCount: feed.items.length,
        itemBuilder: (_, i) {
          final it = feed.items[i];
          return StaggerIn(
            key: ValueKey(it.id),
            index: i % VelvetMotion.staggerMax,
            child: FeedPostCard(item: it, onTap: () => context.push(Routes.creatorCampaign(it.id))),
          );
        },
      ),
      if (feed.loadingMore) const SliverToBoxAdapter(child: FeedCardSkeleton()),
    ];
  }
}

class _TabsHeader extends SliverPersistentHeaderDelegate {
  final double extent;
  final Widget child;
  _TabsHeader({required this.extent, required this.child});

  @override
  double get minExtent => extent;
  @override
  double get maxExtent => extent;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) {
    final b = context.velvet;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: b.surfaceSolid.withValues(alpha: overlapsContent || shrinkOffset > 0 ? 0.96 : 0.0),
        border: Border(bottom: BorderSide(color: b.primary.withValues(alpha: 0.08))),
      ),
      child: SizedBox(height: extent, child: child),
    );
  }

  @override
  bool shouldRebuild(_TabsHeader old) => old.extent != extent || old.child != child;
}

class _PageTabs extends StatelessWidget {
  final List<(PageTab, String)> tabs;
  final PageTab selected;
  final ValueChanged<PageTab> onSelect;
  const _PageTabs({required this.tabs, required this.selected, required this.onSelect});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final reduce = VelvetMotion.reduce(context);
    final d = reduce ? VelvetMotion.reduced : VelvetMotion.enterSmall;
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: Row(
        children: [
          for (final t in tabs)
            Semantics(
              button: true,
              selected: t.$1 == selected,
              child: InkWell(
                key: ValueKey('tab-${t.$1.name}'),
                borderRadius: BorderRadius.circular(12),
                onTap: () {
                  if (t.$1 == selected) return;
                  HapticFeedback.selectionClick();
                  onSelect(t.$1);
                },
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(8, 12, 8, 8),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      AnimatedDefaultTextStyle(
                        duration: d,
                        style: (tt.labelLarge ?? const TextStyle()).copyWith(
                          color: t.$1 == selected ? b.primary : b.onSurfaceVariant,
                          fontWeight: t.$1 == selected ? FontWeight.w700 : FontWeight.w500,
                        ),
                        child: Text(t.$2, maxLines: 1),
                      ),
                      const SizedBox(height: 8),
                      AnimatedContainer(
                        duration: d,
                        curve: VelvetMotion.enter,
                        height: 3,
                        width: t.$1 == selected ? 24 : 0,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(2),
                          gradient: LinearGradient(colors: [b.primary, b.accent]),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  final int value;
  final String label;
  const _Stat({required this.value, required this.label});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.baseline,
      textBaseline: TextBaseline.alphabetic,
      children: [
        AnimatedSwitcher(
          duration: VelvetMotion.enterSmall,
          transitionBuilder: (c, a) => FadeTransition(
            opacity: a,
            child: SlideTransition(
              position: Tween(begin: const Offset(0, 0.4), end: Offset.zero).animate(a),
              child: c,
            ),
          ),
          child: Text(compactCount(value), key: ValueKey(value), style: tt.titleMedium),
        ),
        const SizedBox(width: 4),
        Text(label, style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
      ],
    );
  }
}

class _About extends StatelessWidget {
  final BrandPage page;
  const _About({required this.page});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final rows = <(IconData, String, String)>[
      if (page.website != null) (LucideIcons.globe, 'Website', page.website!),
      for (final e in page.socials.entries.entries) (LucideIcons.atSign, e.key, e.value),
      if (page.categoryKey.isNotEmpty) (LucideIcons.tag, 'Category', page.categoryKey),
      if (page.createdAt != null) (LucideIcons.calendarHeart, 'On Velvet Pitch since', fmtDate(page.createdAt)),
    ];
    return GlassCard(
      margin: const EdgeInsets.fromLTRB(20, 8, 20, 0),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: StaggerIn.list([
          Text('About', style: tt.titleMedium),
          const SizedBox(height: 8),
          Text(page.bio?.isNotEmpty == true ? page.bio! : 'This page has not added a bio yet.', style: tt.bodyLarge),
          for (final r in rows)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Row(
                children: [
                  GlassIconWell(icon: r.$1, color: b.primary, size: 36, iconSize: 16),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(r.$2, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                        Text(r.$3, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodyMedium),
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ]),
      ),
    );
  }
}

class _ManagedBy extends StatelessWidget {
  final BrandPage page;
  const _ManagedBy({required this.page});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    if (page.brands.isEmpty) {
      return const EmptyState(
        icon: LucideIcons.store,
        title: 'No brands listed',
        subtitle: 'The brands behind this page will appear here.',
      );
    }
    return Column(
      children: StaggerIn.list([
        for (final br in page.brands)
          GlassCard(
            margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                PageAvatar(url: br.logoUrl, name: br.name, seed: br.id, radius: 22, category: ''),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(br.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium),
                ),
                if (br.verified) Icon(LucideIcons.badgeCheck, size: 16, color: b.info, semanticLabel: 'Verified'),
              ],
            ),
          ),
      ]),
    );
  }
}

class _PageSkeleton extends StatelessWidget {
  const _PageSkeleton();

  @override
  Widget build(BuildContext context) => ListView(
    physics: const NeverScrollableScrollPhysics(),
    padding: EdgeInsets.zero,
    children: const [
      ShimmerSkeleton(height: 260, borderRadius: BorderRadius.vertical(bottom: Radius.circular(32))),
      Padding(
        padding: EdgeInsets.fromLTRB(20, 16, 20, 0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ShimmerSkeleton(width: 200, height: 24),
            SizedBox(height: 8),
            ShimmerSkeleton(width: 140, height: 14),
            SizedBox(height: 16),
            ShimmerSkeleton(height: 44, borderRadius: BorderRadius.all(Radius.circular(22))),
          ],
        ),
      ),
      FeedCardSkeleton(),
    ],
  );
}
