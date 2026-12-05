import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:video_player/video_player.dart';

import '../core/providers/providers.dart';
import '../core/router/routes.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'messages_screens.dart';
import 'workflow_models.dart';
import 'workflow_providers.dart';
import 'workflow_repository.dart';

const _statusLabel = {'in_review': 'In review', 'changes_requested': 'Changes requested', 'approved': 'Approved', 'superseded': 'Earlier version'};

String _ts(double s) => '${s ~/ 60}:${(s % 60).floor().toString().padLeft(2, '0')}';

class DraftsScreen extends ConsumerWidget {
  final String applicationId;
  const DraftsScreen({super.key, required this.applicationId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(draftsProvider(applicationId));
    final side = ref.watch(workflowSideProvider);
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Content drafts',
        actions: [
          if (value.value?.canUpload == true)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: GlassIconButton(
                icon: LucideIcons.upload,
                rose: true,
                size: 44,
                iconSize: 20,
                tooltip: 'New draft',
                onPressed: () => showModalBottomSheet<void>(
                  context: context,
                  isScrollControlled: true,
                  builder: (_) => _UploadSheet(applicationId: applicationId, deliverables: value.value!.deliverables),
                ),
              ),
            ),
        ],
      ),
      body: AsyncView<DraftsBundle>(
        value: value,
        onRetry: () => ref.invalidate(draftsProvider(applicationId)),
        builder: (bundle) {
          final latest = <String>{};
          final seen = <String>{};
          for (final d in bundle.data) {
            if (seen.add(d.deliverableId ?? 'none')) latest.add(d.id);
          }
          final approved = bundle.data.any((d) => d.status == 'approved');
          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(draftsProvider(applicationId)),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 120),
              children: [
                Text(bundle.campaignTitle, style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 12),
                if (side == 'creator' && approved && bundle.applicationStatus == 'shortlisted')
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: GlassCard(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Approved — time to post', style: Theme.of(context).textTheme.titleSmall),
                          const SizedBox(height: 4),
                          const Text('Publish the approved version, then submit the live link so tracking can start.'),
                          const SizedBox(height: 12),
                          PillButton(label: 'Submit live link', onPressed: () => context.push(Routes.contentSubmit(applicationId))),
                        ],
                      ),
                    ),
                  ),
                if (bundle.data.isEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 40),
                    child: EmptyState(
                      icon: LucideIcons.imagePlus,
                      title: 'No drafts yet',
                      subtitle: side == 'creator' ? 'Share a draft so the brand can review it before you post.' : 'The creator has not shared a draft yet.',
                    ),
                  )
                else
                  ...StaggerIn.list([
                    for (final d in bundle.data) _DraftCard(applicationId: applicationId, side: side, draft: d, latest: latest.contains(d.id)),
                  ]),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _DraftCard extends ConsumerStatefulWidget {
  final String applicationId;
  final String side;
  final ContentDraftItem draft;
  final bool latest;
  const _DraftCard({required this.applicationId, required this.side, required this.draft, required this.latest});
  @override
  ConsumerState<_DraftCard> createState() => _DraftCardState();
}

class _DraftCardState extends ConsumerState<_DraftCard> {
  final _note = TextEditingController();
  VideoPlayerController? _video;
  double? _stamp;
  bool _busy = false;

  WorkflowRepository get _repo => ref.read(workflowRepositoryProvider);

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() f, [String? ok]) async {
    setState(() => _busy = true);
    try {
      await f();
      ref.invalidate(draftsProvider(widget.applicationId));
      if (ok != null && mounted) showSnack(context, ok);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestChanges() async {
    final ctl = TextEditingController();
    final note = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => VelvetSheet(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('Request changes', style: Theme.of(ctx).textTheme.headlineSmall),
            const SizedBox(height: 12),
            PillInput(controller: ctl, hint: 'What should change?', maxLines: 4, maxLength: 2000, autofocus: true),
            const SizedBox(height: 16),
            PillButton(label: 'Send to creator', onPressed: () => Navigator.pop(ctx, ctl.text.trim())),
          ],
        ),
      ),
    );
    ctl.dispose();
    if (note == null || note.isEmpty) return;
    await _run(() => _repo.requestChanges(widget.draft.id, note), 'Changes requested');
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.draft;
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final hasVideo = d.media.any((m) => m.isVideo);
    return Opacity(
      opacity: widget.latest ? 1 : 0.8,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: GlassCard(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text('Version ${d.version}', style: tt.titleMedium),
                  _Tag(label: _statusLabel[d.status] ?? d.status, color: d.status == 'approved' ? b.success : d.status == 'changes_requested' ? b.warning : b.info),
                  Text(chatTime(d.createdAt), style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant)),
                ],
              ),
              const SizedBox(height: 12),
              for (final m in d.media)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: m.isVideo
                      ? _DraftVideo(url: m.url, onReady: (c) => _video ??= c)
                      : AspectRatio(aspectRatio: 4 / 5, child: VelvetImage(url: m.url, fallback: '', borderRadius: BorderRadius.circular(18))),
                ),
              if (d.caption.isNotEmpty) Text(d.caption, style: tt.bodyMedium),
              const SizedBox(height: 12),
              Row(children: [Icon(LucideIcons.messageSquareText, size: 16, color: b.onSurfaceVariant), const SizedBox(width: 6), Text('Notes', style: tt.labelLarge)]),
              const SizedBox(height: 6),
              if (d.comments.isEmpty) Text('No notes yet.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
              for (final c in d.comments)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 6),
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: c.side == 'brand' ? b.accentSoft : b.surfaceMuted, borderRadius: BorderRadius.circular(16)),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(c.side == 'brand' ? 'Brand' : 'Creator', style: tt.labelMedium?.copyWith(fontWeight: FontWeight.w700)),
                          if (c.timestampSec != null)
                            GestureDetector(
                              onTap: () {
                                _video?.seekTo(Duration(milliseconds: (c.timestampSec! * 1000).round()));
                                _video?.play();
                              },
                              child: _Tag(label: _ts(c.timestampSec!), color: b.accent, icon: LucideIcons.clock),
                            ),
                          Text(chatTime(c.createdAt), style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant)),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(c.body, style: tt.bodyMedium),
                    ],
                  ),
                ),
              if (widget.latest && d.status != 'superseded') ...[
                const SizedBox(height: 6),
                PillInput(controller: _note, hint: 'Add a note', maxLines: 3, maxLength: 2000),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (hasVideo)
                      GlassChip(
                        icon: LucideIcons.clock,
                        label: _stamp != null ? 'At ${_ts(_stamp!)}' : 'Pin to current time',
                        selected: _stamp != null,
                        onTap: () => setState(() => _stamp = _video == null ? 0 : _video!.value.position.inMilliseconds / 1000),
                      ),
                    GlassChip(
                      icon: LucideIcons.send,
                      label: 'Post note',
                      onTap: _busy
                          ? null
                          : () {
                              final text = _note.text.trim();
                              if (text.isEmpty) return;
                              final stamp = _stamp;
                              _note.clear();
                              setState(() => _stamp = null);
                              _run(() => _repo.comment(widget.side, d.id, body: text, timestampSec: stamp));
                            },
                    ),
                  ],
                ),
              ],
              if (widget.side == 'brand' && widget.latest && d.open) ...[
                const SizedBox(height: 14),
                PillButton(label: 'Approve', loading: _busy, trailingIcon: LucideIcons.circleCheck, onPressed: _busy ? null : () => _run(() => _repo.approve(d.id), 'Draft approved')),
                if (d.status == 'in_review') ...[
                  const SizedBox(height: 8),
                  PillButton(label: 'Request changes', secondary: true, trailingIcon: LucideIcons.rotateCcw, onPressed: _busy ? null : _requestChanges),
                ],
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  final String label;
  final Color color;
  final IconData? icon;
  const _Tag({required this.label, required this.color, this.icon});
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
    decoration: BoxDecoration(color: color.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(99)),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[Icon(icon, size: 12, color: color), const SizedBox(width: 4)],
        Text(label, style: Theme.of(context).textTheme.labelSmall?.copyWith(color: color, fontWeight: FontWeight.w700)),
      ],
    ),
  );
}

class _DraftVideo extends StatefulWidget {
  final String url;
  final ValueChanged<VideoPlayerController> onReady;
  const _DraftVideo({required this.url, required this.onReady});
  @override
  State<_DraftVideo> createState() => _DraftVideoState();
}

class _DraftVideoState extends State<_DraftVideo> {
  late final VideoPlayerController _c = VideoPlayerController.networkUrl(Uri.parse(widget.url));
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _c.initialize().then((_) {
      if (!mounted) return;
      setState(() => _ready = true);
      widget.onReady(_c);
    }).catchError((_) {});
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(18),
      child: AspectRatio(
        aspectRatio: _ready ? _c.value.aspectRatio : 4 / 5,
        child: Stack(
          alignment: Alignment.center,
          children: [
            Container(color: Colors.black),
            if (_ready) VideoPlayer(_c) else const CircularProgressIndicator(),
            if (_ready)
              ValueListenableBuilder<VideoPlayerValue>(
                valueListenable: _c,
                builder: (_, v, __) => GestureDetector(
                  onTap: () => v.isPlaying ? _c.pause() : _c.play(),
                  child: AnimatedOpacity(
                    opacity: v.isPlaying ? 0 : 1,
                    duration: const Duration(milliseconds: 200),
                    child: const GlassIconWell(icon: LucideIcons.play, color: Colors.white, size: 64, iconSize: 28),
                  ),
                ),
              ),
            if (_ready) Positioned(left: 0, right: 0, bottom: 0, child: VideoProgressIndicator(_c, allowScrubbing: true)),
          ],
        ),
      ),
    );
  }
}

class _UploadSheet extends ConsumerStatefulWidget {
  final String applicationId;
  final List<({String id, String label})> deliverables;
  const _UploadSheet({required this.applicationId, required this.deliverables});
  @override
  ConsumerState<_UploadSheet> createState() => _UploadSheetState();
}

class _UploadSheetState extends ConsumerState<_UploadSheet> {
  final _caption = TextEditingController();
  final List<({String name, Uint8List bytes, String type})> _files = [];
  late String? _deliverable = widget.deliverables.firstOrNull?.id;
  double? _progress;

  @override
  void dispose() {
    _caption.dispose();
    super.dispose();
  }

  String _type(String name) => switch (name.split('.').last.toLowerCase()) {
    'png' => 'image/png',
    'webp' => 'image/webp',
    'mp4' => 'video/mp4',
    'mov' => 'video/quicktime',
    _ => 'image/jpeg',
  };

  Future<void> _pickImages() async {
    final xs = await ImagePicker().pickMultiImage(maxWidth: 2048, imageQuality: 88, limit: 10);
    for (final x in xs.take(10 - _files.length)) {
      _files.add((name: x.name, bytes: await x.readAsBytes(), type: x.mimeType ?? _type(x.name)));
    }
    if (mounted) setState(() {});
  }

  Future<void> _pickVideo() async {
    final res = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: const ['mp4', 'mov']);
    final f = res.firstOrNull;
    if (f == null) return;
    _files.add((name: f.name, bytes: await f.readAsBytes(), type: _type(f.name)));
    if (mounted) setState(() {});
  }

  Future<void> _submit() async {
    setState(() => _progress = 0);
    try {
      final uploads = ref.read(uploadsRepositoryProvider);
      final keys = <String>[];
      for (var i = 0; i < _files.length; i++) {
        final f = _files[i];
        final target = await uploads.presign(purpose: 'content_proof', contentType: f.type, sizeBytes: f.bytes.length);
        keys.add(await uploads.upload(target, f.bytes, onProgress: (p) => setState(() => _progress = (i + p) / _files.length)));
      }
      await ref.read(workflowRepositoryProvider).createDraft(widget.applicationId, deliverableId: _deliverable, caption: _caption.text.trim(), mediaKeys: keys);
      ref.invalidate(draftsProvider(widget.applicationId));
      if (!mounted) return;
      Navigator.pop(context);
      showSnack(context, 'Draft shared for review');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _progress = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    return VelvetSheet(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Share a draft', style: tt.headlineSmall),
          const SizedBox(height: 4),
          Text('The brand reviews before you post.', style: tt.bodySmall),
          const SizedBox(height: 12),
          if (widget.deliverables.length > 1)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [for (final d in widget.deliverables) GlassChip(label: d.label, selected: _deliverable == d.id, onTap: () => setState(() => _deliverable = d.id))],
              ),
            ),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              GlassChip(icon: LucideIcons.images, label: 'Add images', onTap: _files.length >= 10 ? null : _pickImages),
              GlassChip(icon: LucideIcons.video, label: 'Add video', onTap: _files.length >= 10 ? null : _pickVideo),
            ],
          ),
          if (_files.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('${_files.length} file${_files.length > 1 ? 's' : ''} selected', style: tt.labelMedium),
          ],
          const SizedBox(height: 12),
          PillInput(controller: _caption, hint: 'Caption', maxLines: 4, maxLength: 2200),
          const SizedBox(height: 16),
          PillButton(
            label: _progress != null ? 'Uploading ${(_progress! * 100).round()}%' : 'Send for review',
            loading: _progress != null,
            onPressed: _files.isEmpty || _progress != null ? null : _submit,
          ),
        ],
      ),
    );
  }
}
