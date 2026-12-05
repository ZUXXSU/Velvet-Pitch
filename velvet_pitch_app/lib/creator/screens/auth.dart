import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/auth/google_sign_in_button.dart';
import '../../shared/auth/otp_args.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/velvet/velvet.dart';

String _phoneDigits(String raw) {
  var d = raw.replaceAll(RegExp(r'\D'), '');
  if (d.length == 12 && d.startsWith('91')) d = d.substring(2);
  if (d.length == 11 && d.startsWith('0')) d = d.substring(1);
  return d;
}

bool _validEmail(String v) => RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v.trim());

class CreatorSignupScreen extends ConsumerStatefulWidget {
  const CreatorSignupScreen({super.key});
  @override
  ConsumerState<CreatorSignupScreen> createState() => _CreatorSignupScreenState();
}

class _CreatorSignupScreenState extends ConsumerState<CreatorSignupScreen> {
  final _name = TextEditingController();
  final _ig = TextEditingController();
  final _yt = TextEditingController();
  final _email = TextEditingController();
  final _wa = TextEditingController();
  double _years = 2;
  bool _submitting = false;
  Map<String, String> _errors = const {};

  @override
  void dispose() {
    for (final c in [_name, _ig, _yt, _email, _wa]) {
      c.dispose();
    }
    super.dispose();
  }

  Map<String, String> _validate() {
    final e = <String, String>{};
    if (_name.text.trim().length < 2) e['name'] = 'Enter your full name';
    if (_ig.text.trim().replaceFirst('@', '').isEmpty) e['ig'] = 'Instagram handle is required';
    if (!_validEmail(_email.text)) e['email'] = 'Enter a valid email';
    if (_phoneDigits(_wa.text).length != 10) e['wa'] = 'Enter a valid 10-digit WhatsApp number';
    return e;
  }

  Future<void> _submit() async {
    if (_submitting) return;
    final errors = _validate();
    setState(() => _errors = errors);
    if (errors.isNotEmpty) return;
    FocusScope.of(context).unfocus();
    setState(() => _submitting = true);
    final whatsapp = '+91${_phoneDigits(_wa.text)}';
    final yt = _yt.text.trim();
    try {
      final sent = await ref
          .read(sessionProvider.notifier)
          .signupCreator(
            CreatorSignup(
              name: _name.text.trim(),
              instagram: _ig.text.trim().replaceFirst('@', ''),
              youtube: yt.isEmpty ? null : yt,
              email: _email.text.trim(),
              whatsapp: whatsapp,
              yearsExperience: _years.round(),
            ),
          );
      if (!mounted) return;
      context.push(
        Routes.otp,
        extra: OtpArgs(sent: sent, identifier: whatsapp, roleHint: 'creator', purpose: 'signup'),
      );
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Sign up'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          Text(
            'Stage 1',
            style: tt.labelLarge?.copyWith(color: b.accent, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text('Basic info', style: tt.headlineMedium),
          const SizedBox(height: 4),
          Text('KYC + bank details come later, at your first payout.', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
          const SizedBox(height: 20),
          PillInput(
            controller: _name,
            label: 'Full name',
            hint: 'Your name',
            leadingIcon: LucideIcons.user,
            textCapitalization: TextCapitalization.words,
            textInputAction: TextInputAction.next,
            errorText: _errors['name'],
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _ig,
            label: 'Instagram handle',
            hint: '@yourhandle',
            leadingIcon: LucideIcons.camera,
            textInputAction: TextInputAction.next,
            errorText: _errors['ig'],
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _yt,
            label: 'YouTube (optional)',
            hint: 'Channel link or handle',
            leadingIcon: LucideIcons.playCircle,
            textInputAction: TextInputAction.next,
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _email,
            label: 'Email',
            hint: 'you@example.com',
            leadingIcon: LucideIcons.mail,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            errorText: _errors['email'],
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _wa,
            label: 'WhatsApp number',
            hint: '98765 43210',
            prefixText: '+91 ',
            leadingIcon: LucideIcons.messageCircle,
            keyboardType: TextInputType.phone,
            inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9 ]')), LengthLimitingTextInputFormatter(12)],
            errorText: _errors['wa'],
          ),
          const SizedBox(height: 16),
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text('Years of experience', style: tt.titleLarge?.copyWith(fontSize: 16))),
                    Text('${_years.round()}${_years >= 15 ? '+' : ''}', style: tt.titleLarge?.copyWith(color: b.accent)),
                  ],
                ),
                Slider(
                  value: _years,
                  min: 0,
                  max: 15,
                  divisions: 15,
                  label: '${_years.round()}',
                  onChanged: (v) => setState(() => _years = v),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          PillButton(label: 'Continue', trailingIcon: LucideIcons.arrowRight, loading: _submitting, onPressed: _submit),
          const SizedBox(height: 12),
          GoogleSignInButton(roleHint: 'creator', secondary: true, enabled: !_submitting),
          const SizedBox(height: 8),
          Center(
            child: TextButton(onPressed: () => context.go(Routes.welcome), child: const Text('I already have an account')),
          ),
        ],
      ),
    );
  }
}

class OtpScreen extends ConsumerStatefulWidget {
  final OtpArgs args;
  const OtpScreen({super.key, required this.args});
  @override
  ConsumerState<OtpScreen> createState() => _OtpScreenState();
}

class _OtpScreenState extends ConsumerState<OtpScreen> {
  static const _len = 6;
  final _code = TextEditingController();
  final _focus = FocusNode();
  late OtpSent _sent = widget.args.sent;
  Timer? _timer;
  int _left = 0;
  bool _verifying = false;
  bool _resending = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _startTimer(_sent.resendAfterSec);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _code.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _startTimer(int seconds) {
    _timer?.cancel();
    _left = seconds;
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return t.cancel();
      if (_left <= 1) {
        t.cancel();
        setState(() => _left = 0);
      } else {
        setState(() => _left--);
      }
    });
  }

  Future<void> _verify() async {
    final code = _code.text.trim();
    if (code.length != _len) {
      setState(() => _error = 'Enter the 6-digit code');
      return;
    }
    if (_verifying) return;
    setState(() {
      _verifying = true;
      _error = null;
    });
    try {
      await ref.read(sessionProvider.notifier).verifyOtp(otpId: _sent.otpId, code: code);
      if (mounted) context.go(ref.read(sessionProvider).home);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorMessage(e);
        _code.clear();
      });
      _focus.requestFocus();
    } finally {
      if (mounted) setState(() => _verifying = false);
    }
  }

  Future<void> _resend() async {
    if (_resending || _left > 0) return;
    setState(() {
      _resending = true;
      _error = null;
    });
    try {
      final sent = await ref
          .read(sessionProvider.notifier)
          .sendOtp(
            channel: _sent.channel,
            identifier: widget.args.identifier,
            purpose: widget.args.purpose,
            roleHint: widget.args.roleHint,
          );
      if (!mounted) return;
      setState(() {
        _sent = sent;
        _code.clear();
        _startTimer(sent.resendAfterSec);
      });
      showSnack(context, 'New code sent to ${sent.maskedTarget}');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _resending = false);
    }
  }

  String get _channelLabel => switch (_sent.channel) {
    'email' => 'email',
    'sms' => 'phone',
    _ => 'WhatsApp',
  };

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final t = context.tokens;
    final tt = Theme.of(context).textTheme;
    final code = _code.text;
    final mm = (_left ~/ 60).toString();
    final ss = (_left % 60).toString().padLeft(2, '0');
    return GradientScaffold(
      appBar: const VelvetAppBar(),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          Text('Verify $_channelLabel', style: tt.headlineMedium),
          const SizedBox(height: 6),
          Text('Enter the 6-digit code sent to ${_sent.maskedTarget}', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
          const SizedBox(height: 28),
          SizedBox(
            height: 64,
            child: Stack(
              children: [
                Positioned.fill(
                  child: Opacity(
                    opacity: 0,
                    child: TextField(
                      controller: _code,
                      focusNode: _focus,
                      autofocus: true,
                      keyboardType: TextInputType.number,
                      autofillHints: const [AutofillHints.oneTimeCode],
                      maxLength: _len,
                      showCursor: false,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: const InputDecoration(counterText: '', border: InputBorder.none),
                      onChanged: (v) {
                        setState(() => _error = null);
                        if (v.length == _len) _verify();
                      },
                    ),
                  ),
                ),
                IgnorePointer(
                  child: Row(
                    children: [
                      for (var i = 0; i < _len; i++) ...[
                        if (i > 0) const SizedBox(width: 8),
                        Expanded(
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 150),
                            height: 64,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: b.surfaceSolid,
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(
                                color: _error != null
                                    ? t.danger.color
                                    : i == code.length && _focus.hasFocus
                                    ? b.accent
                                    : Colors.transparent,
                                width: 1.5,
                              ),
                            ),
                            child: Text(i < code.length ? code[i] : '', style: tt.headlineSmall?.copyWith(color: b.onSurface)),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Row(
              children: [
                Icon(LucideIcons.alertCircle, size: 16, color: t.danger.color),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(_error!, style: tt.bodySmall?.copyWith(color: t.danger.color)),
                ),
              ],
            ),
          ],
          const SizedBox(height: 24),
          PillButton(
            label: 'Verify & continue',
            trailingIcon: LucideIcons.check,
            loading: _verifying,
            onPressed: code.length == _len ? _verify : null,
          ),
          const SizedBox(height: 12),
          Center(
            child: TextButton(
              onPressed: _left > 0 || _resending ? null : _resend,
              child: Text(
                _resending
                    ? 'Sending…'
                    : _left > 0
                    ? 'Resend code in $mm:$ss'
                    : 'Resend code',
              ),
            ),
          ),
        ],
      ),
    );
  }
}
