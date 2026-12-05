import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/async_view.dart';
import '../widgets/common.dart';
import '../widgets/page_avatar.dart';
import '../widgets/trust_widgets.dart';
import '../widgets/velvet/velvet.dart';
import 'store_widgets.dart';

enum RewardsTab { missions, leaderboard }

class RewardsScreen extends ConsumerStatefulWidget {
  final RewardsTab initialTab;
  const RewardsScreen({super.key, this.initialTab = RewardsTab.missions});
  @override
  ConsumerState<RewardsScreen> createState() => _RewardsScreenState();
}

class _RewardsScreenState extends ConsumerState<RewardsScreen> {
  late RewardsTab _tab = widget.initialTab;
  StreakStatus? _streak;
  bool _checking = false;
  String _period = '30d';
  String? _claiming;

  Future<void> _checkIn() async {
    setState(() => _checking = true);
    try {
      final s = await ref.read(storeRepositoryProvider).checkIn();
      ref.invalidate(walletProvider);
      if (!mounted) return;
      setState(() => _streak = s);
      if (s.todayReward > 0) {
        await celebrate(
          context,
          title: 'Day ${s.current} streak!',
          subtitle: 'Come back tomorrow to keep it glowing.',
          gems: s.todayReward,
        );
      } else {
        showSnack(context, 'Already checked in today');
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  Future<void> _claim(Achievement a) async {
    setState(() => _claiming = a.key);
    try {
      final gems = await ref.read(storeRepositoryProvider).claimAchievement(a.key);
      ref.invalidate(achievementsProvider);
      ref.invalidate(walletProvider);
      if (mounted) await celebrate(context, title: a.title, subtitle: 'Mission complete', gems: gems);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _claiming = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: widget.initialTab == RewardsTab.leaderboard ? 'Leaderboard' : 'Rewards',
        actions: [
          if (widget.initialTab != RewardsTab.leaderboard)
            CircleIconButton(
              key: const ValueKey('open-leaderboard'),
              icon: LucideIcons.trophy,
              tooltip: 'Leaderboard',
              onPressed: () => context.push(Routes.leaderboard),
            ),
          const Padding(padding: EdgeInsets.only(right: 4), child: GemBalancePill()),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(0, 8, 0, 32),
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: SegmentedPills<RewardsTab>(
              segments: const [(RewardsTab.missions, 'Streak & missions'), (RewardsTab.leaderboard, 'Leaderboard')],
              value: _tab,
              onChanged: (t) => setState(() => _tab = t),
            ),
          ),
          const SizedBox(height: 12),
          if (_tab == RewardsTab.missions) ...[
            StaggerIn(
              child: GlassCard(
                key: const ValueKey('streak-card'),
                margin: const EdgeInsets.symmetric(horizontal: 20),
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        SparkleBurst(
                          active: (_streak?.todayReward ?? 0) > 0,
                          color: b.warning,
                          child: Icon(LucideIcons.flame, size: 40, color: b.warning),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('Daily streak', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                              _streak == null
                                  ? Text('Check in to start', style: tt.titleLarge)
                                  : CountUpText('${_streak!.current} days', style: tt.headlineSmall),
                              if (_streak?.nextMilestone != null)
                                Text(
                                  'Next bonus at ${_streak!.nextMilestone} days',
                                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        for (final (d, g) in const [(3, 10), (7, 30), (14, 60), (30, 150)])
                          Expanded(
                            child: Column(
                              children: [
                                AnimatedContainer(
                                  duration: VelvetMotion.enterLarge,
                                  width: 34,
                                  height: 34,
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    gradient: (_streak?.current ?? 0) >= d ? LinearGradient(colors: [b.primary, b.accent]) : null,
                                    color: (_streak?.current ?? 0) >= d ? null : b.surfaceSolid.withValues(alpha: 0.6),
                                  ),
                                  child: Center(
                                    child: Text(
                                      '$d',
                                      style: tt.labelLarge?.copyWith(color: (_streak?.current ?? 0) >= d ? b.onPrimary : b.onSurface),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 4),
                                GemAmount(gems: g, iconSize: 11, style: tt.labelSmall),
                              ],
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    PillButton(
                      key: const ValueKey('check-in'),
                      label: 'Check in today',
                      trailingIcon: LucideIcons.sun,
                      loading: _checking,
                      onPressed: _checkIn,
                    ),
                  ],
                ),
              ),
            ),
            const Padding(
              padding: EdgeInsets.fromLTRB(4, 12, 4, 0),
              child: SectionHeader(title: 'Missions'),
            ),
            AsyncView<List<Achievement>>(
              value: ref.watch(achievementsProvider),
              onRetry: () => ref.invalidate(achievementsProvider),
              loading: const Padding(padding: EdgeInsets.all(20), child: ShimmerSkeleton(height: 220)),
              builder: (list) => Column(
                children: [
                  for (var i = 0; i < list.length; i++)
                    StaggerIn(
                      index: i,
                      child: GlassCard(
                        key: ValueKey('mission-${list[i].key}'),
                        margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 6),
                        padding: const EdgeInsets.all(14),
                        child: Row(
                          children: [
                            list[i].claimedAt != null
                                ? DrawCheck(size: 36, color: b.success)
                                : GlassIconWell(icon: list[i].completed ? LucideIcons.gift : LucideIcons.target, color: b.primary),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(list[i].title, style: tt.titleSmall),
                                  Text(list[i].description, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                                  const SizedBox(height: 6),
                                  AnimatedProgress(value: list[i].ratio, minHeight: 6),
                                ],
                              ),
                            ),
                            const SizedBox(width: 10),
                            if (list[i].claimable)
                              SizedBox(
                                width: 96,
                                child: PillButton(
                                  key: ValueKey('claim-${list[i].key}'),
                                  label: '+${list[i].rewardGems}',
                                  trailingIcon: LucideIcons.gem,
                                  loading: _claiming == list[i].key,
                                  onPressed: () => _claim(list[i]),
                                ),
                              )
                            else
                              GemAmount(gems: list[i].rewardGems, iconSize: 14),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ] else ...[
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: FilterPills<String>(
                padding: EdgeInsets.zero,
                options: const [('30d', '30 days'), ('90d', '90 days'), ('all', 'All time')],
                isSelected: (p) => p == _period,
                onTap: (p) => setState(() => _period = p),
              ),
            ),
            AsyncView<List<LeaderboardEntry>>(
              value: ref.watch(leaderboardProvider(_period)),
              onRetry: () => ref.invalidate(leaderboardProvider(_period)),
              loading: const Padding(padding: EdgeInsets.all(20), child: ShimmerSkeleton(height: 300)),
              builder: (rows) => rows.isEmpty
                  ? const EmptyState(icon: LucideIcons.trophy, title: 'No rankings yet', subtitle: 'Complete collabs to climb the board.')
                  : Column(
                      children: [
                        for (var i = 0; i < rows.length; i++)
                          StaggerIn(
                            index: i,
                            child: GlassCard(
                              key: ValueKey('rank-${rows[i].rank}'),
                              margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 5),
                              padding: const EdgeInsets.all(12),
                              color: rows[i].rank <= 3 ? b.warning.withValues(alpha: 0.10 + (3 - rows[i].rank) * 0.04) : null,
                              child: Row(
                                children: [
                                  SizedBox(
                                    width: 32,
                                    child: rows[i].rank <= 3
                                        ? Icon(LucideIcons.crown, color: b.warning, size: 22 - rows[i].rank * 2.0)
                                        : Text('#${rows[i].rank}', style: tt.labelLarge),
                                  ),
                                  PageAvatar(url: rows[i].avatarUrl, name: rows[i].name, seed: rows[i].creatorId, radius: 20),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Flexible(
                                              child: Text(rows[i].name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                                            ),
                                            if (rows[i].badgeTier != null)
                                              Padding(
                                                padding: const EdgeInsets.only(left: 4),
                                                child: TierBadge(tier: rows[i].badgeTier, compact: true),
                                              ),
                                          ],
                                        ),
                                        Text(
                                          '${rows[i].completed} collabs · ${rows[i].avgRating.toStringAsFixed(1)}★',
                                          style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Text(rows[i].score.toStringAsFixed(0), style: tt.titleMedium),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
            ),
          ],
        ],
      ),
    );
  }
}

class ReferralScreen extends ConsumerStatefulWidget {
  const ReferralScreen({super.key});
  @override
  ConsumerState<ReferralScreen> createState() => _ReferralScreenState();
}

class _ReferralScreenState extends ConsumerState<ReferralScreen> {
  final _code = TextEditingController();
  bool _busy = false;
  bool _redeemed = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _redeem() async {
    if (_code.text.trim().isEmpty) return;
    setState(() => _busy = true);
    try {
      await ref.read(storeRepositoryProvider).redeemReferral(_code.text.trim());
      if (mounted) setState(() => _redeemed = true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Refer & earn',
        actions: [CircleIconButton(icon: LucideIcons.trophy, tooltip: 'Referral leaderboard', onPressed: () => context.push(Routes.referralLeaderboard))],
      ),
      body: AsyncView<ReferralInfo>(
        value: ref.watch(referralProvider),
        onRetry: () => ref.invalidate(referralProvider),
        loading: const SkeletonList(count: 2, itemHeight: 160),
        builder: (r) => ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
          children: StaggerIn.list([
            const AccentTitle(lead: 'Share the ', accent: 'velvet'),
            const SizedBox(height: 6),
            Text(
              'Friends get 50 gems on their first collab or campaign. You get 100.',
              style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant),
            ),
            const SizedBox(height: 16),
            GlassCard(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Your code', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Expanded(
                        child: GradientText(
                          span: TextSpan(text: r.code, style: tt.headlineMedium?.copyWith(letterSpacing: 4)),
                          colors: [b.primary, b.accent],
                        ),
                      ),
                      CircleIconButton(
                        icon: LucideIcons.copy,
                        tooltip: 'Copy code',
                        onPressed: () async {
                          await Clipboard.setData(ClipboardData(text: r.code));
                          if (context.mounted) showSnack(context, 'Code copied');
                        },
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  PillButton(
                    key: const ValueKey('share-referral'),
                    label: 'Share invite',
                    trailingIcon: LucideIcons.share2,
                    onPressed: () => SharePlus.instance.share(
                      ShareParams(text: 'Join me on Velvet Pitch and get 50 bonus gems: ${r.link}', subject: 'Velvet Pitch invite'),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: StatTile(icon: LucideIcons.userPlus, label: 'Invited', value: '${r.invited}'),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: StatTile(icon: LucideIcons.gift, label: 'Rewarded', value: '${r.rewarded}'),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: StatTile(icon: LucideIcons.hourglass, label: 'Pending', value: '${r.pendingRewards}'),
                ),
              ],
            ),
            const SizedBox(height: 20),
            Text('Were you invited?', style: tt.titleMedium),
            const SizedBox(height: 8),
            AnimatedSwitcher(
              duration: VelvetMotion.enterLarge,
              child: _redeemed
                  ? Row(
                      key: const ValueKey('redeemed'),
                      children: [
                        DrawCheck(size: 28, color: b.success),
                        const SizedBox(width: 8),
                        Expanded(child: Text('Code saved. Your 50 gems arrive after your first collab or campaign.', style: tt.bodyMedium)),
                      ],
                    )
                  : PillInput(
                      key: const ValueKey('redeem-input'),
                      controller: _code,
                      hint: 'Enter a friend’s code',
                      leadingIcon: LucideIcons.ticket,
                      textCapitalization: TextCapitalization.characters,
                      trailingIcon: _busy ? null : LucideIcons.arrowRight,
                      onTrailing: _redeem,
                      onSubmitted: (_) => _redeem(),
                    ),
            ),
          ]),
        ),
      ),
    );
  }
}
