import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/util/feedback.dart';
import 'package:velvet_pitch_app/shared/widgets/async_view.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';

class DelegateSheet extends ConsumerStatefulWidget {
  final String campaignId;
  const DelegateSheet({super.key, required this.campaignId});

  static Future<void> show(BuildContext c, {required String campaignId}) => showModalBottomSheet<void>(
    context: c,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (_) => DelegateSheet(campaignId: campaignId),
  );

  @override
  ConsumerState<DelegateSheet> createState() => _DelegateSheetState();
}

class _DelegateSheetState extends ConsumerState<DelegateSheet> {
  bool _loaded = false;
  bool _delegate = false;
  bool _autoApprove = false;
  double _minEngagement = 3;
  int _minFollowers = 10000;
  int _minTrust = 70;
  bool _saving = false;

  void _load(DelegationRules r) {
    if (_loaded) return;
    _loaded = true;
    _delegate = r.delegateToVelvet;
    _autoApprove = r.autoApprove;
    _minEngagement = (r.minEngagement ?? _minEngagement).clamp(0, 15).toDouble();
    _minFollowers = (r.minFollowers ?? _minFollowers).clamp(1000, 500000).toInt();
    _minTrust = (r.minTrustScore ?? _minTrust).clamp(0, 100).toInt();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref
          .read(brandCampaignsRepositoryProvider)
          .saveDelegation(
            widget.campaignId,
            DelegationRules(
              delegateToVelvet: _delegate,
              autoApprove: _autoApprove,
              minEngagement: _autoApprove ? double.parse(_minEngagement.toStringAsFixed(1)) : null,
              minFollowers: _autoApprove ? _minFollowers : null,
              minTrustScore: _autoApprove ? _minTrust : null,
            ),
          );
      ref.invalidate(delegationProvider(widget.campaignId));
      if (!mounted) return;
      showSnack(context, 'Delegation rules saved');
      Navigator.pop(context);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final rules = ref.watch(delegationProvider(widget.campaignId));
    return VelvetSheet(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.8),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Delegate approvals to Velvet Pitch', style: tt.headlineSmall),
              const SizedBox(height: 6),
              Text(
                'Let our team shortlist creators for you — with rules you set.',
                style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant),
              ),
              const SizedBox(height: 16),
              AsyncView<DelegationRules>(
                value: rules,
                onRetry: () => ref.invalidate(delegationProvider(widget.campaignId)),
                builder: (r) {
                  _load(r);
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _switch(
                        'Delegate manual approvals',
                        'Velvet Pitch team reviews each applicant',
                        _delegate,
                        (v) => setState(() => _delegate = v),
                      ),
                      const SizedBox(height: 8),
                      _switch(
                        'Auto-approve matching creators',
                        'Skip manual review if all rules pass',
                        _autoApprove,
                        (v) => setState(() => _autoApprove = v),
                      ),
                      if (_autoApprove) ...[
                        const SizedBox(height: 16),
                        Text('Rules', style: tt.titleLarge),
                        const SizedBox(height: 8),
                        _rule(
                          'Min engagement %',
                          '${_minEngagement.toStringAsFixed(1)}%',
                          Slider(
                            value: _minEngagement,
                            min: 0,
                            max: 15,
                            divisions: 30,
                            label: '${_minEngagement.toStringAsFixed(1)}%',
                            onChanged: (v) => setState(() => _minEngagement = v),
                          ),
                        ),
                        _rule(
                          'Min followers',
                          formatCount(_minFollowers),
                          Slider(
                            value: _minFollowers.toDouble(),
                            min: 1000,
                            max: 500000,
                            divisions: 50,
                            label: formatCount(_minFollowers),
                            onChanged: (v) => setState(() => _minFollowers = v.round()),
                          ),
                        ),
                        _rule(
                          'Min trust score',
                          '$_minTrust',
                          Slider(
                            value: _minTrust.toDouble(),
                            min: 0,
                            max: 100,
                            divisions: 20,
                            label: '$_minTrust',
                            onChanged: (v) => setState(() => _minTrust = v.round()),
                          ),
                        ),
                      ],
                      const SizedBox(height: 16),
                      PillButton(label: 'Save delegation rules', trailingIcon: LucideIcons.check, loading: _saving, onPressed: _save),
                    ],
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _switch(String title, String sub, bool value, ValueChanged<bool> onChanged) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      blur: false,
      shadow: false,
      color: b.surfaceMuted,
      padding: const EdgeInsets.fromLTRB(16, 10, 8, 10),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: tt.titleMedium),
                Text(sub, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
              ],
            ),
          ),
          Switch.adaptive(value: value, onChanged: _saving ? null : onChanged),
        ],
      ),
    );
  }

  Widget _rule(String k, String v, Widget slider) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        child: Row(
          children: [
            Expanded(child: Text(k, maxLines: 1, overflow: TextOverflow.ellipsis)),
            const SizedBox(width: 8),
            Text(v, style: const TextStyle(fontWeight: FontWeight.w700)),
          ],
        ),
      ),
      slider,
    ],
  );
}
