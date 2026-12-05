import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/uploads/upload_helper.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'trustsafety_models.dart';
import 'trustsafety_providers.dart';
import 'trustsafety_repository.dart';
import 'trustsafety_widgets.dart';

class TrustVerifyScreen extends ConsumerStatefulWidget {
  const TrustVerifyScreen({super.key});
  @override
  ConsumerState<TrustVerifyScreen> createState() => _TrustVerifyScreenState();
}

class _TrustVerifyScreenState extends ConsumerState<TrustVerifyScreen> {
  static const _docTypes = [('gst_certificate', 'GST certificate'), ('cin', 'Incorporation (CIN)'), ('trade', 'Trade document')];
  final _gstin = TextEditingController();
  final _cin = TextEditingController();
  final _legal = TextEditingController();
  final List<BrandDocument> _docs = [];
  Timer? _debounce;
  GstinCheck? _check;
  bool _checking = false;
  String? _busy;

  @override
  void dispose() {
    _debounce?.cancel();
    _gstin.dispose();
    _cin.dispose();
    _legal.dispose();
    super.dispose();
  }

  void _onGstin(String v) {
    _debounce?.cancel();
    final g = v.trim().toUpperCase();
    if (g.length < 15) {
      setState(() => _check = null);
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 400), () async {
      setState(() => _checking = true);
      try {
        final r = await ref.read(trustSafetyRepositoryProvider).checkGstin(g);
        if (mounted && _gstin.text.trim().toUpperCase() == g) setState(() => _check = r);
      } catch (_) {
      } finally {
        if (mounted) setState(() => _checking = false);
      }
    });
  }

  Future<void> _upload(String type) async {
    if (_busy != null) return;
    setState(() => _busy = type);
    try {
      final f = await chooseAndUpload(context, ref, purpose: 'brand_document', allowFiles: true, allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png']);
      if (f != null && mounted) setState(() => _docs.add(BrandDocument(type: type, key: f.key, name: f.name)));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _submit() async {
    final gstin = _gstin.text.trim().toUpperCase();
    final cin = _cin.text.trim().toUpperCase();
    if (_check?.valid != true) return showSnack(context, 'Enter a valid GSTIN first');
    if (cin.isNotEmpty && !RegExp(r'^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$').hasMatch(cin)) return showSnack(context, 'CIN must look like U74999MH2020PTC123456');
    if (_docs.isEmpty) return showSnack(context, 'Upload at least one document');
    setState(() => _busy = 'submit');
    try {
      final r = await ref
          .read(trustSafetyRepositoryProvider)
          .submitVerification(gstin: gstin, cin: cin.isEmpty ? null : cin, legalName: _legal.text.trim().isEmpty ? null : _legal.text.trim(), documents: List.of(_docs));
      ref.invalidate(brandVerificationProvider);
      if (mounted) {
        setState(_docs.clear);
        showSuccess(context, r.status == 'auto_approved' ? 'Verified instantly' : 'Submitted for review');
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(brandVerificationProvider);
    final s = value.value;
    final canSubmit = s != null && !s.verified && s.latest?.status != 'pending';
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Verify brand',
        actions: [CircleIconButton(icon: LucideIcons.refreshCw, tooltip: 'Refresh', onPressed: () => ref.invalidate(brandVerificationProvider))],
      ),
      body: AsyncView<BrandVerificationStatus>(value: value, onRetry: () => ref.invalidate(brandVerificationProvider), builder: _body),
      bottomNavigationBar: !canSubmit
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                child: PillButton(label: 'Submit for verification', trailingIcon: LucideIcons.shieldCheck, loading: _busy == 'submit', onPressed: _busy == null ? _submit : null),
              ),
            ),
    );
  }

  Widget _body(BrandVerificationStatus s) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final t = context.tokens;
    final l = s.latest;
    final status = s.verified ? 'verified' : (l?.status ?? 'not_started');
    final (SemanticColor sc, String label) = switch (status) {
      'verified' || 'approved' || 'auto_approved' => (t.success, 'Verified'),
      'pending' => (t.warning, 'Under review'),
      'rejected' => (t.danger, 'Rejected'),
      _ => (t.neutral, 'Not verified'),
    };
    final editable = !s.verified && l?.status != 'pending';
    return GlassRefresh(
      onRefresh: () => ref.refresh(brandVerificationProvider.future),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: StaggerIn.list([
          GlassCard(
            child: Row(
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(color: sc.container, shape: BoxShape.circle),
                  child: Icon(s.verified ? LucideIcons.badgeCheck : LucideIcons.shieldCheck, color: sc.color),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Brand verification', style: tt.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                      const SizedBox(height: 6),
                      TrustChip(label: label, color: sc),
                      const SizedBox(height: 6),
                      Text(
                        s.verified ? 'Creators see a verified badge on your campaigns.' : 'A valid GSTIN plus documents usually verifies you in minutes.',
                        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (l != null && l.status == 'rejected' && l.reason != null) ...[
            const SizedBox(height: 12),
            GlassCard(blur: false, child: Text('Reason: ${l.reason}', style: tt.bodyMedium?.copyWith(color: t.danger.color))),
          ],
          if (l != null && !editable) ...[
            const SizedBox(height: 12),
            GlassCard(
              blur: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('GSTIN ${l.gstin}', style: tt.titleSmall),
                  if (l.cin != null) Text('CIN ${l.cin}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                  const SizedBox(height: 8),
                  for (final d in l.documents) Text('• ${d.name}', style: tt.bodySmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                  if (l.createdAt != null) ...[const SizedBox(height: 6), Text('Submitted ${fmtDay(l.createdAt)}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant))],
                ],
              ),
            ),
          ],
          if (editable) ...[
            const SizedBox(height: 12),
            GlassCard(
              blur: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Business details', style: tt.titleMedium),
                  const SizedBox(height: 12),
                  PillInput(
                    controller: _gstin,
                    label: 'GSTIN',
                    hint: '27AAPFU0939F1ZV',
                    maxLength: 15,
                    textCapitalization: TextCapitalization.characters,
                    inputFormatters: [FilteringTextInputFormatter.allow(RegExp('[A-Za-z0-9]'))],
                    onChanged: _onGstin,
                    errorText: _check != null && !_check!.valid ? (_check!.reason ?? 'Invalid GSTIN') : null,
                  ),
                  AnimatedSwitcher(
                    duration: const Duration(milliseconds: 240),
                    child: _checking
                        ? const Padding(key: ValueKey('c'), padding: EdgeInsets.only(top: 6), child: Align(alignment: Alignment.centerLeft, child: LoadingDots()))
                        : _check?.valid == true
                        ? Padding(
                            key: const ValueKey('ok'),
                            padding: const EdgeInsets.only(top: 6),
                            child: Align(
                              alignment: Alignment.centerLeft,
                              child: PopIn(child: TrustChip(label: 'Valid · state ${_check!.stateCode ?? ''}', color: t.success, icon: LucideIcons.check)),
                            ),
                          )
                        : const SizedBox.shrink(key: ValueKey('n')),
                  ),
                  const SizedBox(height: 12),
                  PillInput(
                    controller: _cin,
                    label: 'CIN (optional)',
                    hint: 'U74999MH2020PTC123456',
                    maxLength: 21,
                    textCapitalization: TextCapitalization.characters,
                    inputFormatters: [FilteringTextInputFormatter.allow(RegExp('[A-Za-z0-9]'))],
                  ),
                  const SizedBox(height: 12),
                  PillInput(controller: _legal, label: 'Legal name (optional)', textCapitalization: TextCapitalization.words),
                ],
              ),
            ),
            const SizedBox(height: 12),
            GlassCard(
              blur: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Documents', style: tt.titleMedium),
                  const SizedBox(height: 4),
                  Text('PDF, JPG or PNG. Stored privately.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                  const SizedBox(height: 12),
                  for (var i = 0; i < _docs.length; i++)
                    PopIn(
                      child: Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Row(
                          children: [
                            Icon(LucideIcons.fileCheck, size: 18, color: t.success.color),
                            const SizedBox(width: 8),
                            Expanded(child: Text(_docs[i].name, maxLines: 1, overflow: TextOverflow.ellipsis)),
                            CircleIconButton(icon: LucideIcons.x, tooltip: 'Remove', onPressed: () => setState(() => _docs.removeAt(i))),
                          ],
                        ),
                      ),
                    ),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final d in _docTypes)
                        GlassChip(label: _busy == d.$1 ? 'Uploading…' : d.$2, icon: LucideIcons.upload, onTap: _busy == null ? () => _upload(d.$1) : null),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ]),
      ),
    );
  }
}
