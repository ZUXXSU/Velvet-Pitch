import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../discovery/discovery_widgets.dart';
import '../../core/models/models.dart';
import '../../core/repositories/public_creator_repository.dart';
import '../../core/router/routes.dart';
import '../assets/app_images.dart';
import '../theme/velvet_tokens.dart';
import '../util/links.dart';
import '../util/share.dart';
import '../widgets/async_view.dart';
import '../widgets/bio_links.dart';
import '../widgets/common.dart';
import '../widgets/trust_widgets.dart';
import '../widgets/velvet/velvet.dart';
import '../../social/posts_section.dart';
import '../../network/network_repository.dart';
import '../../network/network_widgets.dart';

String creatorTierLabel(String tier) => switch (tier) {
  'nano' => 'Nano',
  'micro' => 'Micro',
  'macro' => 'Macro',
  'mega' => 'Mega',
  'celebrity' => 'Celebrity',
  _ => tier.isEmpty ? 'Creator' : '${tier[0].toUpperCase()}${tier.substring(1)}',
};

class PublicCreatorScreen extends ConsumerWidget {
  final String handle;
  const PublicCreatorScreen({super.key, required this.handle});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(publicCreatorProvider(handle));
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Creator',
        actions: [
          Builder(
            builder: (bc) => CircleIconButton(
              key: const ValueKey('share-creator'),
              icon: LucideIcons.share2,
              tooltip: 'Share',
              onPressed: () => shareEntity(bc, ref, kind: 'creator', id: normalizeHandle(handle), title: value.value?.name ?? 'Creator on Velvet Pitch'),
            ),
          ),
        ],
      ),
      body: AsyncView<PublicCreatorProfile>(
        value: value,
        onRetry: () => ref.invalidate(publicCreatorProvider(handle)),
        builder: (p) => _Body(p: p),
      ),
    );
  }
}

class _Body extends ConsumerWidget {
  final PublicCreatorProfile p;
  const _Body({required this.p});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final reviews = ref.watch(publicCreatorReviewsProvider(p.handle)).value ?? const <Review>[];
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 40),
      children: [
        GlassCard(
          padding: EdgeInsets.zero,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                height: 140,
                width: double.infinity,
                child: VelvetImage(
                  url: p.coverUrl,
                  fallback: AppImages.coverCreatorDefault,
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        VelvetImage(
                          url: p.avatarUrl,
                          fallback: AppImages.avatarCreatorDefault,
                          width: 64,
                          height: 64,
                          borderRadius: BorderRadius.circular(64),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Flexible(
                                    child: Text(p.name, style: tt.headlineSmall, maxLines: 2, overflow: TextOverflow.ellipsis),
                                  ),
                                  if (p.verified)
                                    Padding(
                                      padding: const EdgeInsets.only(left: 6),
                                      child: Icon(LucideIcons.badgeCheck, size: 18, color: b.info, semanticLabel: 'Verified'),
                                    ),
                                ],
                              ),
                              Text(
                                '@${p.handle}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        GlassBadge(label: creatorTierLabel(p.tier), icon: LucideIcons.layers),
                        if (p.verified) const GlassBadge(label: 'Verified', icon: LucideIcons.badgeCheck, rose: true),
                        for (final badge in p.badges) TierBadge(tier: badge),
                        if (p.category.isNotEmpty) StatPill(icon: LucideIcons.tag, label: p.category),
                        if (p.city.isNotEmpty) StatPill(icon: LucideIcons.mapPin, label: p.city),
                      ],
                    ),
                    PublicBioFlair(handle: p.handle),
                    if (p.bio.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Text(p.bio, style: tt.bodyLarge),
                    ],
                    const SizedBox(height: 14),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        StatPill(icon: LucideIcons.users, label: '${formatCount(p.followers)} followers'),
                        StatPill(icon: LucideIcons.heart, label: '${p.engagementRate.toStringAsFixed(1)}% ER'),
                        StatPill(icon: LucideIcons.eye, label: '${formatCount(p.avgViews)} avg views'),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        PublicBioSection(handle: p.handle),
        const SizedBox(height: 12),
        CreatorNetworkCard(
          handle: p.handle,
          isSelf: p.isSelf,
          author: NetworkActor(kind: 'creator', id: p.id, handle: p.handle, name: p.name, avatarUrl: p.avatarUrl, verified: p.verified),
        ),
        CityRankTile(handle: p.handle, city: p.city),
        if (p.socials.isNotEmpty) ...[
          const SectionHeader(title: 'Socials'),
          GlassCard(
            blur: false,
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(
              children: [
                for (final s in p.socials)
                  ListTile(
                    leading: Icon(_socialIcon(s.platform)),
                    title: Text(s.handle, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text('${formatCount(s.followers)} followers', maxLines: 1, overflow: TextOverflow.ellipsis),
                    trailing: s.url.isEmpty ? null : const Icon(LucideIcons.externalLink, size: 18),
                    onTap: s.url.isEmpty ? null : () => openExternal(context, s.url),
                  ),
              ],
            ),
          ),
        ],
        TrustSummaryCard(kind: 'creators', keyValue: p.id),
        ShowcaseSection(kind: 'creators', keyValue: p.id),
        SimilarCreatorsRail(handle: p.handle),
        const SectionHeader(title: 'Rating & reviews'),
        RatingSummary(aggregate: RatingAggregate(average: p.ratingAvg, count: p.ratingCount), reviews: reviews),
        if (reviews.isEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text('No reviews yet.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
          )
        else
          for (final r in reviews.take(5))
            Padding(padding: const EdgeInsets.only(top: 10), child: ReviewTile(review: r)),
        if (p.portfolio.isNotEmpty) ...[
          const SectionHeader(title: 'Portfolio'),
          LayoutBuilder(
            builder: (context, box) {
              final cols = box.maxWidth >= 520 ? 3 : 2;
              return GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                padding: EdgeInsets.zero,
                itemCount: p.portfolio.length,
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: cols,
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  childAspectRatio: 0.75,
                ),
                itemBuilder: (_, i) => _PortfolioTile(item: p.portfolio[i], onTap: () => _openViewer(context, p.portfolio, i)),
              );
            },
          ),
        ],
        if (p.recentCollabs.isNotEmpty) ...[
          const SectionHeader(title: 'Recent collabs'),
          GlassCard(
            blur: false,
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(
              children: [
                for (final c in p.recentCollabs)
                  ListTile(
                    leading: const Icon(LucideIcons.briefcase),
                    title: Text(c.campaignTitle, maxLines: 2, overflow: TextOverflow.ellipsis),
                    subtitle: Text(
                      [c.brandName, if (c.completedAt != null) fmtDate(c.completedAt)].join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    trailing: c.brandPageSlug == null ? null : const Icon(LucideIcons.chevronRight, size: 18),
                    onTap: c.brandPageSlug == null ? null : () => context.push(Routes.page(c.brandPageSlug!)),
                  ),
              ],
            ),
          ),
        ],
        const SectionHeader(title: 'Posts'),
        PostsColumn(source: creatorPostsSource(p.handle), canPost: p.isSelf),
      ],
    );
  }
}

IconData _socialIcon(String platform) => switch (platform) {
  'instagram' => LucideIcons.camera,
  'youtube' => LucideIcons.play,
  _ => LucideIcons.globe,
};

class _PortfolioTile extends StatelessWidget {
  final PortfolioItem item;
  final VoidCallback onTap;
  const _PortfolioTile({required this.item, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: item.title,
      child: GestureDetector(
        onTap: onTap,
        child: Stack(
          fit: StackFit.expand,
          children: [
            VelvetImage(url: item.coverUrl, fallback: AppImages.emptyPortfolio, borderRadius: BorderRadius.circular(22)),
            if (item.views != null)
              Positioned(
                left: 8,
                bottom: 8,
                right: 8,
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: StatPill(icon: LucideIcons.eye, label: formatCount(item.views!), onMedia: true),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

Future<void> _openViewer(BuildContext context, List<PortfolioItem> items, int start) => showDialog<void>(
  context: context,
  barrierColor: Colors.black87,
  builder: (ctx) => _PortfolioViewer(items: items, start: start),
);

class _PortfolioViewer extends StatefulWidget {
  final List<PortfolioItem> items;
  final int start;
  const _PortfolioViewer({required this.items, required this.start});
  @override
  State<_PortfolioViewer> createState() => _PortfolioViewerState();
}

class _PortfolioViewerState extends State<_PortfolioViewer> {
  late final PageController _c = PageController(initialPage: widget.start);
  late int _i = widget.start;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final it = widget.items[_i];
    return Dialog.fullscreen(
      backgroundColor: Colors.transparent,
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      '${_i + 1} / ${widget.items.length}',
                      style: const TextStyle(color: Colors.white),
                      maxLines: 1,
                    ),
                  ),
                  CircleIconButton(icon: LucideIcons.x, tooltip: 'Close', onPressed: () => Navigator.of(context).pop()),
                ],
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _c,
                itemCount: widget.items.length,
                onPageChanged: (i) => setState(() => _i = i),
                itemBuilder: (_, i) => Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: VelvetImage(
                    url: widget.items[i].coverUrl,
                    fallback: AppImages.emptyPortfolio,
                    fit: BoxFit.contain,
                    borderRadius: BorderRadius.circular(20),
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    it.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(color: Colors.white),
                  ),
                  Text(
                    [it.brandName, it.type, if (it.views != null) '${formatCount(it.views!)} views'].where((s) => s.isNotEmpty).join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white70),
                  ),
                  if (it.link.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    PillButton(
                      label: 'Open post',
                      secondary: true,
                      trailingIcon: LucideIcons.externalLink,
                      onPressed: () => openExternal(context, it.link),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
