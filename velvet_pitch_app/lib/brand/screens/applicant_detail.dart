import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/repositories/public_creator_repository.dart';
import '../../core/router/routes.dart';
import '../../shared/creator_public/public_creator_screen.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/trust_widgets.dart';
import '../../trustsafety/trustsafety_widgets.dart';

class ApplicantDetailScreen extends ConsumerStatefulWidget {
  final String applicationId;
  const ApplicantDetailScreen({super.key, required this.applicationId});
  @override
  ConsumerState<ApplicantDetailScreen> createState() => _ApplicantDetailScreenState();
}

class _ApplicantDetailScreenState extends ConsumerState<ApplicantDetailScreen> {
  String? _busy;

  Future<void> _decide(Application a, String action) async {
    String? reason;
    if (action == 'reject') {
      reason = await _askReason(context);
      if (reason == null) return;
    }
    setState(() => _busy = action);
    try {
      await ref.read(brandApplicationsRepositoryProvider).decide(a.id, action, reason: reason?.isEmpty ?? true ? null : reason);
      ref.invalidate(brandApplicationProvider(a.id));
      ref.invalidate(brandApplicationsProvider);
      ref.invalidate(brandCampaignProvider(a.campaign.id));
      if (mounted) {
        showSnack(context, switch (action) {
          'shortlist' => 'Creator shortlisted',
          'approve' => 'Approved',
          _ => 'Application rejected',
        });
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _block(CreatorPublic c) async {
    final ok = await showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => VelvetSheet(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Block ${c.name}?', style: Theme.of(ctx).textTheme.headlineSmall),
            const SizedBox(height: 8),
            Text(
              'They won’t be able to apply to your future campaigns. You can unblock them in Settings.',
              style: TextStyle(color: ctx.velvet.onSurfaceVariant),
            ),
            const SizedBox(height: 16),
            PillButton(
              key: const ValueKey('confirm-block'),
              label: 'Block creator',
              foreground: ctx.velvet.live,
              trailingIcon: LucideIcons.ban,
              onPressed: () => Navigator.pop(ctx, true),
            ),
            const SizedBox(height: 8),
            PillButton(label: 'Cancel', secondary: true, trailingIcon: LucideIcons.chevronLeft, onPressed: () => Navigator.pop(ctx, false)),
          ],
        ),
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await ref.read(publicCreatorRepositoryProvider).blockCreator(c.id);
      if (mounted) showSnack(context, 'Creator blocked');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(brandApplicationProvider(widget.applicationId));
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Applicant',
        actions: [
          CircleIconButton(icon: LucideIcons.images, tooltip: 'Content drafts', onPressed: () => context.push(Routes.drafts(widget.applicationId))),
          if (value.value?.creator != null)
            CircleIconButton(
              key: const ValueKey('block-creator'),
              icon: LucideIcons.ban,
              tooltip: 'Block creator',
              onPressed: () => _block(value.value!.creator!),
            ),
          CircleIconButton(icon: LucideIcons.flag, tooltip: 'Report', onPressed: () => _reportMenu(context, value.value)),
        ],
      ),
      body: AsyncView<Application>(
        value: value,
        onRetry: () => ref.invalidate(brandApplicationProvider(widget.applicationId)),
        builder: (a) => _Body(app: a),
      ),
      bottomNavigationBar: value.value == null ? null : _actions(value.value!),
    );
  }

  Widget? _actions(Application a) {
    final canShortlist = const {'applied', 'under_review'}.contains(a.status);
    final canApprove = const {'applied', 'under_review', 'shortlisted', 'content_submitted'}.contains(a.status);
    final canReject = const {'applied', 'under_review', 'shortlisted', 'content_submitted'}.contains(a.status);
    if (!canShortlist && !canApprove && !canReject) return null;
    final b = context.velvet;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (canShortlist)
              PillButton(
                label: 'Shortlist',
                trailingIcon: LucideIcons.star,
                loading: _busy == 'shortlist',
                onPressed: _busy == null ? () => _decide(a, 'shortlist') : null,
              )
            else if (canApprove)
              PillButton(
                label: a.status == 'content_submitted' ? 'Approve content' : 'Approve',
                trailingIcon: LucideIcons.check,
                loading: _busy == 'approve',
                onPressed: _busy == null ? () => _decide(a, 'approve') : null,
              ),
            const SizedBox(height: 8),
            Row(
              children: [
                if (canShortlist && canApprove)
                  Expanded(
                    child: PillButton(
                      label: 'Approve',
                      secondary: true,
                      trailingIcon: LucideIcons.check,
                      loading: _busy == 'approve',
                      onPressed: _busy == null ? () => _decide(a, 'approve') : null,
                    ),
                  ),
                if (canShortlist && canApprove && canReject) const SizedBox(width: 8),
                if (canReject)
                  Expanded(
                    child: PillButton(
                      label: 'Reject',
                      secondary: true,
                      foreground: b.live,
                      trailingIcon: LucideIcons.x,
                      loading: _busy == 'reject',
                      onPressed: _busy == null ? () => _decide(a, 'reject') : null,
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

Future<String?> _askReason(BuildContext context) {
  final c = TextEditingController();
  return showModalBottomSheet<String>(
    context: context,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (ctx) => VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Reject application', style: Theme.of(ctx).textTheme.headlineSmall),
          const SizedBox(height: 8),
          Text('Optionally tell the creator why. Keep it kind and specific.', style: TextStyle(color: ctx.velvet.onSurfaceVariant)),
          const SizedBox(height: 16),
          PillInput(controller: c, hint: 'Reason (optional)', maxLines: 3),
          const SizedBox(height: 16),
          PillButton(label: 'Reject', trailingIcon: LucideIcons.x, onPressed: () => Navigator.pop(ctx, c.text.trim())),
          const SizedBox(height: 8),
          PillButton(label: 'Cancel', secondary: true, trailingIcon: LucideIcons.chevronLeft, onPressed: () => Navigator.pop(ctx)),
        ],
      ),
    ),
  );
}

Future<void> _reportMenu(BuildContext context, Application? a) async {
  if (a == null) return;
  final target = await showModalBottomSheet<String>(
    context: context,
    backgroundColor: Colors.transparent,
    builder: (ctx) => VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
            key: const ValueKey('report-creator'),
            leading: const Icon(LucideIcons.user),
            title: const Text('Report creator'),
            onTap: () => Navigator.of(ctx).pop('creator'),
          ),
          if (a.liveLink != null)
            ListTile(
              key: const ValueKey('report-content'),
              leading: const Icon(LucideIcons.image),
              title: const Text('Report submitted content'),
              onTap: () => Navigator.of(ctx).pop('content'),
            ),
        ],
      ),
    ),
  );
  if (target == null || !context.mounted) return;
  final name = a.creator?.name ?? 'this creator';
  await showReportSheet(
    context,
    targetType: target,
    targetId: target == 'creator' ? (a.creator?.id ?? a.id) : a.id,
    targetName: target == 'creator' ? name : 'content by $name',
  );
}

class _Body extends ConsumerWidget {
  final Application app;
  const _Body({required this.app});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final c = app.creator;
    final m = app.metrics;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
      children: [
        if (app.status == 'completed')
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: RateCollabCard(applicationId: app.id, side: 'brand'),
          ),
        GlassCard(
          padding: EdgeInsets.zero,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                height: 140,
                width: double.infinity,
                child: VelvetImage(
                  url: c?.coverUrl,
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
                          url: c?.avatarUrl,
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
                                    child: Text(
                                      c?.name ?? 'Creator',
                                      style: tt.headlineSmall,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  if (c?.premium ?? false)
                                    Padding(
                                      padding: const EdgeInsets.only(left: 6),
                                      child: Tooltip(
                                        message: 'Premium creator',
                                        child: Icon(LucideIcons.crown, size: 18, color: b.warning, semanticLabel: 'Premium creator'),
                                      ),
                                    ),
                                ],
                              ),
                              Text(c?.handle ?? '', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Flexible(
                          child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerRight, child: StatusChip(status: app.status)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    if (c != null) ...[
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          GlassBadge(key: const ValueKey('tier-badge'), label: creatorTierLabel(c.tier), icon: LucideIcons.layers),
                          if (c.premium) GlassBadge(label: 'Premium creator', icon: LucideIcons.crown, color: b.warning),
                          if (c.category.isNotEmpty) StatPill(icon: LucideIcons.tag, label: c.category),
                          if (c.languages.isNotEmpty) StatPill(icon: LucideIcons.languages, label: c.languages.join(', ')),
                        ],
                      ),
                      const SizedBox(height: 8),
                    ],
                    if (c != null)
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          StatPill(icon: LucideIcons.users, label: formatCount(c.followers)),
                          StatPill(icon: LucideIcons.heart, label: '${c.engagementRate.toStringAsFixed(1)}%'),
                          StatPill(icon: LucideIcons.eye, label: formatCount(c.avgViews)),
                          StatPill(icon: LucideIcons.mapPin, label: c.city),
                          StatPill(icon: LucideIcons.clock, label: '${c.yearsExperience} yrs'),
                          TrustBadge(score: c.trustScore),
                        ],
                      ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: b.chip, borderRadius: BorderRadius.circular(18)),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(LucideIcons.lock, size: 16, color: b.onSurfaceVariant),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('Contact info is protected', style: tt.titleSmall),
                                const SizedBox(height: 2),
                                Text(
                                  'Velvet Pitch never shares creator email or phone. Coordinate through Velvet Pitch.',
                                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (c != null && c.handle.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      PillButton(
                        key: const ValueKey('view-full-profile'),
                        label: 'View full profile',
                        secondary: true,
                        trailingIcon: LucideIcons.userRound,
                        onPressed: () => context.push(Routes.creatorPublic(c.handle)),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
        if (c != null) ...[const SizedBox(height: 12), AudienceQualityCard(creatorId: c.id)],
        const SizedBox(height: 12),
        GlassCard(
          blur: false,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Applied to', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
              const SizedBox(height: 4),
              Text(app.campaign.title, style: tt.titleLarge),
              const SizedBox(height: 4),
              Text('${fmtDate(app.appliedAt)} · ${app.creditCost} credits', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
              if (app.note != null && app.note!.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text('“${app.note}”', style: tt.bodyLarge?.copyWith(fontStyle: FontStyle.italic)),
              ],
              if (app.reason != null) ...[
                const SizedBox(height: 12),
                Text('Reason: ${app.reason}', style: tt.bodyMedium?.copyWith(color: b.live)),
              ],
            ],
          ),
        ),
        if (app.liveLink != null || m != null) ...[
          const SectionHeader(title: 'Post performance'),
          GlassCard(
            blur: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (m?.capturedAt != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Text('Updated ${fmtDate(m!.capturedAt)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                  ),
                if (m != null)
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      StatPill(icon: LucideIcons.eye, label: formatCount(m.views)),
                      StatPill(icon: LucideIcons.heart, label: formatCount(m.likes)),
                      StatPill(icon: LucideIcons.messageCircle, label: formatCount(m.comments)),
                      if (m.shares != null) StatPill(icon: LucideIcons.share2, label: formatCount(m.shares!)),
                      if (m.saves != null) StatPill(icon: LucideIcons.bookmark, label: formatCount(m.saves!)),
                      StatPill(icon: LucideIcons.zap, label: '${m.engagementRate.toStringAsFixed(1)}%'),
                    ],
                  ),
                if (app.liveLink != null) ...[
                  const SizedBox(height: 12),
                  PillButton(
                    label: 'Open post',
                    secondary: true,
                    trailingIcon: LucideIcons.externalLink,
                    onPressed: () => openExternal(context, app.liveLink!),
                  ),
                ],
              ],
            ),
          ),
        ],
        if (app.payout != null) ...[
          const SectionHeader(title: 'Payout'),
          GlassCard(
            key: const ValueKey('payout-card'),
            blur: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(formatPaise(app.payout!.amountPaise), style: tt.headlineSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                    ),
                    const SizedBox(width: 8),
                    Flexible(
                      child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerRight, child: StatusChip(status: app.payout!.status)),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  app.payout!.paidAt != null
                      ? 'Paid ${fmtDate(app.payout!.paidAt)}${app.payout!.utr != null ? ' · UTR ${app.payout!.utr}' : ''}'
                      : app.payout!.expectedAt != null
                      ? 'Expected ${fmtDate(app.payout!.expectedAt)}'
                      : 'Scheduled after content verification',
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
              ],
            ),
          ),
        ],
        if ((c?.portfolio ?? const []).isNotEmpty) ...[
          const SectionHeader(title: 'Portfolio'),
          SizedBox(
            height: 180,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: c!.portfolio!.length,
              separatorBuilder: (_, __) => const SizedBox(width: 10),
              itemBuilder: (_, i) {
                final p = c.portfolio![i];
                return GestureDetector(
                  onTap: p.link.isEmpty ? null : () => openExternal(context, p.link),
                  child: SizedBox(
                    width: 140,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        VelvetImage(url: p.coverUrl, fallback: AppImages.emptyPortfolio, borderRadius: BorderRadius.circular(24)),
                        if (p.views != null)
                          Positioned(
                            left: 8,
                            bottom: 8,
                            child: StatPill(icon: LucideIcons.eye, label: formatCount(p.views!), onMedia: true),
                          ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
        if (app.timeline.isNotEmpty) ...[
          const SectionHeader(title: 'Timeline'),
          GlassCard(
            blur: false,
            child: Column(
              children: [
                for (final (i, e) in app.timeline.indexed)
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Column(
                        children: [
                          Container(
                            width: 12,
                            height: 12,
                            decoration: BoxDecoration(color: i == app.timeline.length - 1 ? b.accent : b.chip, shape: BoxShape.circle),
                          ),
                          if (i != app.timeline.length - 1) Container(width: 2, height: 30, color: b.chip),
                        ],
                      ),
                      const SizedBox(width: 12),
                      Expanded(child: Text(e.event, style: tt.bodyLarge)),
                      Text(fmtDay(e.at), style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    ],
                  ),
              ],
            ),
          ),
        ],
        if (c != null && c.id.isNotEmpty) ...[
          const SectionHeader(title: 'Reviews from brands'),
          Builder(
            builder: (context) {
              final reviews = ref.watch(creatorReviewsProvider(c.id));
              final list = reviews.value ?? const <Review>[];
              if (reviews.isLoading && list.isEmpty) return const ShimmerSkeleton(height: 120);
              if (list.isEmpty) {
                return Text('No reviews yet.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant));
              }
              return Column(
                key: const ValueKey('creator-reviews'),
                children: [
                  RatingSummary(reviews: list),
                  for (final r in list) Padding(padding: const EdgeInsets.only(top: 10), child: ReviewTile(review: r)),
                ],
              );
            },
          ),
        ],
      ],
    );
  }
}
