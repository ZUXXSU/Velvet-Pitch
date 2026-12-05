import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/uploads/upload_helper.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class KycStatusScreen extends ConsumerStatefulWidget {
  const KycStatusScreen({super.key});
  @override
  ConsumerState<KycStatusScreen> createState() => _KycStatusScreenState();
}

class _KycStatusScreenState extends ConsumerState<KycStatusScreen> {
  String? _busy;

  void _refresh() {
    ref.invalidate(kycProvider);
    ref.invalidate(creatorProfileProvider);
  }

  Future<void> _run(String key, Future<void> Function() action, {String? success}) async {
    if (_busy != null) return;
    setState(() => _busy = key);
    try {
      await action();
      _refresh();
      if (mounted && success != null) showSuccess(context, success);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _openForm(_FormSheet sheet, String success) async {
    final ok = await showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => sheet,
    );
    if (ok == true && mounted) {
      _refresh();
      showSuccess(context, success);
    }
  }

  void _pan() {
    final repo = ref.read(kycRepositoryProvider);
    _openForm(
      _FormSheet(
        title: 'PAN details',
        subtitle: 'Enter your PAN exactly as printed on the card.',
        fields: [
          _FieldSpec(
            'PAN',
            hint: 'ABCDE1234F',
            caps: TextCapitalization.characters,
            maxLength: 10,
            formatters: [FilteringTextInputFormatter.allow(RegExp('[A-Za-z0-9]'))],
          ),
          const _FieldSpec('Name on PAN', caps: TextCapitalization.words),
        ],
        submitLabel: 'Save PAN',
        validate: (v) {
          if (!RegExp(r'^[A-Z]{5}[0-9]{4}[A-Z]$').hasMatch(v[0].toUpperCase())) return 'Enter a valid 10-character PAN';
          if (v[1].isEmpty) return 'Enter the name on your PAN';
          return null;
        },
        onSubmit: (v) => repo.submitPan(pan: v[0].toUpperCase(), nameOnPan: v[1]),
      ),
      'PAN saved',
    );
  }

  void _bank() {
    final repo = ref.read(kycRepositoryProvider);
    final digits = [FilteringTextInputFormatter.digitsOnly];
    _openForm(
      _FormSheet(
        title: 'Bank account',
        subtitle: 'Payouts are sent to this account.',
        fields: [
          const _FieldSpec('Account holder name', caps: TextCapitalization.words),
          _FieldSpec('Account number', keyboard: TextInputType.number, formatters: digits, obscure: true),
          _FieldSpec('Confirm account number', keyboard: TextInputType.number, formatters: digits),
          _FieldSpec(
            'IFSC',
            hint: 'HDFC0001234',
            caps: TextCapitalization.characters,
            maxLength: 11,
            formatters: [FilteringTextInputFormatter.allow(RegExp('[A-Za-z0-9]'))],
          ),
        ],
        submitLabel: 'Save bank account',
        validate: (v) {
          if (v[0].isEmpty) return 'Enter the account holder name';
          if (v[1].length < 6) return 'Enter a valid account number';
          if (v[1] != v[2]) return 'Account numbers do not match';
          if (!RegExp(r'^[A-Z]{4}0[A-Z0-9]{6}$').hasMatch(v[3].toUpperCase())) return 'Enter a valid IFSC';
          return null;
        },
        onSubmit: (v) => repo.saveBank(holderName: v[0], accountNumber: v[1], ifsc: v[3].toUpperCase()),
      ),
      'Bank account saved',
    );
  }

  void _gst() {
    final repo = ref.read(kycRepositoryProvider);
    _openForm(
      _FormSheet(
        title: 'GST (optional)',
        subtitle: 'Only needed if you are GST-registered. You can skip this.',
        fields: [
          _FieldSpec(
            'GSTIN',
            hint: '22AAAAA0000A1Z5',
            caps: TextCapitalization.characters,
            maxLength: 15,
            formatters: [FilteringTextInputFormatter.allow(RegExp('[A-Za-z0-9]'))],
          ),
        ],
        submitLabel: 'Save GSTIN',
        validate: (v) => v[0].length == 15 ? null : 'GSTIN must be 15 characters',
        onSubmit: (v) => repo.saveGst(gstin: v[0].toUpperCase()),
        secondaryLabel: 'Skip — not registered',
        onSecondary: () => repo.saveGst(skip: true),
      ),
      'GST updated',
    );
  }

  Future<void> _digilocker() => _run('aadhaar', () async {
    final url = await ref.read(kycRepositoryProvider).startDigilocker();
    if (!mounted) return;
    await openExternal(context, url);
  });

  Future<void> _cheque() => _run('cheque', () async {
    final f = await chooseAndUpload(context, ref, purpose: UploadPurpose.kycDocument, allowFiles: true);
    if (f == null) return;
    await ref.read(kycRepositoryProvider).uploadDocument(type: 'cancelled_cheque', key: f.key);
    if (mounted) showSnack(context, 'Cancelled cheque uploaded');
  });

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(kycProvider);
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'KYC',
        actions: [CircleIconButton(icon: LucideIcons.refreshCw, tooltip: 'Refresh', onPressed: _refresh)],
      ),
      body: AsyncView<KycOverview>(value: value, onRetry: _refresh, builder: _body),
      bottomNavigationBar: value.value == null || value.value!.overallStatus == 'verified'
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                child: PillButton(
                  label: value.value!.overallStatus == 'pending' ? 'Re-submit for verification' : 'Submit for verification',
                  trailingIcon: LucideIcons.shieldCheck,
                  loading: _busy == 'submit',
                  onPressed: _busy != null
                      ? null
                      : () => _run(
                          'submit',
                          () => ref.read(kycRepositoryProvider).submit(),
                          success: 'Submitted — we will notify you once verified',
                        ),
                ),
              ),
            ),
    );
  }

  Widget _body(KycOverview k) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    KycDoc? doc(String type) {
      for (final d in k.docs) {
        if (d.type == type) return d;
      }
      return null;
    }

    final pan = doc('pan');
    final aadhaar = doc('aadhaar');
    final cheque = doc('cancelled_cheque');
    final bank = doc('bank_account');
    final gst = doc('gst');
    final account = k.payoutAccount;

    return GlassRefresh(
      onRefresh: () async {
        ref.invalidate(creatorProfileProvider);
        ref.invalidate(kycProvider);
        await ref.read(kycProvider.future);
      },
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          GlassCard(
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Verification', style: tt.headlineSmall),
                      const SizedBox(height: 8),
                      StatusChip(status: k.overallStatus),
                      const SizedBox(height: 10),
                      Text(
                        'KYC is required before your first payout. Docs are stored encrypted.',
                        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Image.asset(
                  AppImages.kycShield,
                  width: 96,
                  height: 96,
                  fit: BoxFit.contain,
                  errorBuilder: (_, __, ___) => Icon(LucideIcons.shieldCheck, size: 56, color: b.accent),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _Step(
            icon: LucideIcons.creditCard,
            title: 'PAN card',
            doc: pan,
            detail: pan?.last4 == null ? 'Permanent Account Number' : 'PAN ending ${pan!.last4}',
            actionLabel: _isDone(pan) ? 'Update' : 'Add PAN',
            busy: false,
            onAction: _busy == null ? _pan : null,
          ),
          _Step(
            icon: LucideIcons.idCard,
            title: 'Aadhaar via DigiLocker',
            doc: aadhaar,
            detail: 'Opens DigiLocker in your browser. Approve access, then return to the app and tap Refresh.',
            actionLabel: _isDone(aadhaar) ? 'Reconnect' : 'Open DigiLocker',
            busy: _busy == 'aadhaar',
            onAction: _busy == null ? _digilocker : null,
            secondaryLabel: 'Refresh',
            onSecondary: _refresh,
          ),
          _Step(
            icon: LucideIcons.fileText,
            title: 'Cancelled cheque',
            doc: cheque,
            detail: 'Photo or PDF of a cancelled cheque for your payout account.',
            actionLabel: _isDone(cheque) ? 'Replace' : 'Upload',
            busy: _busy == 'cheque',
            onAction: _busy == null ? _cheque : null,
          ),
          _Step(
            icon: LucideIcons.landmark,
            title: 'Bank account',
            doc: bank,
            detail: account == null ? 'Where your payouts are sent.' : null,
            extra: account == null ? null : _AccountSummary(account: account),
            actionLabel: account == null ? 'Add account' : 'Change',
            busy: false,
            onAction: _busy == null ? _bank : null,
          ),
          _Step(
            icon: LucideIcons.receipt,
            title: 'GST (optional)',
            doc: gst,
            detail: 'Add your GSTIN if registered, or skip.',
            actionLabel: _isDone(gst) ? 'Update' : 'Add / skip',
            busy: false,
            onAction: _busy == null ? _gst : null,
          ),
        ],
      ),
    );
  }

  static bool _isDone(KycDoc? d) => d != null && d.status != 'not_started';
}

class _Step extends StatelessWidget {
  final IconData icon;
  final String title;
  final KycDoc? doc;
  final String? detail;
  final Widget? extra;
  final String actionLabel;
  final bool busy;
  final VoidCallback? onAction;
  final String? secondaryLabel;
  final VoidCallback? onSecondary;

  const _Step({
    required this.icon,
    required this.title,
    required this.doc,
    this.detail,
    this.extra,
    required this.actionLabel,
    required this.busy,
    required this.onAction,
    this.secondaryLabel,
    this.onSecondary,
  });

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final reject = doc?.rejectReason;
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
                child: Icon(icon, size: 20, color: b.onSurface),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.titleLarge?.copyWith(fontSize: 16)),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: FittedBox(fit: BoxFit.scaleDown, child: StatusChip(status: doc?.status ?? 'not_started')),
              ),
            ],
          ),
          if (detail != null) ...[const SizedBox(height: 10), Text(detail!, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant))],
          if (extra != null) ...[const SizedBox(height: 10), extra!],
          if (reject != null && reject.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('Rejected: $reject', style: tt.bodySmall?.copyWith(color: context.tokens.danger.color)),
          ],
          if (doc?.updatedAt != null) ...[
            const SizedBox(height: 6),
            Text('Updated ${fmtAgo(doc!.updatedAt)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
          ],
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              SizedBox(
                width: double.infinity,
                child: PillButton(
                  label: actionLabel,
                  secondary: doc?.status == 'verified',
                  trailingIcon: LucideIcons.arrowUpRight,
                  loading: busy,
                  onPressed: onAction,
                ),
              ),
              if (secondaryLabel != null) ...[
                SizedBox(
                  width: double.infinity,
                  child: PillButton(label: secondaryLabel!, secondary: true, trailingIcon: LucideIcons.refreshCw, onPressed: onSecondary),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _AccountSummary extends StatelessWidget {
  final PayoutAccount account;
  const _AccountSummary({required this.account});
  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: b.surfaceMuted, borderRadius: BorderRadius.circular(20)),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(account.holderName, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.labelLarge),
                const SizedBox(height: 2),
                Text(
                  '•••• ${account.accountLast4}  ·  ${account.ifsc}',
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant, fontFeatures: const [FontFeature.tabularFigures()]),
                ),
              ],
            ),
          ),
          StatusChip(status: account.verified ? 'verified' : 'pending'),
        ],
      ),
    );
  }
}

class _FieldSpec {
  final String label;
  final String? hint;
  final TextInputType? keyboard;
  final TextCapitalization caps;
  final bool obscure;
  final int? maxLength;
  final List<TextInputFormatter>? formatters;
  const _FieldSpec(
    this.label, {
    this.hint,
    this.keyboard,
    this.caps = TextCapitalization.none,
    this.obscure = false,
    this.maxLength,
    this.formatters,
  });
}

class _FormSheet extends StatefulWidget {
  final String title;
  final String? subtitle;
  final List<_FieldSpec> fields;
  final String submitLabel;
  final String? Function(List<String> values)? validate;
  final Future<void> Function(List<String> values) onSubmit;
  final String? secondaryLabel;
  final Future<void> Function()? onSecondary;

  const _FormSheet({
    required this.title,
    this.subtitle,
    required this.fields,
    required this.submitLabel,
    this.validate,
    required this.onSubmit,
    this.secondaryLabel,
    this.onSecondary,
  });

  @override
  State<_FormSheet> createState() => _FormSheetState();
}

class _FormSheetState extends State<_FormSheet> {
  late final List<TextEditingController> _ctrls = [for (final _ in widget.fields) TextEditingController()];
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in _ctrls) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _go(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = errorMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _submit() {
    final values = [for (final c in _ctrls) c.text.trim()];
    final err = widget.validate?.call(values);
    if (err != null) {
      setState(() => _error = err);
      return;
    }
    _go(() => widget.onSubmit(values));
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return SingleChildScrollView(
      child: VelvetSheet(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(widget.title, style: tt.headlineSmall),
            if (widget.subtitle != null) ...[
              const SizedBox(height: 6),
              Text(widget.subtitle!, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
            ],
            const SizedBox(height: 16),
            for (var i = 0; i < widget.fields.length; i++) ...[
              PillInput(
                controller: _ctrls[i],
                label: widget.fields[i].label,
                hint: widget.fields[i].hint,
                keyboardType: widget.fields[i].keyboard,
                textCapitalization: widget.fields[i].caps,
                obscureText: widget.fields[i].obscure,
                maxLength: widget.fields[i].maxLength,
                inputFormatters: widget.fields[i].formatters,
                enabled: !_busy,
                textInputAction: i == widget.fields.length - 1 ? TextInputAction.done : TextInputAction.next,
              ),
              const SizedBox(height: 12),
            ],
            if (_error != null) ...[
              Text(_error!, style: tt.bodySmall?.copyWith(color: context.tokens.danger.color)),
              const SizedBox(height: 12),
            ],
            PillButton(label: widget.submitLabel, trailingIcon: LucideIcons.check, loading: _busy, onPressed: _busy ? null : _submit),
            if (widget.secondaryLabel != null) ...[
              const SizedBox(height: 8),
              PillButton(
                label: widget.secondaryLabel!,
                secondary: true,
                trailingIcon: LucideIcons.arrowRight,
                onPressed: _busy ? null : () => _go(widget.onSecondary!),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
