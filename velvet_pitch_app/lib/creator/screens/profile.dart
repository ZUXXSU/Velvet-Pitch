import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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
import '../../shared/widgets/trust_widgets.dart';
import '../../shared/widgets/logout_sheet.dart';
import '../sheets/add_portfolio_sheet.dart';
import '../../shared/store/store_widgets.dart';
import '../../social/post_composer.dart';
import '../../social/posts_section.dart';

class CreatorProfileScreen extends ConsumerWidget {
  const CreatorProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: AsyncView<CreatorProfile>(
        value: ref.watch(creatorProfileProvider),
        onRetry: () => ref.invalidate(creatorProfileProvider),
        builder: (c) => GlassRefresh(
          onRefresh: () async {
            ref.invalidate(portfolioProvider);
            ref.invalidate(creatorProfileProvider);
            await ref.read(creatorProfileProvider.future);
          },
          child: _body(context, ref, c),
        ),
      ),
    );
  }

  Widget _body(BuildContext context, WidgetRef ref, CreatorProfile c) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final portfolio = ref.watch(portfolioProvider).value ?? c.portfolio ?? const <PortfolioItem>[];
    return ListView(
      padding: const EdgeInsets.only(bottom: FloatingPillNav.reservedHeight + 12),
      children: [
        _header(context, c),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Flexible(
                    child: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.headlineSmall),
                  ),
                  const SizedBox(width: 6),
                  if (c.premium) Icon(LucideIcons.crown, color: context.tokens.warning.color, size: 20),
                ],
              ),
              const SizedBox(height: 2),
              Text(
                [c.handle, if (c.category.isNotEmpty) c.category, if (c.city.isNotEmpty) c.city].join(' · '),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
              ),
              if ((c.bio ?? '').isNotEmpty) ...[const SizedBox(height: 8), Text(c.bio!, style: tt.bodyLarge)],
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  TrustBadge(score: c.trustScore),
                  StatPill(icon: LucideIcons.users, label: '${formatCount(c.followers)} followers'),
                  StatPill(icon: LucideIcons.heart, label: '${c.engagementRate.toStringAsFixed(1)}% ER'),
                  StatPill(icon: LucideIcons.eye, label: '${formatCount(c.avgViews)} avg views'),
                  if (c.yearsExperience > 0) StatPill(icon: LucideIcons.star, label: '${c.yearsExperience} yrs exp'),
                ],
              ),
              const SizedBox(height: 16),
              GlassCard(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Column(
                  children: [
                    AvatarListTile(
                      leading: const _RowIcon(LucideIcons.shieldCheck),
                      avatarSize: 44,
                      title: 'KYC status',
                      subtitle: c.kycStatus == 'verified' ? 'You are ready to receive payouts' : 'Required before your first payout',
                      trailing: StatusChip(status: c.kycStatus),
                      onTap: () => context.push(Routes.kyc),
                    ),
                    AvatarListTile(
                      leading: const _RowIcon(LucideIcons.link),
                      avatarSize: 44,
                      title: 'Social accounts',
                      subtitle: _socialsSummary(c.socials),
                      trailing: const Icon(LucideIcons.chevronRight, size: 18),
                      onTap: () => context.push(Routes.socials),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SectionHeader(title: 'Velvet perks'),
        const PerksGrid(),
        const PathToVerifiedCard(side: 'creator'),
        _CreatorReviews(creatorId: c.id),
        SectionHeader(title: 'Portfolio', action: 'See all', onAction: () => context.push(Routes.portfolio)),
        if (portfolio.isEmpty)
          EmptyState(
            image: AppImages.emptyPortfolio,
            title: 'No work yet',
            subtitle: 'Add your best collaborations to stand out to brands.',
            action: PillButton(
              label: 'Add portfolio item',
              expand: false,
              trailingIcon: LucideIcons.plus,
              onPressed: () => _addItem(context),
            ),
          )
        else
          GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            padding: const EdgeInsets.symmetric(horizontal: 20),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            children: [
              for (final p in portfolio.take(5)) _PortfolioTile(item: p, category: c.category),
              Material(
                color: b.chip,
                borderRadius: BorderRadius.circular(20),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () => _addItem(context),
                  child: Icon(LucideIcons.plus, color: b.onSurface),
                ),
              ),
            ],
          ),
        const SizedBox(height: 16),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: GlassCard(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(
              children: [
                AvatarListTile(
                  leading: const _RowIcon(LucideIcons.pencil),
                  avatarSize: 44,
                  title: 'Edit profile',
                  trailing: const Icon(LucideIcons.chevronRight, size: 18),
                  onTap: () => context.push(Routes.editProfile),
                ),
                if (c.handle.isNotEmpty)
                  AvatarListTile(
                    key: const ValueKey('view-public-profile'),
                    leading: const _RowIcon(LucideIcons.userRound),
                    avatarSize: 44,
                    title: 'View public profile',
                    trailing: const Icon(LucideIcons.chevronRight, size: 18),
                    onTap: () => context.push(Routes.creatorPublic(c.handle)),
                  ),
                if (c.handle.isNotEmpty)
                  AvatarListTile(
                    key: const ValueKey('create-post'),
                    leading: const _RowIcon(LucideIcons.squarePen),
                    avatarSize: 44,
                    title: 'Create post',
                    trailing: const Icon(LucideIcons.chevronRight, size: 18),
                    onTap: () => showPostComposer(context, ref, source: creatorPostsSource(c.handle)),
                  ),
                AvatarListTile(
                  leading: const _RowIcon(LucideIcons.presentation),
                  avatarSize: 44,
                  title: 'Media kit',
                  trailing: const Icon(LucideIcons.chevronRight, size: 18),
                  onTap: () => context.push(Routes.mediaKit),
                ),
                AvatarListTile(
                  leading: const _RowIcon(LucideIcons.link2),
                  avatarSize: 44,
                  title: 'Link in bio',
                  trailing: const Icon(LucideIcons.chevronRight, size: 18),
                  onTap: () => context.push(Routes.linkInBio),
                ),
                AvatarListTile(
                  leading: const _RowIcon(LucideIcons.bookmark),
                  avatarSize: 44,
                  title: 'Saved opportunities',
                  trailing: const Icon(LucideIcons.chevronRight, size: 18),
                  onTap: () => context.push(Routes.saved),
                ),
                AvatarListTile(
                  leading: const _RowIcon(LucideIcons.users),
                  avatarSize: 44,
                  title: 'Following',
                  trailing: const Icon(LucideIcons.chevronRight, size: 18),
                  onTap: () => context.push(Routes.following),
                ),
                AvatarListTile(
                  leading: const _RowIcon(LucideIcons.settings),
                  avatarSize: 44,
                  title: 'Settings',
                  trailing: const Icon(LucideIcons.chevronRight, size: 18),
                  onTap: () => context.push(Routes.creatorSettings),
                ),
                AvatarListTile(
                  leading: _RowIcon(LucideIcons.logOut, color: context.tokens.danger.color),
                  avatarSize: 44,
                  title: 'Log out',
                  onTap: () => LogoutSheet.show(context),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  static Future<void> _addItem(BuildContext context) => showModalBottomSheet<bool>(
    context: context,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (_) => const AddPortfolioSheet(),
  );

  static String _socialsSummary(List<SocialAccount> socials) {
    final active = socials.where((s) => s.connected || s.status == 'active').toList();
    if (active.isEmpty) return 'Connect Instagram or YouTube';
    return active.map((s) => s.username.isEmpty ? s.platform : '@${s.username}').join(' · ');
  }

  Widget _header(BuildContext c, CreatorProfile creator) {
    final b = c.velvet;
    const avatarRadius = 44.0;
    const coverHeight = 220.0;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: SizedBox(
        height: coverHeight + avatarRadius,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: coverHeight,
              child: ClipRRect(
                borderRadius: const BorderRadius.vertical(bottom: Radius.circular(32)),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    VelvetImage(url: creator.coverUrl, fallback: AppImages.coverCreatorDefault),
                    const DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [Colors.black38, Colors.transparent, Colors.black54],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Positioned(
              top: MediaQuery.of(c).padding.top + 8,
              left: 20,
              right: 20,
              child: Row(
                children: [
                  CircleIconButton(icon: LucideIcons.settings, tooltip: 'Settings', onPressed: () => c.push(Routes.creatorSettings)),
                  const Spacer(),
                  CircleIconButton(
                    icon: LucideIcons.pencil,
                    ink: true,
                    tooltip: 'Edit profile',
                    onPressed: () => c.push(Routes.editProfile),
                  ),
                ],
              ),
            ),
            Positioned(
              bottom: 0,
              left: 20,
              child: Container(
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(color: b.surfaceSolid, shape: BoxShape.circle),
                child: VelvetImage(
                  url: creator.avatarUrl,
                  fallback: AppImages.avatarCreatorDefault,
                  width: avatarRadius * 2,
                  height: avatarRadius * 2,
                  borderRadius: BorderRadius.circular(avatarRadius),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PortfolioTile extends StatelessWidget {
  final PortfolioItem item;
  final String category;
  const _PortfolioTile({required this.item, required this.category});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(20),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push(Routes.portfolioItem, extra: item),
        child: Stack(
          fit: StackFit.expand,
          children: [
            VelvetImage(url: item.coverUrl, fallback: AppImages.coverCategory(category)),
            const DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Colors.transparent, Colors.black54],
                ),
              ),
            ),
            Positioned(
              bottom: 6,
              left: 8,
              right: 8,
              child: Text(
                item.brandName,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RowIcon extends StatelessWidget {
  final IconData icon;
  final Color? color;
  const _RowIcon(this.icon, {this.color});
  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
      child: Icon(icon, size: 18, color: color ?? b.onSurface),
    );
  }
}

class _CreatorReviews extends ConsumerWidget {
  final String creatorId;
  const _CreatorReviews({required this.creatorId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final reviews = ref.watch(creatorReviewsProvider(creatorId)).value;
    if (reviews == null || reviews.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader(title: 'Reviews from brands'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: RatingSummary(reviews: reviews),
        ),
        for (final r in reviews.take(3)) ReviewTile(review: r, canReply: true),
      ],
    );
  }
}
