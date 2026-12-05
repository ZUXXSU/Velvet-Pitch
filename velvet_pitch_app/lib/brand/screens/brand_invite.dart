import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/auth/mfa_sheet.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/velvet/velvet.dart';

String _extractToken(String raw) {
  final v = raw.trim();
  final uri = Uri.tryParse(v);
  final fromQuery = uri?.queryParameters['token'];
  return fromQuery != null && fromQuery.isNotEmpty ? fromQuery : v;
}

class BrandInviteAcceptScreen extends ConsumerStatefulWidget {
  final String? token;
  const BrandInviteAcceptScreen({super.key, this.token});
  @override
  ConsumerState<BrandInviteAcceptScreen> createState() => _BrandInviteAcceptScreenState();
}

class _BrandInviteAcceptScreenState extends ConsumerState<BrandInviteAcceptScreen> {
  late final TextEditingController _token = TextEditingController(text: widget.token ?? '');
  final _name = TextEditingController();
  final _pw = TextEditingController();
  final _pw2 = TextEditingController();
  bool _hide = true;
  bool _busy = false;
  String? _setPasswordToken;
  String? _brandName;
  String? _tokenError;
  String? _nameError;
  String? _pwError;
  String? _pw2Error;

  @override
  void dispose() {
    _token.dispose();
    _name.dispose();
    _pw.dispose();
    _pw2.dispose();
    super.dispose();
  }

  Future<void> _accept() async {
    final token = _extractToken(_token.text);
    setState(() {
      _tokenError = token.length < 20 ? 'Paste the invite link or code from your email' : null;
      _nameError = null;
    });
    if (_tokenError != null) return;
    setState(() => _busy = true);
    try {
      final name = _name.text.trim();
      final res = await ref.read(sessionProvider.notifier).acceptInvite(token: token, name: name.isEmpty ? null : name);
      if (!mounted) return;
      if (res.setPasswordToken != null) {
        setState(() {
          _setPasswordToken = res.setPasswordToken;
          _brandName = res.brandName;
        });
        return;
      }
      showSuccess(context, 'You joined ${res.brandName}. Sign in to continue.');
      context.go(Routes.welcome);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _setPassword() async {
    final token = _setPasswordToken;
    if (token == null) return;
    setState(() {
      _pwError = _pw.text.length < 8 ? 'Use at least 8 characters' : null;
      _pw2Error = _pw2.text == _pw.text ? null : "Passwords don't match";
    });
    if (_pwError != null || _pw2Error != null) return;
    setState(() => _busy = true);
    try {
      final mfaToken = await ref.read(sessionProvider.notifier).setPasswordWithToken(token: token, password: _pw.text);
      if (!mounted) return;
      if (mfaToken != null) {
        final ok = await showMfaSheet(context, mfaToken);
        if (!ok || !mounted) return;
      }
      context.go(Routes.brand);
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
    final settingPassword = _setPasswordToken != null;
    return GradientScaffold(
      appBar: VelvetAppBar(title: settingPassword ? 'Set your password' : 'Join a brand team'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          Text(settingPassword ? 'Create a password' : 'Accept your invite', style: tt.displaySmall),
          const SizedBox(height: 4),
          Text(
            settingPassword
                ? 'Choose a password to finish joining ${_brandName ?? 'the team'}.'
                : 'Paste the invite link from your email to join the workspace.',
            style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant),
          ),
          const SizedBox(height: 24),
          if (!settingPassword) ...[
            PillInput(
              controller: _token,
              label: 'Invite link or code',
              leadingIcon: LucideIcons.link,
              textInputAction: TextInputAction.next,
              errorText: _tokenError,
            ),
            const SizedBox(height: 12),
            PillInput(
              controller: _name,
              label: 'Your name',
              hint: 'Needed if you are new to Velvet Pitch',
              leadingIcon: LucideIcons.user,
              textCapitalization: TextCapitalization.words,
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => _accept(),
              errorText: _nameError,
            ),
            const SizedBox(height: 20),
            PillButton(label: 'Accept invite', trailingIcon: LucideIcons.users, loading: _busy, onPressed: _accept),
          ] else ...[
            PillInput(
              controller: _pw,
              label: 'New password',
              leadingIcon: LucideIcons.lock,
              obscureText: _hide,
              trailingIcon: _hide ? LucideIcons.eye : LucideIcons.eyeOff,
              trailingInk: false,
              onTrailing: () => setState(() => _hide = !_hide),
              textInputAction: TextInputAction.next,
              errorText: _pwError,
            ),
            const SizedBox(height: 12),
            PillInput(
              controller: _pw2,
              label: 'Confirm password',
              leadingIcon: LucideIcons.lock,
              obscureText: _hide,
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => _setPassword(),
              errorText: _pw2Error,
            ),
            const SizedBox(height: 20),
            PillButton(label: 'Set password & continue', trailingIcon: LucideIcons.check, loading: _busy, onPressed: _setPassword),
          ],
        ],
      ),
    );
  }
}
