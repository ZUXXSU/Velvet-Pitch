import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers/providers.dart';
import '../theme/velvet_tokens.dart';
import '../util/feedback.dart';
import '../widgets/velvet/velvet.dart';
import '../widgets/common.dart';

Future<bool> showMfaSheet(BuildContext context, String mfaToken) async {
  final ok = await showModalBottomSheet<bool>(
    context: context,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (_) => MfaSheet(mfaToken: mfaToken),
  );
  return ok == true;
}

class MfaSheet extends ConsumerStatefulWidget {
  final String mfaToken;
  const MfaSheet({super.key, required this.mfaToken});
  @override
  ConsumerState<MfaSheet> createState() => _MfaSheetState();
}

class _MfaSheetState extends ConsumerState<MfaSheet> {
  final _code = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _verify() async {
    if (_code.text.length != 6 || _busy) return;
    setState(() => _busy = true);
    try {
      await ref.read(sessionProvider.notifier).verifyMfa(mfaToken: widget.mfaToken, code: _code.text);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Two-factor verification', style: tt.headlineSmall),
          const SizedBox(height: 4),
          Text(
            'Enter the 6-digit code from your authenticator app.',
            style: tt.bodyLarge?.copyWith(color: context.velvet.onSurfaceVariant),
          ),
          const SizedBox(height: 16),
          PillInput(
            controller: _code,
            hint: '6-digit code',
            leadingIcon: LucideIcons.shieldCheck,
            keyboardType: TextInputType.number,
            autofocus: true,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
            onChanged: (v) {
              setState(() {});
              if (v.length == 6) _verify();
            },
          ),
          const SizedBox(height: 16),
          PillButton(label: 'Verify', trailingIcon: LucideIcons.check, loading: _busy, onPressed: _code.text.length == 6 ? _verify : null),
        ],
      ),
    );
  }
}
