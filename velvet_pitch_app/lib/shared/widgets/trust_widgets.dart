import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import 'common.dart';
import 'page_avatar.dart';
import 'velvet/velvet.dart';

class StarRow extends StatelessWidget {
  final double value;
  final double size;
  const StarRow({super.key, required this.value, this.size = 14});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return Semantics(
      label: '${value.toStringAsFixed(1)} out of 5 stars',
      child: ExcludeSemantics(
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 1; i <= 5; i++)
              Icon(
                value >= i - 0.25 ? Icons.star_rounded : (value >= i - 0.75 ? Icons.star_half_rounded : Icons.star_outline_rounded),
                size: size,
                color: b.warning,
              ),
          ],
        ),
      ),
    );
  }
}

class StarInput extends StatelessWidget {
  final String label;
  final int value;
  final ValueChanged<int> onChanged;
  const StarInput({super.key, required this.label, required this.value, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return Row(
      children: [
        Expanded(child: Text(label, style: tt.bodyLarge)),
        for (var i = 1; i <= 5; i++)
          Semantics(
            button: true,
            selected: value == i,
            label: '$label $i star${i == 1 ? '' : 's'}',
            child: Pressable(
              onTap: () => onChanged(i),
              circle: true,
              child: SizedBox(
                width: 36,
                height: 36,
                child: Center(
                  child: AnimatedScale(
                    scale: value >= i ? 1.12 : 1,
                    duration: VelvetMotion.reduce(context) ? Duration.zero : VelvetMotion.enterSmall,
                    curve: VelvetCurves.springBouncy,
                    child: Icon(
                      value >= i ? Icons.star_rounded : Icons.star_outline_rounded,
                      color: value >= i ? b.warning : b.onSurfaceVariant,
                      size: 28,
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class TierBadge extends StatelessWidget {
  final String? tier;
  final bool compact;
  const TierBadge({super.key, required this.tier, this.compact = false});

  static IconData iconFor(String? tier) => switch (tier) {
    'trusted' => LucideIcons.shieldCheck,
    'top_brand' => LucideIcons.crown,
    'pro' => LucideIcons.gem,
    'rising' => LucideIcons.sparkles,
    _ => LucideIcons.badgeCheck,
  };

  @override
  Widget build(BuildContext context) {
    if (tier == null) return const SizedBox.shrink();
    final b = context.velvet;
    final gold = tier == 'top_brand' || tier == 'pro';
    if (compact) {
      return Tooltip(
        message: tierLabel(tier),
        child: Icon(iconFor(tier), size: 15, color: gold ? b.warning : b.info, semanticLabel: tierLabel(tier)),
      );
    }
    return GlassBadge(label: tierLabel(tier), icon: iconFor(tier), rose: !gold, color: gold ? b.warning : null);
  }
}

class RatingSummary extends StatelessWidget {
  final RatingAggregate? aggregate;
  final List<Review> reviews;
  const RatingSummary({super.key, this.aggregate, this.reviews = const []});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final avg = aggregate?.average ?? (reviews.isEmpty ? null : reviews.map((r) => r.overall).reduce((a, c) => a + c) / reviews.length);
    final count = aggregate?.count ?? reviews.length;
    final hist = List<int>.filled(5, 0);
    for (final r in reviews) {
      hist[(r.overall.round().clamp(1, 5)) - 1]++;
    }
    final keys = reviews.isEmpty ? const <(String, String)>[] : ReviewKeys.forDirection(reviews.first.direction);
    double crit(String k) {
      final v = reviews.map((r) => r.scores[k]).whereType<int>();
      return v.isEmpty ? 0 : v.reduce((a, c) => a + c) / v.length;
    }

    return GlassCard(
      key: const ValueKey('rating-summary'),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  CountUpText(avg == null ? '–' : avg.toStringAsFixed(1), style: tt.displaySmall),
                  StarRow(value: avg ?? 0, size: 16),
                  const SizedBox(height: 4),
                  Text('$count rating${count == 1 ? '' : 's'}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                ],
              ),
              const SizedBox(width: 20),
              Expanded(
                child: Column(
                  children: [
                    for (var s = 5; s >= 1; s--)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 2),
                        child: Row(
                          children: [
                            SizedBox(width: 14, child: Text('$s', style: tt.bodySmall)),
                            Icon(Icons.star_rounded, size: 12, color: b.warning),
                            const SizedBox(width: 6),
                            Expanded(child: AnimatedProgress(value: reviews.isEmpty ? 0 : hist[s - 1] / reviews.length, minHeight: 6)),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
          if (keys.isNotEmpty) ...[
            const SizedBox(height: 12),
            for (final k in keys)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(
                  children: [
                    Expanded(child: Text(k.$2, style: tt.bodyMedium)),
                    StarRow(value: crit(k.$1)),
                    const SizedBox(width: 6),
                    SizedBox(width: 28, child: Text(crit(k.$1).toStringAsFixed(1), style: tt.labelMedium)),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class ReviewTile extends ConsumerStatefulWidget {
  final Review review;
  final bool canReply;
  final VoidCallback? onReplied;
  const ReviewTile({super.key, required this.review, this.canReply = false, this.onReplied});

  @override
  ConsumerState<ReviewTile> createState() => _ReviewTileState();
}

class _ReviewTileState extends ConsumerState<ReviewTile> {
  String? _reply;

  Future<void> _replyNow() async {
    final text = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const _TextSheet(title: 'Reply publicly', hint: 'Say thanks or add context', maxLength: 500, action: 'Post reply'),
    );
    if (text == null || text.trim().isEmpty || !mounted) return;
    try {
      await ref.read(trustRepositoryProvider).reply(widget.review.id, text.trim());
      if (!mounted) return;
      setState(() => _reply = text.trim());
      widget.onReplied?.call();
      showSuccess(context, 'Reply posted');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.review;
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final reply = _reply ?? r.replyText;
    return GlassCard(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              PageAvatar(url: r.reviewerAvatar, name: r.reviewerName, radius: 16),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(r.reviewerName, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                    Text(
                      [if (r.campaignTitle.isNotEmpty) r.campaignTitle, fmtAgo(r.createdAt)].join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
              StarRow(value: r.overall),
              CircleIconButton(
                icon: LucideIcons.flag,
                size: 36,
                iconSize: 14,
                tooltip: 'Report review',
                onPressed: () => showReportSheet(context, targetType: 'review', targetId: r.id, targetName: 'this review'),
              ),
            ],
          ),
          if (r.flagged == 'reciprocal') ...[const SizedBox(height: 6), const GlassBadge(label: 'Under review', icon: LucideIcons.eye)],
          if (r.text != null && r.text!.isNotEmpty) ...[const SizedBox(height: 8), Text(r.text!, style: tt.bodyMedium)],
          AnimatedSize(
            duration: VelvetMotion.enterSmall,
            curve: VelvetMotion.enter,
            child: reply != null
                ? Container(
                    margin: const EdgeInsets.only(top: 10),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: b.primary.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(16)),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(LucideIcons.cornerDownRight, size: 14, color: b.primary),
                        const SizedBox(width: 6),
                        Expanded(child: Text(reply, style: tt.bodySmall)),
                      ],
                    ),
                  )
                : widget.canReply
                ? Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton.icon(onPressed: _replyNow, icon: const Icon(LucideIcons.reply, size: 16), label: const Text('Reply')),
                  )
                : const SizedBox(width: double.infinity),
          ),
        ],
      ),
    );
  }
}

class _TextSheet extends StatefulWidget {
  final String title;
  final String hint;
  final int maxLength;
  final String action;
  const _TextSheet({required this.title, required this.hint, required this.maxLength, required this.action});

  @override
  State<_TextSheet> createState() => _TextSheetState();
}

class _TextSheetState extends State<_TextSheet> {
  final _c = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => VelvetSheet(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(widget.title, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 12),
        PillInput(controller: _c, hint: widget.hint, maxLines: 4, maxLength: widget.maxLength, errorText: _error),
        const SizedBox(height: 12),
        PillButton(
          label: widget.action,
          trailingIcon: LucideIcons.send,
          onPressed: () {
            if (_c.text.trim().isEmpty) {
              setState(() => _error = 'Write something first');
              return;
            }
            Navigator.of(context).pop(_c.text);
          },
        ),
      ],
    ),
  );
}

Future<void> showReportSheet(BuildContext context, {required String targetType, required String targetId, required String targetName}) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => ReportSheet(targetType: targetType, targetId: targetId, targetName: targetName),
    );

class ReportSheet extends ConsumerStatefulWidget {
  final String targetType;
  final String targetId;
  final String targetName;
  const ReportSheet({super.key, required this.targetType, required this.targetId, required this.targetName});

  @override
  ConsumerState<ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends ConsumerState<ReportSheet> {
  final _details = TextEditingController();
  String? _reason;
  bool _busy = false;
  ReportReceipt? _done;

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_reason == null || _busy) return;
    setState(() => _busy = true);
    try {
      final r = await ref
          .read(trustRepositoryProvider)
          .report(
            targetType: widget.targetType,
            targetId: widget.targetId,
            reason: _reason!,
            details: _details.text.trim().isEmpty ? null : _details.text.trim(),
          );
      if (mounted) setState(() => _done = r);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return VelvetSheet(
      child: AnimatedSwitcher(
        duration: VelvetMotion.reduce(context) ? VelvetMotion.reduced : VelvetMotion.enterLarge,
        child: _done != null
            ? Column(
                key: const ValueKey('report-done'),
                mainAxisSize: MainAxisSize.min,
                children: [
                  const SizedBox(height: 8),
                  PopIn(child: DrawCheck(size: 72, color: b.success)),
                  const SizedBox(height: 12),
                  Text('Thanks for telling us', style: tt.titleLarge),
                  const SizedBox(height: 6),
                  Text(
                    'Our team will review it${_done!.dueAt == null ? '' : ' by ${fmtDate(_done!.dueAt)}'}. We will let you know the outcome.',
                    textAlign: TextAlign.center,
                    style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
                  ),
                  const SizedBox(height: 16),
                  PillButton(label: 'Done', trailingIcon: LucideIcons.check, onPressed: () => Navigator.of(context).pop()),
                ],
              )
            : Column(
                key: const ValueKey('report-form'),
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Report ${widget.targetName}', style: tt.titleLarge, maxLines: 2, overflow: TextOverflow.ellipsis),
                  const SizedBox(height: 4),
                  Text('Reports are private. Pick the closest reason.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                  const SizedBox(height: 8),
                  ConstrainedBox(
                    constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.42),
                    child: SingleChildScrollView(
                      child: Column(
                        children: [
                          for (final r in ReportReasons.all)
                            Pressable(
                              key: ValueKey('reason-${r.$1}'),
                              onTap: () => setState(() => _reason = r.$1),
                              borderRadius: BorderRadius.circular(16),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
                                child: Row(
                                  children: [
                                    GlassRadio(selected: _reason == r.$1, onTap: () => setState(() => _reason = r.$1)),
                                    const SizedBox(width: 12),
                                    Expanded(child: Text(r.$2, style: tt.bodyLarge)),
                                  ],
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  PillInput(controller: _details, hint: 'Add details (optional)', maxLines: 3, maxLength: 2000),
                  const SizedBox(height: 12),
                  PillButton(
                    key: const ValueKey('report-submit'),
                    label: 'Send report',
                    trailingIcon: LucideIcons.flag,
                    loading: _busy,
                    onPressed: _reason == null ? null : _submit,
                  ),
                ],
              ),
      ),
    );
  }
}

class PathToVerifiedCard extends ConsumerStatefulWidget {
  final String side;
  const PathToVerifiedCard({super.key, required this.side});

  @override
  ConsumerState<PathToVerifiedCard> createState() => _PathToVerifiedCardState();
}

class _PathToVerifiedCardState extends ConsumerState<PathToVerifiedCard> {
  bool _busy = false;

  Future<void> _evaluate() async {
    setState(() => _busy = true);
    try {
      await ref.read(trustRepositoryProvider).evaluate(side: widget.side);
      ref.invalidate(verificationProvider(widget.side));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(verificationProvider(widget.side));
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    if (!async.hasValue) {
      return async.hasError
          ? const SizedBox.shrink()
          : const Padding(padding: EdgeInsets.symmetric(horizontal: 20), child: ShimmerSkeleton(height: 160));
    }
    final v = async.requireValue;
    final next = v.next;
    return GlassCard(
      key: const ValueKey('path-to-verified'),
      margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              GlassIconWell(icon: TierBadge.iconFor(v.nextTier ?? v.currentTier), color: b.primary),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(next == null ? 'You are at the top tier' : 'Path to ${tierLabel(v.nextTier)}', style: tt.titleMedium),
                    Text(
                      v.currentTier == null ? 'Not verified yet' : 'Current: ${tierLabel(v.currentTier)}',
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
              if (v.currentTier != null) TierBadge(tier: v.currentTier, compact: true),
            ],
          ),
          if (v.pendingTier != null) ...[
            const SizedBox(height: 10),
            GlassBadge(label: '${tierLabel(v.pendingTier)} awaiting review', icon: LucideIcons.hourglass, rose: true),
          ],
          if (next != null) ...[
            const SizedBox(height: 12),
            AnimatedProgress(value: next.criteria.isEmpty ? 0 : next.metCount / next.criteria.length, minHeight: 8),
            const SizedBox(height: 6),
            Text('${next.metCount} of ${next.criteria.length} done', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
            const SizedBox(height: 8),
            for (var i = 0; i < next.criteria.length; i++)
              StaggerIn(
                index: i,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Row(
                    children: [
                      next.criteria[i].met
                          ? DrawCheck(size: 20, color: b.success)
                          : Icon(LucideIcons.circle, size: 18, color: b.onSurfaceVariant),
                      const SizedBox(width: 10),
                      Expanded(child: Text(next.criteria[i].label, style: tt.bodyMedium)),
                      Text(
                        _fmt(next.criteria[i]),
                        style: tt.labelMedium?.copyWith(color: next.criteria[i].met ? b.success : b.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
              ),
          ],
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(
              onPressed: _busy ? null : _evaluate,
              icon: _busy ? const LoadingDots(size: 5) : const Icon(LucideIcons.refreshCw, size: 16),
              label: const Text('Re-check now'),
            ),
          ),
        ],
      ),
    );
  }

  String _fmt(TierCriterion c) {
    if (c.required is bool) return c.met ? 'Done' : 'Needed';
    String n(Object? v) => v is double ? v.toStringAsFixed(v % 1 == 0 ? 0 : 1) : '${v ?? 0}';
    return '${n(c.actual)} / ${n(c.required)}';
  }
}

class EnforcementBanner extends ConsumerWidget {
  const EnforcementBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final e = ref.watch(accountRestrictionProvider);
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return AnimatedSwitcher(
      duration: VelvetMotion.enterLarge,
      transitionBuilder: (c, a) => SizeTransition(
        sizeFactor: a,
        child: FadeTransition(opacity: a, child: c),
      ),
      child: e == null
          ? const SizedBox.shrink()
          : Padding(
              key: const ValueKey('enforcement-banner'),
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
              child: GlassCard(
                color: b.live.withValues(alpha: 0.12),
                padding: const EdgeInsets.all(12),
                onTap: () => context.push(Routes.accountStatus),
                child: Row(
                  children: [
                    Icon(e.isTermination ? LucideIcons.ban : LucideIcons.pauseCircle, color: b.live),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${e.targetType == 'page' ? 'Page' : 'Account'} ${e.isTermination ? 'terminated' : 'suspended'}',
                            style: tt.titleSmall?.copyWith(color: b.live),
                          ),
                          Text(
                            e.appeal != null
                                ? 'Appeal under review'
                                : (e.canAppeal ? 'Some features are limited. Tap to appeal.' : 'Some features are limited.'),
                            style: tt.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    Icon(LucideIcons.chevronRight, color: b.live),
                  ],
                ),
              ),
            ),
    );
  }
}

Future<bool> guardLimited(BuildContext context, WidgetRef ref) async {
  if (!ref.read(isAccountLimitedProvider)) return true;
  await showModalBottomSheet<void>(
    context: context,
    backgroundColor: Colors.transparent,
    builder: (ctx) => VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const EmptyState(
            icon: LucideIcons.lock,
            title: 'This is limited for now',
            subtitle: 'Your account is under an enforcement action. You can still view things and appeal.',
          ),
          PillButton(
            label: 'View status and appeal',
            trailingIcon: LucideIcons.arrowRight,
            onPressed: () {
              Navigator.of(ctx).pop();
              context.push(Routes.accountStatus);
            },
          ),
        ],
      ),
    ),
  );
  return false;
}

class RateCollabCard extends ConsumerStatefulWidget {
  final String applicationId;
  final String side;
  const RateCollabCard({super.key, required this.applicationId, required this.side});

  @override
  ConsumerState<RateCollabCard> createState() => _RateCollabCardState();
}

class _RateCollabCardState extends ConsumerState<RateCollabCard> {
  final _text = TextEditingController();
  final Map<String, int> _scores = {};
  bool _busy = false;

  ReviewKey get _key => (applicationId: widget.applicationId, side: widget.side);
  List<(String, String)> get _keys => widget.side == 'creator' ? ReviewKeys.creatorToBrand : ReviewKeys.brandToCreator;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_scores.length < _keys.length || _busy) return;
    setState(() => _busy = true);
    try {
      await ref
          .read(trustRepositoryProvider)
          .submitReview(
            widget.applicationId,
            side: widget.side,
            scores: _scores,
            text: _text.text.trim().isEmpty ? null : _text.text.trim(),
          );
      ref.invalidate(reviewStateProvider(_key));
      if (mounted) showSuccess(context, 'Rating sealed');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(reviewStateProvider(_key));
    if (!async.hasValue) return async.hasError ? const SizedBox.shrink() : const ShimmerSkeleton(height: 120);
    final s = async.requireValue;
    if (!s.eligible && s.mine == null) return const SizedBox.shrink();
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final counterpart = widget.side == 'creator' ? 'the brand' : 'the creator';
    Widget body;
    if (s.mine == null) {
      body = Column(
        key: const ValueKey('rate-form'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Rate this collab', style: tt.titleMedium),
          Text('Ratings stay sealed until you both rate, or 14 days pass.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
          const SizedBox(height: 8),
          for (final k in _keys) StarInput(label: k.$2, value: _scores[k.$1] ?? 0, onChanged: (v) => setState(() => _scores[k.$1] = v)),
          const SizedBox(height: 8),
          PillInput(controller: _text, hint: 'Share a few words (optional)', maxLines: 3, maxLength: 1000),
          const SizedBox(height: 10),
          PillButton(
            key: const ValueKey('rate-submit'),
            label: 'Seal my rating',
            trailingIcon: LucideIcons.mailCheck,
            loading: _busy,
            onPressed: _scores.length < _keys.length ? null : _submit,
          ),
        ],
      );
    } else if (s.waiting) {
      body = Column(
        key: const ValueKey('rate-waiting'),
        children: [
          PopIn(
            child: GlassIconWell(icon: LucideIcons.mailCheck, color: b.primary, size: 72, iconSize: 32),
          ),
          const SizedBox(height: 10),
          Text('Your rating is sealed', style: tt.titleMedium),
          const SizedBox(height: 4),
          Text(
            s.theirsSubmitted ? 'Both sides rated. Revealing soon.' : 'Waiting for $counterpart to rate. Both reviews unlock together.',
            textAlign: TextAlign.center,
            style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
          ),
          const SizedBox(height: 8),
          StarRow(value: s.mine!.overall, size: 18),
        ],
      );
    } else {
      body = Column(
        key: const ValueKey('rate-revealed'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Ratings revealed', style: tt.titleMedium),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: Text('You gave', style: tt.bodyMedium)),
              StarRow(value: s.mine!.overall),
            ],
          ),
          if (s.theirs != null) ...[
            const SizedBox(height: 6),
            Row(
              children: [
                Expanded(child: Text('You received', style: tt.bodyMedium)),
                StarRow(value: s.theirs!.overall),
              ],
            ),
            if (s.theirs!.text != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text('"${s.theirs!.text!}"', style: tt.bodyMedium),
              ),
          ],
        ],
      );
    }
    return GlassCard(
      key: const ValueKey('rate-collab'),
      padding: const EdgeInsets.all(16),
      child: AnimatedSwitcher(duration: VelvetMotion.enterLarge, child: body),
    );
  }
}
