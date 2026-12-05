import 'package:flutter/material.dart';
import '../../core/push/push_service.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/network/api_exception.dart';
import '../../core/providers/providers.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class ApplySheet extends ConsumerStatefulWidget {
  final Campaign campaign;
  const ApplySheet({super.key, required this.campaign});
  @override
  ConsumerState<ApplySheet> createState() => _ApplySheetState();
}

class _ApplySheetState extends ConsumerState<ApplySheet> {
  final _note = TextEditingController();
  bool _submitting = false;
  String? _error;
  ApplyResult? _result;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  String _resetMsg(DateTime? resetsOn) => 'Not enough credits — resets on ${fmtDate(resetsOn)}';

  Future<void> _apply(Credits credits) async {
    if (_submitting) return;
    final id = widget.campaign.id;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final note = _note.text.trim();
      final res = await ref.read(campaignsRepositoryProvider).apply(id, note: note.isEmpty ? null : note);
      ref.invalidate(creditsProvider);
      ref.invalidate(creatorApplicationsProvider);
      ref.invalidate(campaignProvider(id));
      ref.invalidate(campaignFeedProvider);
      if (!mounted) return;
      setState(() => _result = res);
      showSuccess(context, 'Application sent');
      await Future<void>.delayed(const Duration(milliseconds: 1800));
      if (!mounted) return;
      final push = ref.read(pushServiceProvider);
      final root = Navigator.of(context, rootNavigator: true).context;
      Navigator.of(context).pop();
      if (root.mounted) push.maybePromptAfterAction(root);
    } catch (e) {
      final ex = ApiException.from(e);
      if (!mounted) return;
      switch (ex.code) {
        case ApiException.insufficientCredits:
          final raw = ex.details['resetsOn'];
          final resetsOn = (raw == null ? null : DateTime.tryParse(raw.toString())) ?? credits.resetsOn;
          setState(() => _error = _resetMsg(resetsOn));
          ref.invalidate(creditsProvider);
        case ApiException.alreadyApplied:
          setState(() => _error = "You've already applied to this campaign.");
          ref.invalidate(campaignProvider(id));
        default:
          setState(() => _error = ex.message);
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final credits = ref.watch(creditsProvider);
    return VelvetSheet(
      child: _result != null
          ? _success(context, _result!)
          : AsyncView<Credits>(
              value: credits,
              onRetry: () => ref.invalidate(creditsProvider),
              loading: const LoadingView(count: 1),
              builder: (cr) => _form(context, cr),
            ),
    );
  }

  Widget _success(BuildContext context, ApplyResult r) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Center(
          child: Image.asset(
            AppImages.applySuccess,
            height: 160,
            fit: BoxFit.contain,
            errorBuilder: (_, __, ___) => Icon(LucideIcons.checkCircle2, size: 72, color: b.success),
          ),
        ),
        const SizedBox(height: 16),
        Text('Application sent!', textAlign: TextAlign.center, style: tt.headlineSmall),
        const SizedBox(height: 6),
        Text(
          '${r.creditsCharged} credits used · ${r.balanceAfter} left this month',
          textAlign: TextAlign.center,
          style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant),
        ),
        const SizedBox(height: 20),
        PillButton(label: 'Done', trailingIcon: LucideIcons.check, onPressed: () => Navigator.of(context).pop()),
      ],
    );
  }

  Widget _form(BuildContext context, Credits cr) {
    final b = context.velvet;
    final t = context.tokens;
    final tt = Theme.of(context).textTheme;
    final cost = widget.campaign.creditCost;
    final ok = cr.balance >= cost;
    final error = _error ?? (ok ? null : _resetMsg(cr.resetsOn));
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Apply to campaign', style: tt.headlineSmall),
        const SizedBox(height: 4),
        Text(widget.campaign.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(color: b.surfaceMuted, borderRadius: BorderRadius.circular(24)),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(color: b.surfaceSolid, shape: BoxShape.circle),
                child: Icon(LucideIcons.sparkles, color: ok ? b.warning : t.danger.color),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('$cost credits', maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleLarge?.copyWith(fontSize: 16)),
                    Text(
                      ok ? 'You have ${cr.balance} credits · after: ${cr.balance - cost}' : 'You have ${cr.balance} credits',
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        Padding(
          padding: const EdgeInsets.only(left: 4),
          child: Text('Free credits reset on ${fmtDate(cr.resetsOn)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
        ),
        const SizedBox(height: 16),
        PillInput(controller: _note, maxLines: 4, hint: 'Add a note for the brand (optional)', enabled: !_submitting),
        if (error != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: t.danger.container, borderRadius: BorderRadius.circular(20)),
            child: Row(
              children: [
                Icon(LucideIcons.alertCircle, color: t.danger.onContainer),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(error, style: TextStyle(color: t.danger.onContainer)),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 16),
        PillButton(
          label: 'Confirm application',
          trailingIcon: LucideIcons.check,
          loading: _submitting,
          onPressed: ok ? () => _apply(cr) : null,
        ),
      ],
    );
  }
}
