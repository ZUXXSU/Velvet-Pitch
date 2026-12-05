import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/auth/google_auth.dart';
import '../../core/providers/providers.dart';
import '../util/feedback.dart';
import '../widgets/velvet/velvet.dart';
import 'mfa_sheet.dart';

class GoogleSignInButton extends ConsumerStatefulWidget {
  final String roleHint;
  final Widget? trailing;
  final bool enabled;
  final bool secondary;

  const GoogleSignInButton({super.key, required this.roleHint, this.trailing, this.enabled = true, this.secondary = false});

  @override
  ConsumerState<GoogleSignInButton> createState() => _GoogleSignInButtonState();
}

class _GoogleSignInButtonState extends ConsumerState<GoogleSignInButton> {
  bool _busy = false;

  Future<void> _signIn() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final me = await ref.read(sessionProvider.notifier).signInWithGoogle(roleHint: widget.roleHint);
      if (!mounted || me == null) return;
      context.go(ref.read(sessionProvider).home);
    } on MfaRequiredException catch (e) {
      if (!mounted) return;
      final ok = await showMfaSheet(context, e.mfaToken);
      if (ok && mounted) context.go(ref.read(sessionProvider).home);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final configured = GoogleAuth.configured;
    final button = PillButton(
      label: 'Continue with Google',
      secondary: widget.secondary,
      trailing:
          widget.trailing ??
          const Text(
            'G',
            style: TextStyle(color: Color(0xFF4285F4), fontWeight: FontWeight.w800, fontSize: 20),
          ),
      loading: _busy,
      onPressed: configured && widget.enabled && !_busy ? _signIn : null,
    );
    if (configured) return button;
    return Tooltip(message: 'Google sign-in is not configured for this build', child: button);
  }
}
