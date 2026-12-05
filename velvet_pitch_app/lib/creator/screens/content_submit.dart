import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/uploads/upload_helper.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/velvet/velvet.dart';

const _allowedHosts = ['instagram.com', 'instagr.am', 'youtube.com', 'youtu.be'];

String? _validateUrl(String raw) {
  final v = raw.trim();
  if (v.isEmpty) return 'Paste the link to your live post';
  final uri = Uri.tryParse(v);
  if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https') || uri.host.isEmpty) {
    return 'Enter a full link starting with https://';
  }
  final host = uri.host.toLowerCase();
  final ok = _allowedHosts.any((h) => host == h || host.endsWith('.$h'));
  return ok ? null : 'Only Instagram or YouTube links are supported';
}

class ContentSubmitScreen extends ConsumerStatefulWidget {
  final String applicationId;
  const ContentSubmitScreen({super.key, required this.applicationId});
  @override
  ConsumerState<ContentSubmitScreen> createState() => _ContentSubmitScreenState();
}

class _ContentSubmitScreenState extends ConsumerState<ContentSubmitScreen> {
  final _url = TextEditingController();
  final _caption = TextEditingController();
  String? _urlError;
  UploadedFile? _proof;
  bool _uploading = false;
  bool _submitting = false;

  String get _id => widget.applicationId;

  @override
  void dispose() {
    _url.dispose();
    _caption.dispose();
    super.dispose();
  }

  Future<void> _attachProof() async {
    if (_uploading) return;
    setState(() => _uploading = true);
    try {
      final f = await chooseAndUpload(context, ref, purpose: UploadPurpose.contentProof);
      if (f != null && mounted) setState(() => _proof = f);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _submit() async {
    if (_submitting) return;
    final err = _validateUrl(_url.text);
    setState(() => _urlError = err);
    if (err != null) return;
    FocusScope.of(context).unfocus();
    setState(() => _submitting = true);
    try {
      final caption = _caption.text.trim();
      await ref.read(applicationsRepositoryProvider).submitContent(_id, url: _url.text.trim(), caption: caption.isEmpty ? null : caption);
      ref.invalidate(creatorApplicationsProvider);
      ref.invalidate(creatorApplicationProvider(_id));
      ref.invalidate(applicationMetricsProvider(_id));
      if (!mounted) return;
      showSuccess(context, 'Content submitted for tracking');
      context.pop();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final t = context.tokens;
    final tt = Theme.of(context).textTheme;
    final app = ref.watch(creatorApplicationProvider(_id)).value;
    final proof = _proof;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Submit content'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          if (app != null) ...[
            Text('Campaign', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
            const SizedBox(height: 2),
            Text(app.campaign.title, style: tt.headlineSmall),
            const SizedBox(height: 20),
          ],
          PillInput(
            controller: _url,
            label: 'Live post URL',
            hint: 'https://instagram.com/p/…',
            leadingIcon: LucideIcons.link,
            keyboardType: TextInputType.url,
            textInputAction: TextInputAction.next,
            errorText: _urlError,
            onChanged: (_) {
              if (_urlError != null) setState(() => _urlError = null);
            },
          ),
          const SizedBox(height: 16),
          PillInput(
            controller: _caption,
            label: 'Caption / notes',
            hint: 'What did you post?',
            maxLines: 5,
            textCapitalization: TextCapitalization.sentences,
          ),
          const SizedBox(height: 16),
          Padding(
            padding: const EdgeInsets.only(left: 18, bottom: 6),
            child: Text('Proof screenshot (optional)', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
          ),
          GlassCard(
            padding: const EdgeInsets.all(12),
            onTap: _uploading ? null : _attachProof,
            child: Row(
              children: [
                if (proof != null && proof.contentType.startsWith('image/'))
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: Image.memory(proof.bytes, width: 56, height: 56, fit: BoxFit.cover),
                  )
                else
                  Container(
                    width: 56,
                    height: 56,
                    decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
                    child: _uploading
                        ? const Padding(padding: EdgeInsets.all(18), child: LoadingDots())
                        : Icon(proof != null ? LucideIcons.fileText : LucideIcons.upload, color: b.onSurface),
                  ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(proof != null ? 'Screenshot attached' : 'Attach a screenshot', style: tt.titleLarge?.copyWith(fontSize: 16)),
                      Text(
                        proof?.name ?? 'Insights or the live post, in case tracking is delayed',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
                if (proof != null)
                  CircleIconButton(
                    icon: LucideIcons.x,
                    size: 40,
                    iconSize: 18,
                    tooltip: 'Remove',
                    onPressed: () => setState(() => _proof = null),
                  )
                else
                  const Icon(LucideIcons.checkCircle2, color: Colors.transparent),
              ],
            ),
          ),
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: t.warning.container, borderRadius: BorderRadius.circular(20)),
            child: Row(
              children: [
                Icon(LucideIcons.info, color: t.warning.onContainer),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Tracking begins within 15 min. Metrics refresh every 6h.',
                    style: TextStyle(fontSize: 12, color: t.warning.onContainer),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          PillButton(
            label: 'Submit for tracking',
            trailingIcon: LucideIcons.upload,
            loading: _submitting,
            onPressed: _uploading ? null : _submit,
          ),
        ],
      ),
    );
  }
}
