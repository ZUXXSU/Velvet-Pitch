import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/velvet/velvet.dart';

class TeamInviteScreen extends ConsumerStatefulWidget {
  const TeamInviteScreen({super.key});
  @override
  ConsumerState<TeamInviteScreen> createState() => _TeamInviteScreenState();
}

class _Row {
  final TextEditingController email = TextEditingController();
  String role = 'campaign_manager';
}

class _TeamInviteScreenState extends ConsumerState<TeamInviteScreen> {
  final List<_Row> _rows = [_Row()];
  bool _sending = false;
  String? _error;

  static final _emailRe = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

  @override
  void dispose() {
    for (final r in _rows) {
      r.email.dispose();
    }
    super.dispose();
  }

  Future<void> _send() async {
    final list = [
      for (final r in _rows)
        if (r.email.text.trim().isNotEmpty) (email: r.email.text.trim().toLowerCase(), role: r.role),
    ];
    if (list.isEmpty) return setState(() => _error = 'Add at least one email.');
    final bad = list.where((i) => !_emailRe.hasMatch(i.email)).map((i) => i.email).toList();
    if (bad.isNotEmpty) return setState(() => _error = 'Invalid email: ${bad.join(', ')}');
    setState(() {
      _error = null;
      _sending = true;
    });
    try {
      await ref.read(teamRepositoryProvider).invite(list);
      ref.invalidate(teamProvider);
      if (!mounted) return;
      showSuccess(context, list.length == 1 ? 'Invite sent' : '${list.length} invites sent');
      context.pop();
    } catch (e) {
      if (mounted) {
        setState(() => _sending = false);
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Invite teammates'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          Text('Teammates get access to this brand with the role you choose.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
          const SizedBox(height: 16),
          for (final (i, r) in _rows.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: GlassCard(
                blur: false,
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: PillInput(
                            controller: r.email,
                            hint: 'name@company.com',
                            leadingIcon: LucideIcons.mail,
                            keyboardType: TextInputType.emailAddress,
                          ),
                        ),
                        if (_rows.length > 1) ...[
                          const SizedBox(width: 8),
                          CircleIconButton(
                            tooltip: 'Remove',
                            icon: LucideIcons.x,
                            size: 44,
                            iconSize: 18,
                            onPressed: () => setState(() => _rows.removeAt(i).email.dispose()),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 10),
                    FilterPills<String>(
                      padding: EdgeInsets.zero,
                      options: [
                        for (final k in const ['campaign_manager', 'analyst', 'finance']) (k, brandRoleLabels[k]!),
                      ],
                      isSelected: (k) => k == r.role,
                      onTap: (k) => setState(() => r.role = k),
                    ),
                  ],
                ),
              ),
            ),
          PillButton(
            label: 'Add another',
            secondary: true,
            trailingIcon: LucideIcons.plus,
            onPressed: () => setState(() => _rows.add(_Row())),
          ),
          if (_error != null) ...[const SizedBox(height: 12), Text(_error!, style: TextStyle(color: b.live))],
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
          child: PillButton(label: 'Send invites', trailingIcon: LucideIcons.send, loading: _sending, onPressed: _sending ? null : _send),
        ),
      ),
    );
  }
}
