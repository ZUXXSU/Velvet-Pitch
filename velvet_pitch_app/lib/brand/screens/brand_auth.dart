import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/router/routes.dart';
import 'package:velvet_pitch_app/shared/auth/otp_args.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/util/feedback.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

final _emailRe = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
final _gstinRe = RegExp(r'^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$');

bool _isEmail(String v) => _emailRe.hasMatch(v.trim());

Widget _headline(BuildContext context, String before, String accent, [String after = '']) {
  final tt = Theme.of(context).textTheme;
  return RichText(
    text: TextSpan(
      style: tt.displaySmall?.copyWith(color: context.velvet.onSurface),
      children: [
        TextSpan(text: before),
        TextSpan(
          text: accent,
          style: TextStyle(fontStyle: FontStyle.italic, color: context.velvet.accent),
        ),
        TextSpan(text: after),
      ],
    ),
  );
}

class BrandSignupScreen extends ConsumerStatefulWidget {
  const BrandSignupScreen({super.key});
  @override
  ConsumerState<BrandSignupScreen> createState() => _BrandSignupScreenState();
}

class _BrandSignupScreenState extends ConsumerState<BrandSignupScreen> {
  final _co = TextEditingController();
  final _gst = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _pw = TextEditingController();
  final _pw2 = TextEditingController();
  bool _hide = true;
  bool _busy = false;
  final _errors = <String, String?>{};

  @override
  void dispose() {
    for (final c in [_co, _gst, _email, _phone, _pw, _pw2]) {
      c.dispose();
    }
    super.dispose();
  }

  bool _validate() {
    final gst = _gst.text.trim().toUpperCase();
    final phone = _phone.text.trim();
    final e = <String, String?>{
      'co': _co.text.trim().length < 2 ? 'Enter your company / brand name' : null,
      'gst': _gstinRe.hasMatch(gst) ? null : 'Enter a valid 15-character GSTIN',
      'email': _isEmail(_email.text) ? null : 'Enter a valid work email',
      'phone': RegExp(r'^[6-9][0-9]{9}$').hasMatch(phone) ? null : 'Enter a 10-digit mobile number',
      'pw': _pw.text.length < 8 ? 'Use at least 8 characters' : null,
      'pw2': _pw2.text != _pw.text ? "Passwords don't match" : null,
    };
    setState(
      () => _errors
        ..clear()
        ..addAll(e),
    );
    return e.values.every((v) => v == null);
  }

  Future<void> _submit() async {
    if (!_validate()) return;
    setState(() => _busy = true);
    final email = _email.text.trim();
    try {
      final sent = await ref
          .read(sessionProvider.notifier)
          .signupBrand(
            BrandSignup(
              companyName: _co.text.trim(),
              gstin: _gst.text.trim().toUpperCase(),
              workEmail: email,
              phone: '+91${_phone.text.trim()}',
              password: _pw.text,
            ),
          );
      if (!mounted) return;
      context.push(
        Routes.otp,
        extra: OtpArgs(sent: sent, identifier: email, roleHint: 'brand_member', purpose: 'signup'),
      );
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
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Brand signup'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          _headline(context, 'Set up your ', 'brand'),
          const SizedBox(height: 4),
          Text("We'll verify your work email with a one-time code.", style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
          const SizedBox(height: 24),
          PillInput(
            controller: _co,
            label: 'Company / brand name',
            leadingIcon: LucideIcons.store,
            textCapitalization: TextCapitalization.words,
            textInputAction: TextInputAction.next,
            errorText: _errors['co'],
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _gst,
            label: 'GSTIN',
            hint: '22AAAAA0000A1Z5',
            leadingIcon: LucideIcons.receipt,
            textCapitalization: TextCapitalization.characters,
            inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9A-Za-z]')), LengthLimitingTextInputFormatter(15)],
            textInputAction: TextInputAction.next,
            errorText: _errors['gst'],
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _email,
            label: 'Work email',
            leadingIcon: LucideIcons.mail,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            errorText: _errors['email'],
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _phone,
            label: 'Contact number',
            prefixText: '+91 ',
            keyboardType: TextInputType.phone,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
            textInputAction: TextInputAction.next,
            errorText: _errors['phone'],
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _pw,
            label: 'Password',
            leadingIcon: LucideIcons.lock,
            obscureText: _hide,
            trailingIcon: _hide ? LucideIcons.eye : LucideIcons.eyeOff,
            trailingInk: false,
            onTrailing: () => setState(() => _hide = !_hide),
            textInputAction: TextInputAction.next,
            errorText: _errors['pw'],
          ),
          const SizedBox(height: 12),
          PillInput(
            controller: _pw2,
            label: 'Confirm password',
            leadingIcon: LucideIcons.lock,
            obscureText: _hide,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => _submit(),
            errorText: _errors['pw2'],
          ),
          const SizedBox(height: 24),
          PillButton(label: 'Continue', trailingIcon: LucideIcons.arrowRight, loading: _busy, onPressed: _submit),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Flexible(
                child: Text('Already have an account? ', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
              ),
              TextButton(onPressed: () => context.go(Routes.welcome), child: const Text('Log in')),
            ],
          ),
        ],
      ),
    );
  }
}
