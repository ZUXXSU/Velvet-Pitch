import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class TeamScreen extends ConsumerWidget {
  const TeamScreen({super.key});

  bool _canManage(Me? me) => me != null && (me.can('team.manage') || me.brandRole == 'owner');

  Future<void> _run(BuildContext context, WidgetRef ref, Future<void> Function() f, String ok) async {
    try {
      await f();
      ref.invalidate(teamProvider);
      if (context.mounted) showSnack(context, ok);
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  void _memberSheet(BuildContext context, WidgetRef ref, TeamMember m) {
    final repo = ref.read(teamRepositoryProvider);
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => VelvetSheet(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(m.name, style: Theme.of(ctx).textTheme.headlineSmall),
            Text(m.email, style: TextStyle(color: ctx.velvet.onSurfaceVariant)),
            const SizedBox(height: 16),
            Text('Role', style: Theme.of(ctx).textTheme.titleMedium),
            const SizedBox(height: 8),
            RadioGroup<String>(
              groupValue: m.role,
              onChanged: (v) {
                Navigator.pop(ctx);
                if (v != null && v != m.role) _run(context, ref, () => repo.updateRole(m.id, v), 'Role updated');
              },
              child: Column(
                children: [
                  for (final r in const ['campaign_manager', 'analyst', 'finance'])
                    RadioListTile<String>(value: r, title: Text(brandRoleLabels[r]!)),
                ],
              ),
            ),
            const SizedBox(height: 8),
            PillButton(
              label: 'Remove from team',
              secondary: true,
              foreground: ctx.velvet.live,
              trailingIcon: LucideIcons.x,
              onPressed: () {
                Navigator.pop(ctx);
                showModalBottomSheet<void>(
                  context: context,
                  backgroundColor: Colors.transparent,
                  builder: (_) => ConfirmSheet(
                    title: 'Remove ${m.name}?',
                    body: 'They will lose access to this brand immediately.',
                    confirmLabel: 'Remove',
                    onConfirm: () => _run(context, ref, () => repo.remove(m.id), 'Member removed'),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(teamProvider);
    final manage = _canManage(ref.watch(sessionProvider).me);
    final b = context.velvet;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Team',
        actions: [
          if (manage)
            CircleIconButton(icon: LucideIcons.plus, ink: true, tooltip: 'Invite', onPressed: () => context.push(Routes.teamInvite)),
        ],
      ),
      body: AsyncView<Team>(
        value: value,
        onRetry: () => ref.invalidate(teamProvider),
        builder: (t) => GlassRefresh(
          onRefresh: () async => ref.invalidate(teamProvider),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            children: [
              const SectionHeader(title: 'Members'),
              GlassCard(
                blur: false,
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Column(
                  children: [
                    for (final m in t.members)
                      AvatarListTile(
                        avatarUrl: m.avatarUrl,
                        title: m.name,
                        subtitle: '${brandRoleLabels[m.role] ?? m.role} · ${m.email}',
                        time: fmtAgo(m.lastActiveAt),
                        online: m.lastActiveAt != null && DateTime.now().difference(m.lastActiveAt!.toLocal()).inMinutes < 15,
                        onTap: manage && m.role != 'owner' ? () => _memberSheet(context, ref, m) : null,
                      ),
                  ],
                ),
              ),
              if (t.invites.isNotEmpty) ...[
                const SectionHeader(title: 'Pending invites'),
                GlassCard(
                  blur: false,
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Column(
                    children: [
                      for (final i in t.invites)
                        AvatarListTile(
                          leading: Container(
                            width: 56,
                            height: 56,
                            decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
                            child: Icon(LucideIcons.mail, color: b.onSurfaceVariant),
                          ),
                          title: i.email,
                          subtitle: '${brandRoleLabels[i.role] ?? i.role} · sent ${fmtDay(i.sentAt)}',
                          trailing: manage
                              ? Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    CircleIconButton(
                                      icon: LucideIcons.refreshCw,
                                      size: 36,
                                      iconSize: 16,
                                      tooltip: 'Resend',
                                      onPressed: () =>
                                          _run(context, ref, () => ref.read(teamRepositoryProvider).resendInvite(i.id), 'Invite resent'),
                                    ),
                                    const SizedBox(width: 6),
                                    CircleIconButton(
                                      icon: LucideIcons.x,
                                      size: 36,
                                      iconSize: 16,
                                      tooltip: 'Revoke',
                                      onPressed: () =>
                                          _run(context, ref, () => ref.read(teamRepositoryProvider).revokeInvite(i.id), 'Invite revoked'),
                                    ),
                                  ],
                                )
                              : null,
                        ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
