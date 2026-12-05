import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class SocialAccountsScreen extends ConsumerStatefulWidget {
  const SocialAccountsScreen({super.key});
  @override
  ConsumerState<SocialAccountsScreen> createState() => _SocialAccountsScreenState();
}

class _SocialAccountsScreenState extends ConsumerState<SocialAccountsScreen> {
  static const _platforms = ['instagram', 'youtube'];

  String? _busy;

  void _refresh() {
    ref.invalidate(socialsProvider);
    ref.invalidate(creatorProfileProvider);
  }

  Future<void> _connect(String platform) async {
    if (_busy != null) return;
    setState(() => _busy = platform);
    try {
      final url = await ref.read(socialsRepositoryProvider).connect(platform);
      if (!mounted) return;
      final opened = await openExternal(context, url);
      if (opened && mounted) showSnack(context, 'Finish in your browser, then come back and tap Refresh');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  void _disconnect(String platform) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (_) => ConfirmSheet(
        title: 'Disconnect ${_label(platform)}?',
        body: 'Brands will no longer see verified stats from this account until you reconnect.',
        confirmLabel: 'Disconnect',
        onConfirm: () async {
          setState(() => _busy = platform);
          try {
            await ref.read(socialsRepositoryProvider).disconnect(platform);
            _refresh();
            if (mounted) showSnack(context, '${_label(platform)} disconnected');
          } catch (e) {
            if (mounted) showError(context, e);
          } finally {
            if (mounted) setState(() => _busy = null);
          }
        },
      ),
    );
  }

  static String _label(String platform) => switch (platform) {
    'instagram' => 'Instagram',
    'youtube' => 'YouTube',
    _ => platform.isEmpty ? platform : platform[0].toUpperCase() + platform.substring(1),
  };

  static IconData _icon(String platform) => platform == 'youtube' ? LucideIcons.playCircle : LucideIcons.camera;

  @override
  Widget build(BuildContext context) {
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Social accounts',
        actions: [CircleIconButton(icon: LucideIcons.refreshCw, tooltip: 'Refresh', onPressed: _refresh)],
      ),
      body: AsyncView<List<SocialAccount>>(
        value: ref.watch(socialsProvider),
        onRetry: _refresh,
        builder: (list) {
          final tt = Theme.of(context).textTheme;
          final b = context.velvet;
          SocialAccount? find(String p) {
            for (final s in list) {
              if (s.platform == p) return s;
            }
            return null;
          }

          final platforms = [
            ..._platforms,
            for (final s in list)
              if (!_platforms.contains(s.platform)) s.platform,
          ];
          return GlassRefresh(
            onRefresh: () async {
              ref.invalidate(creatorProfileProvider);
              ref.invalidate(socialsProvider);
              await ref.read(socialsProvider.future);
            },
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              children: [
                GlassCard(
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Verified reach', style: tt.headlineSmall),
                            const SizedBox(height: 6),
                            Text(
                              'Connect your accounts so brands see real followers and views — not screenshots.',
                              style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 12),
                      Image.asset(
                        AppImages.socialConnect,
                        width: 72,
                        height: 72,
                        fit: BoxFit.contain,
                        errorBuilder: (_, __, ___) => Icon(LucideIcons.link, size: 48, color: b.accent),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                for (final p in platforms) _card(p, find(p)),
                const SizedBox(height: 4),
                Text(
                  'Returned from the browser? Tap Refresh to update the status.',
                  textAlign: TextAlign.center,
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _card(String platform, SocialAccount? s) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final t = context.tokens;
    final status = s?.status ?? 'disconnected';
    final linked = s != null && (s.connected || status == 'active' || status == 'reauth_required');
    final busy = _busy == platform;
    final (SemanticColor sc, String statusLabel) = switch (status) {
      'active' => (t.success, 'Active'),
      'reauth_required' => (t.warning, 'Reconnect needed'),
      _ => (t.neutral, 'Not connected'),
    };
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
                child: Icon(_icon(platform), color: b.onSurface),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_label(platform), maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleLarge?.copyWith(fontSize: 16)),
                    if (s != null && s.username.isNotEmpty)
                      Text(
                        '@${s.username}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(color: sc.container, borderRadius: BorderRadius.circular(999)),
                  child: Text(
                    statusLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: sc.onContainer, fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ],
          ),
          if (linked) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (s.followers != null) StatPill(icon: LucideIcons.users, label: '${formatCount(s.followers!)} followers'),
                StatPill(icon: LucideIcons.refreshCw, label: 'Synced ${fmtAgo(s.lastSyncedAt)}'),
              ],
            ),
          ],
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: PillButton(
                  label: status == 'active' ? 'Reconnect' : (status == 'reauth_required' ? 'Reconnect now' : 'Connect'),
                  secondary: status == 'active',
                  trailingIcon: LucideIcons.externalLink,
                  loading: busy,
                  onPressed: _busy != null ? null : () => _connect(platform),
                ),
              ),
              if (linked) ...[
                const SizedBox(width: 8),
                CircleIconButton(icon: LucideIcons.unlink, tooltip: 'Disconnect', onPressed: _busy != null ? null : () => _disconnect(platform)),
              ],
            ],
          ),
        ],
      ),
    );
  }
}
