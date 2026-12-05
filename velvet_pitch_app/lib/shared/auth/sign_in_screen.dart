import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/common.dart';
import '../widgets/page_avatar.dart';
import '../widgets/velvet/velvet.dart';
import '../legal/legal_screens.dart';
import 'google_sign_in_button.dart';
import 'mfa_sheet.dart';
import 'otp_args.dart';
import '../../l10n/l10n.dart';

enum SignInMode { email, phone, password }

final _emailRe = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

String phoneDigits(String raw) {
  var d = raw.replaceAll(RegExp(r'\D'), '');
  if (d.length == 12 && d.startsWith('91')) d = d.substring(2);
  if (d.length == 11 && d.startsWith('0')) d = d.substring(1);
  return d;
}

class SignInScreen extends ConsumerStatefulWidget {
  const SignInScreen({super.key});
  @override
  ConsumerState<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends ConsumerState<SignInScreen> {
  final _id = TextEditingController();
  final _pw = TextEditingController();
  SignInMode _mode = SignInMode.email;
  bool _hide = true;
  bool _busy = false;
  String? _error;
  String? _pwError;

  @override
  void dispose() {
    _id.dispose();
    _pw.dispose();
    super.dispose();
  }

  bool get _usesEmail => _mode != SignInMode.phone;

  String? _identifier() {
    if (_usesEmail) {
      if (!_emailRe.hasMatch(_id.text.trim())) {
        setState(() => _error = 'Enter a valid email');
        return null;
      }
      return _id.text.trim();
    }
    final digits = phoneDigits(_id.text);
    if (digits.length != 10) {
      setState(() => _error = 'Enter a valid 10-digit phone number');
      return null;
    }
    return '+91$digits';
  }

  Future<void> _submit() async {
    if (_busy) return;
    final identifier = _identifier();
    if (identifier == null) return;
    if (_mode == SignInMode.password && _pw.text.isEmpty) {
      setState(() => _pwError = 'Enter your password');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _error = null;
      _pwError = null;
      _busy = true;
    });
    final session = ref.read(sessionProvider.notifier);
    try {
      if (_mode == SignInMode.password) {
        final mfaToken = await session.loginWithPassword(email: identifier, password: _pw.text);
        if (!mounted) return;
        if (mfaToken != null) {
          final ok = await showMfaSheet(context, mfaToken);
          if (!ok || !mounted) return;
        }
        context.go(ref.read(sessionProvider).home);
        return;
      }
      final sent = await session.sendOtp(channel: _usesEmail ? 'email' : 'whatsapp', identifier: identifier);
      if (!mounted) return;
      context.push(
        Routes.otp,
        extra: OtpArgs(sent: sent, identifier: identifier, roleHint: ''),
      );
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _forgot() async {
    final identifier = _identifier();
    if (identifier == null) return;
    try {
      await ref.read(sessionProvider.notifier).forgotPassword(identifier);
      if (mounted) showSnack(context, 'Password reset link sent to $identifier');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  void _setMode(SignInMode m) {
    if (m == _mode) return;
    setState(() {
      if ((m == SignInMode.phone) != (_mode == SignInMode.phone)) _id.clear();
      _mode = m;
      _error = null;
      _pwError = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final display = tt.displaySmall?.copyWith(color: b.onSurface);
    final phone = _mode == SignInMode.phone;
    return GradientScaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          children: StaggerIn.list([
            Row(
              children: [
                const Flexible(child: VelvetLogo(size: 36)),
                const Spacer(),
                CircleIconButton(icon: LucideIcons.settings, tooltip: 'Appearance', onPressed: () => context.push(Routes.appearance)),
              ],
            ),
            const SizedBox(height: 28),
            Text.rich(
              TextSpan(
                style: display,
                children: [
                  const TextSpan(text: 'Welcome to your '),
                  TextSpan(
                    text: 'velvet',
                    style: display?.copyWith(fontStyle: FontStyle.italic, color: b.accent),
                  ),
                  const TextSpan(text: ' room'),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Text('One sign in for creators and brands.', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
            const SizedBox(height: 24),
            SegmentedPills<SignInMode>(
              segments: const [(SignInMode.email, 'Email'), (SignInMode.phone, 'Phone'), (SignInMode.password, 'Password')],
              value: _mode,
              onChanged: _setMode,
            ),
            const SizedBox(height: 16),
            PillInput(
              key: ValueKey(phone),
              controller: _id,
              label: phone ? 'Phone number' : 'Email',
              hint: phone ? 'WhatsApp or SMS number' : 'you@example.com',
              prefixText: phone ? '+91 ' : null,
              leadingIcon: phone ? LucideIcons.phone : LucideIcons.mail,
              keyboardType: phone ? TextInputType.phone : TextInputType.emailAddress,
              inputFormatters: phone ? [FilteringTextInputFormatter.allow(RegExp(r'[0-9 ]')), LengthLimitingTextInputFormatter(12)] : null,
              textInputAction: _mode == SignInMode.password ? TextInputAction.next : TextInputAction.done,
              onSubmitted: _mode == SignInMode.password ? null : (_) => _submit(),
              errorText: _error,
            ),
            AnimatedSize(
              duration: VelvetMotion.enterSmall,
              curve: VelvetMotion.enter,
              child: _mode != SignInMode.password
                  ? const SizedBox(width: double.infinity)
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const SizedBox(height: 12),
                        PillInput(
                          key: const ValueKey('pw'),
                          controller: _pw,
                          label: 'Password',
                          leadingIcon: LucideIcons.lock,
                          obscureText: _hide,
                          trailingIcon: _hide ? LucideIcons.eye : LucideIcons.eyeOff,
                          trailingInk: false,
                          onTrailing: () => setState(() => _hide = !_hide),
                          textInputAction: TextInputAction.done,
                          onSubmitted: (_) => _submit(),
                          errorText: _pwError,
                        ),
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(onPressed: _forgot, child: const Text('Forgot password?')),
                        ),
                      ],
                    ),
            ),
            const SizedBox(height: 20),
            PillButton(
              key: const ValueKey('signin-submit'),
              label: _mode == SignInMode.password ? context.l10n.authSignIn : 'Send code',
              trailingIcon: _mode == SignInMode.password ? LucideIcons.logIn : LucideIcons.send,
              loading: _busy,
              onPressed: _submit,
            ),
            const SizedBox(height: 12),
            GoogleSignInButton(roleHint: 'creator', secondary: true, enabled: !_busy),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: Text('New to Velvet Pitch? ', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
                ),
                TextButton(onPressed: () => context.push(Routes.signup), child: const Text('Create account')),
              ],
            ),
            Center(
              child: TextButton(onPressed: () => context.push(Routes.brandInvite), child: const Text('Have a team invite?')),
            ),
            const LegalLinks(),
            const SparkleDivider(),
          ]),
        ),
      ),
    );
  }
}

class RoleChooserScreen extends ConsumerStatefulWidget {
  const RoleChooserScreen({super.key});
  @override
  ConsumerState<RoleChooserScreen> createState() => _RoleChooserScreenState();
}

class _RoleChooserScreenState extends ConsumerState<RoleChooserScreen> {
  String? _busy;

  Future<void> _pick(String key, String role, {String? brandId}) async {
    if (_busy != null) return;
    setState(() => _busy = key);
    try {
      await ref.read(sessionProvider.notifier).chooseRole(role, brandId: brandId);
      if (mounted) context.go(ref.read(sessionProvider).home);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final s = ref.watch(sessionProvider);
    final session = s.session;
    final first = (session?.user.name ?? s.me?.name ?? '').split(' ').first;
    final display = tt.displaySmall?.copyWith(color: b.onSurface);
    final options = <Widget>[
      if (session?.hasCreator ?? true)
        _ChoiceCard(
          key: const ValueKey('choose-creator'),
          icon: LucideIcons.sparkles,
          title: 'Creator studio',
          subtitle: 'Discover opportunities, apply and get paid.',
          avatarUrl: session?.creator?.avatarUrl,
          selected: s.activeRole == 'creator',
          busy: _busy == 'creator',
          onTap: () => _pick('creator', 'creator'),
        ),
      for (final m in session?.brandMemberships ?? const <BrandMembership>[])
        _ChoiceCard(
          key: ValueKey('choose-brand-${m.brandId}'),
          icon: LucideIcons.store,
          title: m.name,
          subtitle: m.pages.isEmpty ? 'Brand workspace · ${m.role}' : '${m.pages.length} page${m.pages.length == 1 ? '' : 's'} · ${m.role}',
          avatarUrl: m.logoUrl,
          monogram: m.name,
          selected: s.activeRole == 'brand' && m.active,
          busy: _busy == m.brandId,
          onTap: () => _pick(m.brandId, 'brand', brandId: m.brandId),
        ),
    ];
    return GradientScaffold(
      appBar: s.activeRole == null ? null : const VelvetAppBar(title: 'Switch account'),
      body: SafeArea(
        top: s.activeRole == null,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          children: [
            ...StaggerIn.list([
              if (s.activeRole == null) const Align(alignment: Alignment.centerLeft, child: VelvetLogo(size: 36)),
              const SizedBox(height: 24),
              Text.rich(
                TextSpan(
                  style: display,
                  children: [
                    TextSpan(text: first.isEmpty ? 'Hi ' : 'Hi $first, '),
                    TextSpan(
                      text: 'where to?',
                      style: display?.copyWith(fontStyle: FontStyle.italic, color: b.accent),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              Text('You can switch any time from settings.', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
              const SizedBox(height: 20),
            ]),
            for (var i = 0; i < options.length; i++)
              StaggerIn(
                index: i + 5,
                child: Padding(padding: const EdgeInsets.only(bottom: 12), child: options[i]),
              ),
            const SparkleDivider(),
            Center(
              child: TextButton(onPressed: () => ref.read(sessionProvider.notifier).logout(), child: const Text('Sign out')),
            ),
          ],
        ),
      ),
    );
  }
}

class _ChoiceCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String? avatarUrl;
  final String? monogram;
  final bool selected;
  final bool busy;
  final VoidCallback onTap;
  const _ChoiceCard({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    this.avatarUrl,
    this.monogram,
    this.selected = false,
    this.busy = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      onTap: busy ? null : onTap,
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(colors: [b.primary, b.accent]),
            ),
            clipBehavior: Clip.antiAlias,
            child: avatarUrl == null
                ? (monogram == null ? Icon(icon, color: b.onPrimary) : Monogram(name: monogram!, seed: monogram!, radius: 28))
                : Avatar(url: avatarUrl, radius: 28),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          AnimatedSwitcher(
            duration: VelvetMotion.enterSmall,
            child: busy
                ? SizedBox(
                    key: const ValueKey('busy'),
                    width: 24,
                    height: 24,
                    child: ShimmerSkeleton(width: 24, height: 24, borderRadius: BorderRadius.circular(12)),
                  )
                : Icon(selected ? LucideIcons.circleCheck : LucideIcons.arrowUpRight, key: ValueKey(selected), color: b.primary),
          ),
        ],
      ),
    );
  }
}
