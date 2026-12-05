import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/models/models.dart';
import '../core/providers/providers.dart';
import 'theme/velvet_tokens.dart';
import 'util/feedback.dart';
import 'widgets/async_view.dart';
import 'widgets/common.dart';
import 'widgets/velvet/velvet.dart';

class AccountStatusScreen extends ConsumerWidget {
  const AccountStatusScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(enforcementProvider);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Account status'),
      body: AsyncView<List<EnforcementAction>>(
        value: list,
        onRetry: () => ref.invalidate(enforcementProvider),
        loading: const SkeletonList(count: 2, itemHeight: 160),
        builder: (items) => items.isEmpty
            ? const EmptyState(icon: LucideIcons.shieldCheck, title: 'All good', subtitle: 'There are no actions on your account or pages.')
            : ListView(
                padding: const EdgeInsets.fromLTRB(0, 8, 0, 32),
                children: [
                  for (var i = 0; i < items.length; i++)
                    StaggerIn(
                      index: i,
                      child: _ActionCard(action: items[i]),
                    ),
                ],
              ),
      ),
    );
  }
}

class _ActionCard extends ConsumerStatefulWidget {
  final EnforcementAction action;
  const _ActionCard({required this.action});

  @override
  ConsumerState<_ActionCard> createState() => _ActionCardState();
}

class _ActionCardState extends ConsumerState<_ActionCard> {
  final _text = TextEditingController();
  late EnforcementAction _a = widget.action;
  bool _open = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final t = _text.text.trim();
    if (t.length < 20) {
      setState(() => _error = 'Write at least 20 characters');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final next = await ref.read(trustRepositoryProvider).appeal(_a.id, t);
      if (!mounted) return;
      setState(() {
        _a = next;
        _open = false;
      });
      ref.invalidate(enforcementProvider);
      showSuccess(context, 'Appeal sent');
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
    final a = _a;
    final verb = switch (a.action) {
      'terminate' => 'terminated',
      'suspend' => 'suspended',
      'reinstate' => 'reinstated',
      _ => a.action,
    };
    return GlassCard(
      margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              GlassIconWell(icon: a.isTermination ? LucideIcons.ban : LucideIcons.pauseCircle, color: b.live),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${a.targetName.isEmpty ? a.targetType : a.targetName} $verb', style: tt.titleMedium),
                    Text(fmtDate(a.appliedAt ?? a.createdAt), style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                  ],
                ),
              ),
              if (a.status == 'pending_approval') const GlassBadge(label: 'Pending', icon: LucideIcons.hourglass),
            ],
          ),
          const SizedBox(height: 10),
          Text('Reason', style: tt.labelLarge),
          Text(a.reason, style: tt.bodyMedium),
          const SizedBox(height: 10),
          Text(
            a.isTermination
                ? 'You can still view your history. Live campaigns were paused and payouts owed will still settle.'
                : 'Limited until this is resolved: applying, posting campaigns and messaging.',
            style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
          ),
          if (a.appeal != null) ...[
            const SizedBox(height: 12),
            GlassBadge(
              label: switch (a.appeal!.status) {
                'upheld' => 'Appeal upheld',
                'overturned' => 'Appeal accepted',
                _ => 'Appeal under review',
              },
              icon: LucideIcons.scale,
              rose: a.appeal!.status == 'open',
            ),
            const SizedBox(height: 6),
            Text(a.appeal!.text, style: tt.bodySmall),
            if (a.appeal!.decidedReason != null) Text(a.appeal!.decidedReason!, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
          ] else if (a.canAppeal)
            AnimatedSize(
              duration: VelvetMotion.enterSmall,
              curve: VelvetMotion.enter,
              child: _open
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const SizedBox(height: 12),
                        PillInput(
                          key: const ValueKey('appeal-text'),
                          controller: _text,
                          label: 'Your appeal',
                          hint: 'Explain what happened and why this should be reviewed',
                          maxLines: 5,
                          maxLength: 2000,
                          errorText: _error,
                        ),
                        const SizedBox(height: 10),
                        PillButton(
                          key: const ValueKey('appeal-submit'),
                          label: 'Send appeal',
                          trailingIcon: LucideIcons.send,
                          loading: _busy,
                          onPressed: _submit,
                        ),
                      ],
                    )
                  : Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: PillButton(
                        key: const ValueKey('appeal-open'),
                        label: 'Appeal this decision',
                        secondary: true,
                        trailingIcon: LucideIcons.scale,
                        onPressed: () => setState(() => _open = true),
                      ),
                    ),
            ),
        ],
      ),
    );
  }
}
