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
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  static IconData iconFor(String type) => switch (type) {
    'shortlisted' => LucideIcons.star,
    'rejected' => LucideIcons.xCircle,
    'payout' => LucideIcons.wallet,
    'credits' => LucideIcons.sparkles,
    'new_campaign' => LucideIcons.megaphone,
    'reminder' => LucideIcons.alarmClock,
    'applicant' => LucideIcons.users,
    'invoice' => LucideIcons.receipt,
    'report' => LucideIcons.barChart2,
    'kyc' => LucideIcons.shieldCheck,
    'social' => LucideIcons.messageCircleHeart,
    _ => LucideIcons.bell,
  };

  Future<void> _markAll(BuildContext context, WidgetRef ref) async {
    try {
      await ref.read(notificationsRepositoryProvider).markAllRead();
      ref.invalidate(notificationsProvider);
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  void _open(BuildContext context, WidgetRef ref, AppNotification n) {
    if (!n.read) {
      ref.read(notificationsRepositoryProvider).markRead(n.id).then((_) => ref.invalidate(notificationsProvider), onError: (_) {});
    }
    final postId = n.deepLink == null ? null : RegExp(r'^/posts/?\?(?:.*&)?id=([^&]+)').firstMatch(n.deepLink!)?.group(1);
    if (postId != null) {
      context.push(Routes.post(Uri.decodeComponent(postId)));
    } else if (n.deepLink != null && n.deepLink!.startsWith('/')) {
      context.push(n.deepLink!);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(notificationsProvider);
    final unread = ref.watch(unreadNotificationsProvider);
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Notifications',
        actions: [
          CircleIconButton(icon: LucideIcons.settings2, tooltip: 'Notification settings', onPressed: () => context.push(Routes.notificationSettings)),
          CircleIconButton(
            icon: LucideIcons.checkCheck,
            tooltip: 'Mark all read',
            onPressed: unread == 0 ? null : () => _markAll(context, ref),
          ),
        ],
      ),
      body: AsyncView<List<AppNotification>>(
        value: value,
        onRetry: () => ref.invalidate(notificationsProvider),
        builder: (list) => GlassRefresh(
          onRefresh: () async => ref.invalidate(notificationsProvider),
          child: list.isEmpty
              ? ListView(
                  children: const [
                    SizedBox(height: 80),
                    EmptyState(
                      icon: LucideIcons.bellOff,
                      image: AppImages.emptyNotifications,
                      title: 'All caught up',
                      subtitle: "We'll let you know when something needs your attention.",
                    ),
                  ],
                )
              : ListView(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                  children: [
                    GlassCard(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      blur: false,
                      child: Column(
                        children: [
                          for (final n in list)
                            AvatarListTile(
                              leading: _TypeIcon(type: n.type, unread: !n.read),
                              title: n.title,
                              subtitle: n.body,
                              time: fmtAgo(n.at),
                              count: n.read ? null : 1,
                              emphasize: !n.read,
                              onTap: () => _open(context, ref, n),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}

class _TypeIcon extends StatelessWidget {
  final String type;
  final bool unread;
  const _TypeIcon({required this.type, required this.unread});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return Container(
      width: 52,
      height: 52,
      decoration: BoxDecoration(color: unread ? b.accentSoft : b.surfaceMuted, shape: BoxShape.circle),
      child: Icon(NotificationsScreen.iconFor(type), size: 22, color: unread ? b.accent : b.onSurfaceVariant),
    );
  }
}
