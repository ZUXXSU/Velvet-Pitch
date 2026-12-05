import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/network/api_exception.dart';
import '../../core/providers/providers.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/creator_public/public_creator_screen.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/flair_badges.dart';
import '../../shared/widgets/velvet/velvet.dart';

class MediaKitScreen extends ConsumerStatefulWidget {
  const MediaKitScreen({super.key});
  @override
  ConsumerState<MediaKitScreen> createState() => _MediaKitScreenState();
}

class _MediaKitScreenState extends ConsumerState<MediaKitScreen> {
  bool _busy = false;
  MediaKit? _fresh;

  Future<void> _regenerate() async {
    setState(() => _busy = true);
    try {
      final k = await ref.read(creatorToolsRepositoryProvider).regenerateMediaKit();
      if (!mounted) return;
      setState(() => _fresh = k);
      showSuccess(context, 'Media kit PDF ready');
    } catch (e) {
      if (!mounted) return;
      final ex = ApiException.from(e);
      if (ex.status == 503 || ex.code == 'PDF_UNAVAILABLE') {
        showSnack(context, 'PDF renderer is busy — your web media kit still works. Try again shortly.');
      } else {
        showError(context, e);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _share(BuildContext bc, MediaKit k) async {
    if (k.shareUrl.isEmpty) return;
    final box = bc.findRenderObject() as RenderBox?;
    try {
      await SharePlus.instance.share(
        ShareParams(
          text: '${k.data.creator.name} — media kit ${k.shareUrl}',
          subject: 'Media kit',
          sharePositionOrigin: box == null ? null : box.localToGlobal(Offset.zero) & box.size,
        ),
      );
    } catch (_) {
      await Clipboard.setData(ClipboardData(text: k.shareUrl));
      if (bc.mounted) showSnack(bc, 'Link copied');
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(mediaKitProvider);
    final k = _fresh ?? value.value;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Media kit',
        actions: [
          if (k != null)
            Builder(
              builder: (bc) => CircleIconButton(icon: LucideIcons.share2, tooltip: 'Share media kit', onPressed: () => _share(bc, k)),
            ),
        ],
      ),
      body: AsyncView<MediaKit>(
        value: value,
        onRetry: () => ref.invalidate(mediaKitProvider),
        builder: (d) => GlassRefresh(
          onRefresh: () async {
            setState(() => _fresh = null);
            ref.invalidate(mediaKitProvider);
            await ref.read(mediaKitProvider.future);
          },
          child: _body(_fresh ?? d),
        ),
      ),
    );
  }

  Widget _body(MediaKit k) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final d = k.data;
    final c = d.creator;
    final s = d.stats;
    final children = <Widget>[
      GlassCard(
        padding: EdgeInsets.zero,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              height: 120,
              width: double.infinity,
              child: VelvetImage(
                url: c.coverUrl,
                fallback: AppImages.coverCreatorDefault,
                borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      VelvetImage(
                        url: c.avatarUrl,
                        fallback: AppImages.avatarCreatorDefault,
                        width: 56,
                        height: 56,
                        borderRadius: BorderRadius.circular(56),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(child: Text(c.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.headlineSmall)),
                                if (c.verified)
                                  Padding(
                                    padding: const EdgeInsets.only(left: 6),
                                    child: Icon(LucideIcons.badgeCheck, size: 18, color: b.info, semanticLabel: 'Verified'),
                                  ),
                              ],
                            ),
                            Text('@${c.handle}', maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      GlassBadge(label: creatorTierLabel(c.tier), icon: LucideIcons.layers),
                      if (c.category.isNotEmpty) StatPill(icon: LucideIcons.tag, label: c.category),
                      if (c.city.isNotEmpty) StatPill(icon: LucideIcons.mapPin, label: c.city),
                    ],
                  ),
                  if (!d.flair.isEmpty) ...[const SizedBox(height: 10), FlairBadges(flair: d.flair)],
                  if (c.bio.isNotEmpty) ...[const SizedBox(height: 10), Text(c.bio, style: tt.bodyMedium)],
                ],
              ),
            ),
          ],
        ),
      ),
      const SizedBox(height: 12),
      _PdfCard(kit: k, busy: _busy, onRegenerate: _regenerate),
      const SectionHeader(title: 'Stats'),
      LayoutBuilder(
        builder: (context, box) {
          final w = (box.maxWidth - 10) / 2;
          final tiles = [
            (LucideIcons.users, 'Followers', formatCount(s.followers)),
            (LucideIcons.heart, 'Engagement', '${s.engagementRate.toStringAsFixed(1)}%'),
            (LucideIcons.eye, 'Avg views', formatCount(s.avgViews)),
            (LucideIcons.briefcase, 'Collabs', '${s.collabs}'),
            (LucideIcons.star, 'Rating', s.ratingCount == 0 ? '—' : '${s.rating.toStringAsFixed(1)} (${s.ratingCount})'),
          ];
          return Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              for (final t in tiles)
                SizedBox(width: w, child: StatTile(icon: t.$1, label: t.$2, value: t.$3)),
            ],
          );
        },
      ),
      if (d.platforms.isNotEmpty || d.languages.isNotEmpty) ...[
        const SectionHeader(title: 'Audience'),
        GlassCard(
          blur: false,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final p in d.platforms) _PlatformBar(name: p.$1, followers: p.$2, max: d.platforms.map((e) => e.$2).fold(1, (a, v) => v > a ? v : a)),
              if (d.languages.isNotEmpty) ...[
                const SizedBox(height: 6),
                Wrap(spacing: 6, runSpacing: 6, children: [for (final l in d.languages) StatPill(icon: LucideIcons.languages, label: l)]),
              ],
            ],
          ),
        ),
      ],
      if (d.rateCard.isNotEmpty) ...[
        const SectionHeader(title: 'Rate card'),
        GlassCard(
          blur: false,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
          child: Column(
            children: [
              for (final r in d.rateCard)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Row(
                    children: [
                      Expanded(child: Text(r.$1, style: tt.bodyLarge, maxLines: 2, overflow: TextOverflow.ellipsis)),
                      const SizedBox(width: 8),
                      Text(formatPaise(r.$2), style: tt.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
      if (d.portfolio.isNotEmpty) ...[
        const SectionHeader(title: 'Top portfolio'),
        SizedBox(
          height: 190,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: d.portfolio.length,
            separatorBuilder: (_, _) => const SizedBox(width: 10),
            itemBuilder: (_, i) {
              final p = d.portfolio[i];
              return SizedBox(
                width: 130,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: VelvetImage(url: p.coverUrl, fallback: AppImages.emptyPortfolio, borderRadius: BorderRadius.circular(18))),
                    const SizedBox(height: 6),
                    Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.labelLarge),
                    Text(
                      [p.brandName, if (p.views != null) '${formatCount(p.views!)} views'].where((e) => e.isNotEmpty).join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
      if (d.pastCollabs.isNotEmpty) ...[
        const SectionHeader(title: 'Past collabs'),
        GlassCard(
          blur: false,
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Column(
            children: [
              for (final p in d.pastCollabs)
                ListTile(
                  leading: const Icon(LucideIcons.briefcase),
                  title: Text(p.campaignTitle, maxLines: 2, overflow: TextOverflow.ellipsis),
                  subtitle: Text(
                    [p.brandName, if (p.completedAt != null) fmtDate(p.completedAt)].join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
          ),
        ),
      ],
      const SizedBox(height: 16),
      Text(
        'Brands contact you through Velvet Pitch — your email and phone are never shown.',
        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
      ),
    ];
    return ListView(padding: const EdgeInsets.fromLTRB(20, 8, 20, 32), children: StaggerIn.list(children));
  }
}

class _PdfCard extends StatelessWidget {
  final MediaKit kit;
  final bool busy;
  final VoidCallback onRegenerate;
  const _PdfCard({required this.kit, required this.busy, required this.onRegenerate});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(LucideIcons.fileText, color: b.accent),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('PDF media kit', style: tt.titleMedium),
                    Text(
                      kit.generatedAt == null ? 'Not generated yet' : 'Generated ${fmtDate(kit.generatedAt)}',
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          GlassButton(
            label: busy ? 'Generating…' : 'Regenerate PDF',
            leadingIcon: LucideIcons.refreshCw,
            trailingIcon: null,
            loading: busy,
            onPressed: busy ? null : onRegenerate,
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: GlassButton(
                  label: 'Open PDF',
                  secondary: true,
                  compact: true,
                  trailingIcon: LucideIcons.externalLink,
                  onPressed: kit.pdfUrl == null ? null : () => openExternal(context, kit.pdfUrl!),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: GlassButton(
                  label: 'Web kit',
                  secondary: true,
                  compact: true,
                  trailingIcon: LucideIcons.globe,
                  onPressed: kit.shareUrl.isEmpty ? null : () => openExternal(context, kit.shareUrl),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _PlatformBar extends StatelessWidget {
  final String name;
  final int followers;
  final int max;
  const _PlatformBar({required this.name, required this.followers, required this.max});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  name.isEmpty ? 'Platform' : '${name[0].toUpperCase()}${name.substring(1)}',
                  style: tt.labelLarge,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              Text(formatCount(followers), style: tt.labelLarge),
            ],
          ),
          const SizedBox(height: 6),
          AnimatedProgress(value: max == 0 ? 0 : followers / max),
        ],
      ),
    );
  }
}
