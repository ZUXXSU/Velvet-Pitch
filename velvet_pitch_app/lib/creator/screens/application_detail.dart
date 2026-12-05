import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/trust_widgets.dart';

class ApplicationDetailScreen extends ConsumerStatefulWidget {
  final String applicationId;
  const ApplicationDetailScreen({super.key, required this.applicationId});
  @override
  ConsumerState<ApplicationDetailScreen> createState() => _ApplicationDetailScreenState();
}

class _ApplicationDetailScreenState extends ConsumerState<ApplicationDetailScreen> {
  bool _withdrawing = false;

  String get _id => widget.applicationId;

  void _confirmWithdraw() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => ConfirmSheet(
        title: 'Withdraw application?',
        body: "The brand will no longer see your application. This can't be undone.",
        confirmLabel: 'Withdraw',
        onConfirm: _withdraw,
      ),
    );
  }

  Future<void> _withdraw() async {
    if (_withdrawing) return;
    setState(() => _withdrawing = true);
    try {
      await ref.read(applicationsRepositoryProvider).withdraw(_id);
      ref.invalidate(creatorApplicationsProvider);
      ref.invalidate(creatorApplicationProvider(_id));
      ref.invalidate(creditsProvider);
      if (mounted) showSnack(context, 'Application withdrawn');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _withdrawing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = ref.watch(creatorApplicationProvider(_id));
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Application'),
      body: AsyncView<Application>(
        value: app,
        onRetry: () => ref.invalidate(creatorApplicationProvider(_id)),
        builder: (a) => GlassRefresh(
          onRefresh: () async {
            ref.invalidate(creatorApplicationProvider(_id));
            try {
              await ref.read(creatorApplicationProvider(_id).future);
            } catch (_) {}
          },
          child: _body(context, a),
        ),
      ),
    );
  }

  Widget _body(BuildContext context, Application a) {
    final b = context.velvet;
    final t = context.tokens;
    final tt = Theme.of(context).textTheme;
    final c = a.campaign;
    final m = a.metrics;
    final p = a.payout;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
      children: [
        if (a.status == 'completed')
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: RateCollabCard(applicationId: a.id, side: 'creator'),
          ),
        GlassCard(
          onTap: () => context.push(Routes.creatorCampaign(c.id)),
          child: Row(
            children: [
              VelvetImage(
                url: c.coverUrl,
                fallback: AppImages.coverCategory(c.category),
                width: 72,
                height: 72,
                borderRadius: BorderRadius.circular(20),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(c.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.titleLarge?.copyWith(fontSize: 17)),
                    const SizedBox(height: 4),
                    Text(c.brand.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    const SizedBox(height: 8),
                    StatusChip(status: a.status),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: StatTile(icon: LucideIcons.calendar, label: 'Applied', value: fmtDay(a.appliedAt)),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: StatTile(icon: LucideIcons.sparkles, label: 'Credits', value: '${a.creditCost}'),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: StatTile(icon: LucideIcons.indianRupee, label: 'Value', value: formatPaise(c.valuePaise)),
            ),
          ],
        ),
        if (a.reason != null && a.reason!.trim().isNotEmpty) ...[
          const SectionHeader(title: 'Reason'),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: t.danger.container, borderRadius: BorderRadius.circular(24)),
            child: Text(a.reason!, style: TextStyle(color: t.danger.onContainer)),
          ),
        ],
        if (a.note != null && a.note!.trim().isNotEmpty) ...[
          const SectionHeader(title: 'Your note'),
          GlassCard(child: Text(a.note!, style: tt.bodyLarge)),
        ],
        if (a.timeline.isNotEmpty) ...[
          const SectionHeader(title: 'Timeline'),
          GlassCard(
            child: Column(
              children: [for (var i = 0; i < a.timeline.length; i++) _step(context, a.timeline[i], i == a.timeline.length - 1)],
            ),
          ),
        ],
        if (m != null) ...[
          const SectionHeader(title: 'Live metrics'),
          Row(
            children: [
              Expanded(
                child: StatTile(icon: LucideIcons.eye, label: 'Views', value: formatCount(m.views)),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: StatTile(icon: LucideIcons.heart, label: 'Likes', value: formatCount(m.likes)),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: StatTile(icon: LucideIcons.messageSquare, label: 'Comments', value: formatCount(m.comments)),
              ),
            ],
          ),
        ],
        if (p != null) ...[
          const SectionHeader(title: 'Payout'),
          GlassCard(
            child: Row(
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
                  child: Icon(LucideIcons.wallet, color: b.success),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(formatPaise(p.amountPaise), style: tt.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
                      Text(
                        p.paidAt != null
                            ? 'Paid ${fmtDate(p.paidAt)}${p.utr != null ? ' · UTR ${p.utr}' : ''}'
                            : 'Expected ${fmtDate(p.expectedAt)}',
                        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
                StatusChip(status: p.status),
              ],
            ),
          ),
        ],
        const SizedBox(height: 24),
        if (a.canSubmitContent || a.isTracking) ...[
          PillButton(label: 'Content drafts', secondary: true, trailingIcon: LucideIcons.images, onPressed: () => context.push(Routes.drafts(a.id))),
          const SizedBox(height: 10),
        ],
        if (a.canSubmitContent) ...[
          PillButton(
            label: a.status == 'content_submitted' ? 'Update content link' : 'Submit content link',
            trailingIcon: LucideIcons.link,
            onPressed: () => context.push(Routes.contentSubmit(a.id)),
          ),
          const SizedBox(height: 10),
        ],
        if (a.isTracking) ...[
          PillButton(
            label: 'View post tracking',
            trailingIcon: LucideIcons.trendingUp,
            onPressed: () => context.push(Routes.postTracking(a.id)),
          ),
          const SizedBox(height: 10),
        ],
        if (a.liveLink != null && a.liveLink!.isNotEmpty) ...[
          PillButton(
            label: 'Open live post',
            secondary: true,
            trailingIcon: LucideIcons.externalLink,
            onPressed: () => openExternal(context, a.liveLink!),
          ),
          const SizedBox(height: 10),
        ],
        if (a.canWithdraw)
          PillButton(
            label: 'Withdraw application',
            secondary: true,
            trailingIcon: LucideIcons.x,
            loading: _withdrawing,
            foreground: t.danger.color,
            onPressed: _confirmWithdraw,
          ),
      ],
    );
  }

  Widget _step(BuildContext c, TimelineEvent s, bool last) {
    final b = c.velvet;
    final tt = Theme.of(c).textTheme;
    final label = s.event.isEmpty ? s.event : s.event[0].toUpperCase() + s.event.substring(1).replaceAll('_', ' ');
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Column(
          children: [
            Container(
              width: 12,
              height: 12,
              margin: const EdgeInsets.only(top: 4),
              decoration: BoxDecoration(color: last ? b.accent : b.primary, shape: BoxShape.circle),
            ),
            if (!last) Container(width: 2, height: 36, color: b.outline),
          ],
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(bottom: last ? 0 : 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
                Text(
                  [fmtDate(s.at), if (s.actor != null && s.actor!.isNotEmpty) s.actor!].join(' · '),
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
