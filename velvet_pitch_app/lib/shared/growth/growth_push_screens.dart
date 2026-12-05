import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/providers/providers.dart';
import '../../core/push/push_service.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/async_view.dart';
import '../widgets/velvet/velvet.dart';

const _categoryMeta = <String, (String, String, IconData)>{
  'applications': ('Applications', 'Shortlists, decisions and new matching campaigns', LucideIcons.briefcase),
  'messages': ('Messages', 'New chats and replies', LucideIcons.messageCircle),
  'social': ('Social', 'Follows, likes, comments and mentions', LucideIcons.heart),
  'matches': ('Matches', 'Smart matches and alerts', LucideIcons.sparkles),
  'money': ('Money', 'Payouts, credits, invoices and KYC', LucideIcons.wallet),
  'marketing': ('Offers & news', 'Festive sales, tips and promotions', LucideIcons.megaphone),
};

Color _hex(String v, Color fallback) {
  final s = v.replaceFirst('#', '');
  final n = int.tryParse(s.length == 6 ? 'FF$s' : s, radix: 16);
  return n == null ? fallback : Color(n);
}

class NotificationPreferencesScreen extends ConsumerStatefulWidget {
  const NotificationPreferencesScreen({super.key});
  @override
  ConsumerState<NotificationPreferencesScreen> createState() => _NotificationPreferencesScreenState();
}

class _NotificationPreferencesScreenState extends ConsumerState<NotificationPreferencesScreen> {
  PushPreferences? _draft;
  bool _testing = false;

  Future<void> _save(PushPreferences p) async {
    setState(() => _draft = p);
    try {
      final saved = await ref.read(growthPushRepositoryProvider).savePreferences(p);
      if (mounted) setState(() => _draft = saved);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _pickTime(PushPreferences p, bool start) async {
    final cur = start ? p.quietHours.start : p.quietHours.end;
    final parts = cur.split(':');
    final picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: int.tryParse(parts.first) ?? 22, minute: int.tryParse(parts.last) ?? 0),
    );
    if (picked == null) return;
    final v = '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}';
    await _save(p.copyWith(quietHours: start ? p.quietHours.copyWith(start: v) : p.quietHours.copyWith(end: v)));
  }

  Future<void> _test() async {
    setState(() => _testing = true);
    try {
      final res = await ref.read(growthPushRepositoryProvider).testPush();
      if (!mounted) return;
      showSnack(context, res.isEmpty ? 'No devices registered yet' : res.map((r) => '${r.provider}: ${r.status}').join(' · '));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _testing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final prefs = ref.watch(pushPreferencesProvider);
    final devices = ref.watch(pushDevicesProvider);
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Notification settings'),
      body: AsyncView<PushPreferences>(
        value: prefs,
        onRetry: () => ref.invalidate(pushPreferencesProvider),
        builder: (loaded) {
          final p = _draft ?? loaded;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
            children: [
              StaggerIn(
                child: GlassCard(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: GlassSwitchTile(
                    key: const ValueKey('push-enabled'),
                    value: p.enabled,
                    secondary: Icon(LucideIcons.bellRing, color: b.primary),
                    title: const Text('Push notifications'),
                    subtitle: const Text('In-app notifications always stay in your inbox'),
                    onChanged: (v) => _save(p.copyWith(enabled: v)),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              const _SectionTitle('Categories'),
              StaggerIn(
                index: 1,
                child: AnimatedOpacity(
                  duration: const Duration(milliseconds: 220),
                  opacity: p.enabled ? 1 : 0.5,
                  child: GlassCard(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Column(
                      children: [
                        for (final c in pushCategories)
                          GlassSwitchTile(
                            key: ValueKey('push-cat-$c'),
                            value: p.on(c),
                            secondary: Icon(_categoryMeta[c]!.$3, color: b.accent),
                            title: Text(_categoryMeta[c]!.$1),
                            subtitle: Text(_categoryMeta[c]!.$2),
                            onChanged: p.enabled ? (v) => _save(p.copyWith(categories: {...p.categories, c: v})) : null,
                          ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              const _SectionTitle('Quiet hours'),
              StaggerIn(
                index: 2,
                child: GlassCard(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Column(
                    children: [
                      GlassSwitchTile(
                        key: const ValueKey('quiet-enabled'),
                        value: p.quietHours.enabled,
                        secondary: Icon(LucideIcons.moon, color: b.info),
                        title: const Text('Pause pushes overnight'),
                        subtitle: Text('Delivered when quiet hours end · ${p.quietHours.timezone}'),
                        onChanged: (v) => _save(p.copyWith(quietHours: p.quietHours.copyWith(enabled: v))),
                      ),
                      AnimatedSize(
                        duration: const Duration(milliseconds: 220),
                        child: p.quietHours.enabled
                            ? Padding(
                                padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                                child: Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    ActionChip(avatar: const Icon(LucideIcons.sunset, size: 16), label: Text('From ${p.quietHours.start}'), onPressed: () => _pickTime(p, true)),
                                    ActionChip(avatar: const Icon(LucideIcons.sunrise, size: 16), label: Text('Until ${p.quietHours.end}'), onPressed: () => _pickTime(p, false)),
                                  ],
                                ),
                              )
                            : const SizedBox(width: double.infinity),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              const _SectionTitle('Devices'),
              StaggerIn(
                index: 3,
                child: GlassCard(
                  padding: const EdgeInsets.all(12),
                  child: AsyncView<List<PushDevice>>(
                    value: devices,
                    onRetry: () => ref.invalidate(pushDevicesProvider),
                    loading: const ShimmerSkeleton(height: 48),
                    builder: (list) => Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (list.isEmpty)
                          Padding(
                            padding: const EdgeInsets.all(8),
                            child: Text('No devices yet. Turn on notifications on this phone to add it.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                          ),
                        for (final d in list)
                          ListTile(
                            contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                            leading: Icon(d.platform == 'web' ? LucideIcons.monitor : LucideIcons.smartphone, color: b.primary),
                            title: Text(d.label, maxLines: 1, overflow: TextOverflow.ellipsis),
                            subtitle: Text(d.provider.toUpperCase()),
                            trailing: IconButton(
                              tooltip: 'Remove device',
                              icon: const Icon(LucideIcons.trash2),
                              onPressed: () async {
                                await ref.read(growthPushRepositoryProvider).removeDevice(d.id);
                                ref.invalidate(pushDevicesProvider);
                              },
                            ),
                          ),
                        const SizedBox(height: 8),
                        PillButton(
                          key: const ValueKey('push-enable-device'),
                          label: 'Enable on this device',
                          secondary: true,
                          trailingIcon: LucideIcons.bellPlus,
                          onPressed: () => ref.read(pushServiceProvider).maybePromptAfterAction(context),
                        ),
                        const SizedBox(height: 8),
                        PillButton(key: const ValueKey('push-test'), label: 'Send test push', loading: _testing, trailingIcon: LucideIcons.send, onPressed: _testing ? null : _test),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String text;
  const _SectionTitle(this.text);
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(8, 4, 8, 8),
    child: Text(text, style: Theme.of(context).textTheme.titleMedium),
  );
}

class SponsoredResultsScreen extends ConsumerStatefulWidget {
  const SponsoredResultsScreen({super.key});
  @override
  ConsumerState<SponsoredResultsScreen> createState() => _SponsoredResultsScreenState();
}

class _SponsoredResultsScreenState extends ConsumerState<SponsoredResultsScreen> {
  String _range = '30d';

  @override
  Widget build(BuildContext context) {
    final res = ref.watch(sponsoredResultsProvider(_range));
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Sponsored results',
        actions: [CircleIconButton(icon: LucideIcons.rocket, tooltip: 'Boosts', onPressed: () => context.push(Routes.boosts))],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          SegmentedPills<String>(segments: const [('7d', '7 days'), ('30d', '30 days'), ('90d', '90 days')], value: _range, onChanged: (v) => setState(() => _range = v)),
          const SizedBox(height: 12),
          AsyncView<SponsoredResults>(
            value: res,
            onRetry: () => ref.invalidate(sponsoredResultsProvider(_range)),
            builder: (r) {
              final maxDaily = r.daily.fold<int>(1, (m, d) => d.impressions > m ? d.impressions : m);
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  StaggerIn(
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        _Kpi(label: 'Impressions', value: r.impressions.toDouble()),
                        _Kpi(label: 'Clicks', value: r.clicks.toDouble()),
                        _Kpi(label: 'CTR %', value: r.ctr, decimals: 2),
                        _Kpi(label: 'Conversions', value: r.conversions.toDouble()),
                        _Kpi(label: 'Gems spent', value: r.gemsSpent.toDouble()),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (r.daily.isNotEmpty)
                    StaggerIn(
                      index: 1,
                      child: GlassCard(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Daily impressions', style: tt.titleSmall),
                            const SizedBox(height: 12),
                            SizedBox(
                              height: 96,
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  for (final d in r.daily)
                                    Expanded(
                                      child: Tooltip(
                                        message: '${d.date}: ${d.impressions} impressions, ${d.clicks} clicks',
                                        child: TweenAnimationBuilder<double>(
                                          tween: Tween(begin: 0, end: d.impressions / maxDaily),
                                          duration: const Duration(milliseconds: 600),
                                          curve: Curves.easeOutCubic,
                                          builder: (_, v, _) => Container(
                                            margin: const EdgeInsets.symmetric(horizontal: 2),
                                            height: 4 + 92 * v,
                                            decoration: BoxDecoration(
                                              borderRadius: BorderRadius.circular(6),
                                              gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: b.primaryGradient),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  const SizedBox(height: 12),
                  if (r.byPlacement.isNotEmpty)
                    StaggerIn(
                      index: 2,
                      child: GlassCard(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text('By placement', style: tt.titleSmall),
                            for (final p in r.byPlacement)
                              ListTile(
                                contentPadding: EdgeInsets.zero,
                                leading: Icon(p.placement == 'search' ? LucideIcons.search : LucideIcons.layoutList, color: b.accent),
                                title: Text(p.placement[0].toUpperCase() + p.placement.substring(1)),
                                trailing: Text('${p.impressions} · ${p.clicks} clicks', style: tt.bodySmall),
                              ),
                          ],
                        ),
                      ),
                    ),
                  const SizedBox(height: 12),
                  for (final (i, bo) in r.boosts.indexed)
                    StaggerIn(
                      index: 3 + i,
                      child: GlassCard(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.all(14),
                        onTap: () => context.push(Routes.boost(bo.id)),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(bo.targetName, style: tt.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                                  Text('${bo.kind.replaceAll('_', ' ')} · ${bo.status}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                                  const SizedBox(height: 4),
                                  Text('${bo.impressions} impr · ${bo.clicks} clicks · ${bo.ctr.toStringAsFixed(1)}% CTR · ${bo.gemsSpent} gems', style: tt.bodySmall),
                                ],
                              ),
                            ),
                            Icon(LucideIcons.chevronRight, color: b.onSurfaceVariant),
                          ],
                        ),
                      ),
                    ),
                  if (r.boosts.isEmpty)
                    Padding(
                      padding: const EdgeInsets.all(16),
                      child: Text('No sponsored placements in this range yet.', textAlign: TextAlign.center, style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                    ),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _Kpi extends StatelessWidget {
  final String label;
  final double value;
  final int decimals;
  const _Kpi({required this.label, required this.value, this.decimals = 0});
  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    return ConstrainedBox(
      constraints: const BoxConstraints(minWidth: 130),
      child: GlassCard(
        padding: const EdgeInsets.all(14),
        radius: 20,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            CountUp(value: value, format: (v) => v.toStringAsFixed(decimals), style: tt.titleLarge),
            Text(label, style: tt.bodySmall?.copyWith(color: context.velvet.onSurfaceVariant)),
          ],
        ),
      ),
    );
  }
}

class ReferralLeaderboardScreen extends ConsumerWidget {
  const ReferralLeaderboardScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final res = ref.watch(referralLeaderboardProvider(null));
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Referral leaderboard',
        actions: [CircleIconButton(icon: LucideIcons.userPlus, tooltip: 'Invite friends', onPressed: () => context.push(Routes.referrals))],
      ),
      body: AsyncView<ReferralLeaderboard>(
        value: res,
        onRetry: () => ref.invalidate(referralLeaderboardProvider(null)),
        builder: (lb) => ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
          children: [
            StaggerIn(
              child: GlassCard(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        SparkleBurst(active: true, color: b.gold, child: Icon(LucideIcons.trophy, size: 36, color: b.gold)),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('Month ${lb.month}', style: tt.titleMedium),
                              Text(lb.awarded ? 'Prizes awarded' : 'Invite friends who join and get active to climb', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [for (final p in lb.prizes.take(4)) StatPill(icon: LucideIcons.gem, label: '#${p.rank} · ${p.gems} gems')],
                    ),
                    if (lb.myReferrals != null) ...[
                      const SizedBox(height: 12),
                      Text(
                        lb.myRank == null ? 'You have ${lb.myReferrals} referrals this month' : 'You are #${lb.myRank} with ${lb.myReferrals} referrals',
                        style: tt.bodyMedium?.copyWith(color: b.primary, fontWeight: FontWeight.w600),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            for (final (i, e) in lb.entries.indexed)
              StaggerIn(
                index: i + 1,
                child: GlassCard(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 36,
                        child: Text('#${e.rank}', style: tt.titleMedium?.copyWith(color: e.rank <= 3 ? b.gold : b.onSurfaceVariant)),
                      ),
                      CircleAvatar(
                        radius: 18,
                        backgroundColor: b.accentSoft,
                        backgroundImage: e.avatarUrl == null ? null : NetworkImage(e.avatarUrl!),
                        child: e.avatarUrl == null ? Text(e.name.isEmpty ? '?' : e.name[0].toUpperCase()) : null,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(e.name, style: tt.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                            Text('${e.referrals} referrals · ${e.kind}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                          ],
                        ),
                      ),
                      if (e.prizeGems > 0) StatPill(icon: LucideIcons.gem, label: '${e.prizeGems}'),
                    ],
                  ),
                ),
              ),
            if (lb.entries.isEmpty)
              Padding(
                padding: const EdgeInsets.all(24),
                child: Text('No referrals yet this month. Be the first!', textAlign: TextAlign.center, style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
              ),
          ],
        ),
      ),
    );
  }
}

class FestiveBanner extends ConsumerStatefulWidget {
  final EdgeInsetsGeometry margin;
  const FestiveBanner({super.key, this.margin = const EdgeInsets.fromLTRB(20, 0, 20, 12)});
  @override
  ConsumerState<FestiveBanner> createState() => _FestiveBannerState();
}

class _FestiveBannerState extends ConsumerState<FestiveBanner> {
  Set<String> _dismissed = {};
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((p) {
      if (mounted) {
        setState(() {
          _dismissed = (p.getStringList('festive.dismissed') ?? const []).toSet();
          _loaded = true;
        });
      }
    }).catchError((_) {
      if (mounted) setState(() => _loaded = true);
    });
  }

  Future<void> _dismiss(String key) async {
    setState(() => _dismissed = {..._dismissed, key});
    try {
      final p = await SharedPreferences.getInstance();
      await p.setStringList('festive.dismissed', _dismissed.toList());
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final c = ref.watch(festiveActiveProvider).value;
    final show = _loaded && c != null && !_dismissed.contains(c.key);
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return AnimatedSize(
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeOutCubic,
      child: !show
          ? const SizedBox(width: double.infinity)
          : StaggerIn(
              child: Container(
                key: ValueKey('festive-${c.key}'),
                margin: widget.margin,
                padding: const EdgeInsets.fromLTRB(16, 14, 8, 14),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(24),
                  gradient: LinearGradient(colors: [_hex(c.accent, b.primary), _hex(c.accentSecondary, b.accent)]),
                  boxShadow: b.shadow,
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Padding(padding: EdgeInsets.only(right: 12, top: 2), child: Icon(LucideIcons.sparkles, size: 24, color: Colors.white)),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(c.title, style: tt.titleMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w700)),
                          const SizedBox(height: 2),
                          Text(c.body, style: tt.bodySmall?.copyWith(color: Colors.white.withValues(alpha: 0.92))),
                          if (c.endsInSeconds > 0)
                            Padding(
                              padding: const EdgeInsets.only(top: 4),
                              child: Text(_endsIn(c.endsInSeconds), style: tt.labelSmall?.copyWith(color: Colors.white)),
                            ),
                          const SizedBox(height: 8),
                          FilledButton.tonal(
                            key: const ValueKey('festive-cta'),
                            style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: _hex(c.accent, b.primary), visualDensity: VisualDensity.compact),
                            onPressed: () => context.push(c.ctaLink ?? Routes.gems),
                            child: Text(c.ctaLabel ?? c.offerTitle ?? 'Shop the offer'),
                          ),
                        ],
                      ),
                    ),
                    IconButton(tooltip: 'Dismiss', icon: const Icon(LucideIcons.x, color: Colors.white), onPressed: () => _dismiss(c.key)),
                  ],
                ),
              ),
            ),
    );
  }

  static String _endsIn(int s) {
    final d = s ~/ 86400;
    final h = (s % 86400) ~/ 3600;
    return d > 0 ? 'Ends in ${d}d ${h}h' : 'Ends in ${h}h';
  }
}

class SponsoredSearchStrip extends ConsumerWidget {
  final String query;
  const SponsoredSearchStrip({super.key, required this.query});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final res = ref.watch(sponsoredSearchProvider(query)).value;
    if (res == null || res.isEmpty) return const SizedBox.shrink();
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final repo = ref.read(growthPushRepositoryProvider);
    void open(String boostId, String path) {
      repo.sponsoredEvent(boostId).catchError((_) {});
      context.push(path);
    }

    Widget tile({required Key key, required String label, required String title, required String subtitle, String? image, required VoidCallback onTap}) => GlassCard(
      key: key,
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 8),
      padding: const EdgeInsets.all(12),
      onTap: onTap,
      child: Row(
        children: [
          CircleAvatar(
            radius: 22,
            backgroundColor: b.accentSoft,
            backgroundImage: image == null ? null : NetworkImage(image),
            child: image == null ? Icon(LucideIcons.sparkles, color: b.accent) : null,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: tt.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                Text(subtitle, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant), maxLines: 1, overflow: TextOverflow.ellipsis),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(color: b.chip, borderRadius: BorderRadius.circular(999)),
            child: Text(label, style: tt.labelSmall),
          ),
        ],
      ),
    );

    return StaggerIn(
      child: Column(
        children: [
          for (final c in res.campaigns)
            tile(
              key: ValueKey('sponsored-c-${c.boostId}'),
              label: c.label,
              title: c.title,
              subtitle: c.brandName,
              image: c.coverUrl ?? c.brandLogoUrl,
              onTap: () => open(c.boostId, Routes.campaignLink(c.id)),
            ),
          for (final p in res.pages)
            tile(
              key: ValueKey('sponsored-p-${p.boostId}'),
              label: p.label,
              title: p.name,
              subtitle: p.category ?? 'Brand page',
              image: p.logoUrl,
              onTap: () => open(p.boostId, Routes.page(p.slug)),
            ),
        ],
      ),
    );
  }
}
