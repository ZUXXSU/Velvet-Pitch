import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/util/feedback.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';

class RequestVelvetSheet extends ConsumerStatefulWidget {
  const RequestVelvetSheet({super.key});

  static Future<void> show(BuildContext c) => showModalBottomSheet<void>(
    context: c,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (_) => const RequestVelvetSheet(),
  );

  @override
  ConsumerState<RequestVelvetSheet> createState() => _RequestVelvetSheetState();
}

class _RequestVelvetSheetState extends ConsumerState<RequestVelvetSheet> {
  final _brief = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _brief.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final brief = _brief.text.trim();
    if (brief.length < 20) {
      setState(() => _error = 'Tell us a little more (at least 20 characters).');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(brandCampaignsRepositoryProvider).requestVelvet(brief);
      if (!mounted) return;
      showSuccess(context, 'Request sent. Our team will reach out within 24h.');
      Navigator.pop(context);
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
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(color: b.accentSoft, shape: BoxShape.circle),
                child: Icon(LucideIcons.headphones, color: b.accent),
              ),
              const SizedBox(width: 12),
              Expanded(child: Text('Ask Velvet Pitch to build it for you', style: tt.headlineSmall)),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            'Skip the form. Our campaign specialists draft the brief, source creators, and hand you a ready-to-approve plan.',
            style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant),
          ),
          const SizedBox(height: 16),
          PillInput(
            controller: _brief,
            label: 'Brief in your own words',
            hint: "What are you launching? Who's the audience? Any must-haves?",
            maxLines: 5,
            textCapitalization: TextCapitalization.sentences,
            errorText: _error,
            enabled: !_busy,
          ),
          const SizedBox(height: 16),
          PillButton(label: 'Send to Velvet Pitch team', trailingIcon: LucideIcons.send, loading: _busy, onPressed: _send),
        ],
      ),
    );
  }
}
