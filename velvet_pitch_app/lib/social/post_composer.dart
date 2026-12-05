import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/models/models.dart';
import '../core/providers/providers.dart';
import '../shared/assets/app_images.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/page_avatar.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'social_models.dart';
import 'social_providers.dart';
import 'social_repository.dart';

Future<Post?> showPostComposer(BuildContext context, WidgetRef ref, {Post? editing, String? asPageId, String? source}) async {
  final created = await showModalBottomSheet<Post>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.transparent,
    builder: (_) => PostComposerSheet(editing: editing, asPageId: asPageId),
  );
  if (created != null) {
    ref.read(postOverridesProvider.notifier).put(created);
    if (editing == null && source != null) ref.read(postsProvider(source).notifier).prepend(created);
  }
  return created;
}

class _MediaDraft {
  final String key;
  final String type;
  final String? url;
  final Uint8List? bytes;
  const _MediaDraft({required this.key, required this.type, this.url, this.bytes});
}

class PostComposerSheet extends ConsumerStatefulWidget {
  final Post? editing;
  final String? asPageId;
  const PostComposerSheet({super.key, this.editing, this.asPageId});

  @override
  ConsumerState<PostComposerSheet> createState() => _PostComposerSheetState();
}

class _PostComposerSheetState extends ConsumerState<PostComposerSheet> {
  late final TextEditingController _text = TextEditingController(text: widget.editing?.text ?? '');
  late final List<_MediaDraft> _media = [
    for (final m in widget.editing?.media ?? const <PostMedia>[]) _MediaDraft(key: m.key, type: m.type, url: m.url),
  ];
  late String? _campaignId = widget.editing?.campaign?.id;
  late String? _campaignTitle = widget.editing?.campaign?.title;
  String? _pageId;
  bool _uploading = false;
  bool _saving = false;
  Timer? _debounce;
  List<MentionSuggestion> _suggestions = const [];
  int _tokenStart = -1;

  bool get _hasVideo => _media.any((m) => m.type == 'video');

  @override
  void initState() {
    super.initState();
    final pages = postablePages(ref.read(sessionProvider).session);
    _pageId = widget.asPageId ?? (pages.isEmpty ? null : pages.first.id);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _text.dispose();
    super.dispose();
  }

  void _onChanged(String v) {
    final caret = _text.selection.baseOffset < 0 ? v.length : _text.selection.baseOffset;
    final before = v.substring(0, caret.clamp(0, v.length));
    final m = RegExp(r'(^|\s)@([a-zA-Z0-9._-]{1,60})$').firstMatch(before);
    _debounce?.cancel();
    if (m == null) {
      if (_suggestions.isNotEmpty) setState(() => _suggestions = const []);
      _tokenStart = -1;
      return;
    }
    _tokenStart = before.length - m.group(2)!.length - 1;
    final q = m.group(2)!;
    _debounce = Timer(const Duration(milliseconds: 250), () async {
      try {
        final list = await ref.read(socialRepositoryProvider).suggest(q);
        if (mounted && _tokenStart >= 0) setState(() => _suggestions = list);
      } catch (_) {}
    });
  }

  void _insert(MentionSuggestion s) {
    final v = _text.text;
    final caret = _text.selection.baseOffset < 0 ? v.length : _text.selection.baseOffset;
    if (_tokenStart < 0 || _tokenStart > caret) return;
    final next = '${v.substring(0, _tokenStart)}@${s.key} ${v.substring(caret)}';
    final pos = _tokenStart + s.key.length + 2;
    _text.value = TextEditingValue(text: next, selection: TextSelection.collapsed(offset: pos));
    setState(() {
      _suggestions = const [];
      _tokenStart = -1;
    });
  }

  Future<void> _upload(List<XFile> files, String type) async {
    setState(() => _uploading = true);
    try {
      final uploads = ref.read(uploadsRepositoryProvider);
      for (final f in files) {
        final bytes = await f.readAsBytes();
        final ext = f.name.split('.').last.toLowerCase();
        final ct = f.mimeType ??
            switch (ext) {
              'png' => 'image/png',
              'webp' => 'image/webp',
              'heic' => 'image/heic',
              'mov' => 'video/quicktime',
              'mp4' => 'video/mp4',
              _ => type == 'video' ? 'video/mp4' : 'image/jpeg',
            };
        final target = await uploads.presign(purpose: 'post_media', contentType: ct, sizeBytes: bytes.length);
        final key = await uploads.upload(target, bytes);
        if (!mounted) return;
        setState(() => _media.add(_MediaDraft(key: key, type: type, bytes: type == 'image' ? bytes : null)));
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _pickImages() async {
    final left = 10 - _media.length;
    if (left <= 0 || _hasVideo) return;
    try {
      final files = await ImagePicker().pickMultiImage(maxWidth: 2048, imageQuality: 85, limit: left > 1 ? left : null);
      if (files.isEmpty) return;
      await _upload(files.take(left).toList(), 'image');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _pickVideo() async {
    if (_media.isNotEmpty) return;
    try {
      final f = await ImagePicker().pickVideo(source: ImageSource.gallery, maxDuration: const Duration(minutes: 3));
      if (f == null) return;
      await _upload([f], 'video');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _pickCampaign() async {
    final isBrand = ref.read(sessionProvider).isBrand;
    final picked = await showModalBottomSheet<(String, String)?>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _CampaignPicker(isBrand: isBrand),
    );
    if (picked == null || !mounted) return;
    setState(() {
      _campaignId = picked.$1.isEmpty ? null : picked.$1;
      _campaignTitle = picked.$1.isEmpty ? null : picked.$2;
    });
  }

  Future<void> _submit() async {
    final text = _text.text.trim();
    if (text.isEmpty && _media.isEmpty) {
      showSnack(context, 'Write something or add media');
      return;
    }
    final isBrand = ref.read(sessionProvider).isBrand;
    if (widget.editing == null && isBrand && _pageId == null) {
      showSnack(context, 'You need owner or editor access to a page to post');
      return;
    }
    setState(() => _saving = true);
    try {
      final repo = ref.read(socialRepositoryProvider);
      final keys = [for (final m in _media) m.key];
      final e = widget.editing;
      final post = e == null
          ? await repo.create(PostDraft(asPageId: isBrand ? _pageId : null, text: text, mediaKeys: keys, campaignId: _campaignId))
          : await repo.update(e.id, text: text, mediaKeys: keys, campaignId: _campaignId, clearCampaign: _campaignId == null && e.campaign != null);
      if (mounted) Navigator.pop(context, post);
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
    final session = ref.watch(sessionProvider);
    final pages = postablePages(session.session);
    final editing = widget.editing != null;
    return VelvetSheet(
      child: Flexible(
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(editing ? 'Edit post' : 'New post', style: tt.headlineSmall),
              const SizedBox(height: 12),
              if (!editing && session.isBrand) ...[
                if (pages.isEmpty)
                  Text('Ask an owner for editor access to a page to post.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant))
                else
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final p in pages)
                        ChoiceChip(
                          avatar: PageAvatar(url: p.logoUrl, name: p.name, radius: 10),
                          label: Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                          selected: _pageId == p.id,
                          onSelected: (_) => setState(() => _pageId = p.id),
                        ),
                    ],
                  ),
                const SizedBox(height: 12),
              ],
              PillInput(
                controller: _text,
                hint: 'Share an update. Use @ to mention.',
                maxLines: 6,
                maxLength: 3000,
                autofocus: !editing,
                textCapitalization: TextCapitalization.sentences,
                onChanged: _onChanged,
              ),
              AnimatedSize(
                duration: VelvetMotion.reduce(context) ? Duration.zero : const Duration(milliseconds: 180),
                child: _suggestions.isEmpty
                    ? const SizedBox(width: double.infinity)
                    : GlassCard(
                        blur: false,
                        radius: 20,
                        margin: const EdgeInsets.only(top: 8),
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Column(
                          children: [
                            for (final s in _suggestions)
                              ListTile(
                                dense: true,
                                leading: PageAvatar(url: s.avatarUrl, name: s.name, seed: s.id, radius: 16),
                                title: Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                                subtitle: Text(
                                  '${s.type == 'creator' ? '@' : ''}${s.key}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                trailing: Icon(s.type == 'page' ? LucideIcons.store : LucideIcons.user, size: 16),
                                onTap: () => _insert(s),
                              ),
                          ],
                        ),
                      ),
              ),
              if (_media.isNotEmpty) ...[
                const SizedBox(height: 10),
                SizedBox(
                  height: 84,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _media.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (_, i) {
                      final m = _media[i];
                      return Stack(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(14),
                            child: SizedBox(
                              width: 84,
                              height: 84,
                              child: m.type == 'video'
                                  ? Container(color: Colors.black87, child: const Icon(LucideIcons.play, color: Colors.white))
                                  : m.bytes != null
                                  ? Image.memory(m.bytes!, fit: BoxFit.cover)
                                  : VelvetImage(url: m.url, fallback: AppImages.coverCreatorDefault),
                            ),
                          ),
                          Positioned(
                            top: 2,
                            right: 2,
                            child: CircleIconButton(
                              icon: LucideIcons.x,
                              size: 28,
                              iconSize: 14,
                              tooltip: 'Remove',
                              onPressed: () => setState(() => _media.removeAt(i)),
                            ),
                          ),
                        ],
                      );
                    },
                  ),
                ),
              ],
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  ActionChip(
                    avatar: const Icon(LucideIcons.image, size: 16),
                    label: Text('Photos ${_hasVideo ? '' : '${_media.length}/10'}'.trim()),
                    onPressed: _uploading || _hasVideo || _media.length >= 10 ? null : _pickImages,
                  ),
                  ActionChip(
                    avatar: const Icon(LucideIcons.video, size: 16),
                    label: const Text('Video'),
                    onPressed: _uploading || _media.isNotEmpty ? null : _pickVideo,
                  ),
                  InputChip(
                    avatar: const Icon(LucideIcons.megaphone, size: 16),
                    label: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 180),
                      child: Text(_campaignTitle ?? 'Link campaign', maxLines: 1, overflow: TextOverflow.ellipsis),
                    ),
                    onPressed: _pickCampaign,
                    onDeleted: _campaignId == null
                        ? null
                        : () => setState(() {
                            _campaignId = null;
                            _campaignTitle = null;
                          }),
                  ),
                  if (_uploading) const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)),
                ],
              ),
              const SizedBox(height: 16),
              PillButton(
                label: editing ? 'Save changes' : 'Post',
                trailingIcon: LucideIcons.send,
                loading: _saving,
                onPressed: _saving || _uploading ? null : _submit,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CampaignPicker extends ConsumerWidget {
  final bool isBrand;
  const _CampaignPicker({required this.isBrand});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tt = Theme.of(context).textTheme;
    final List<(String, String)> items;
    final bool loading;
    if (isBrand) {
      final v = ref.watch(brandCampaignsProvider('live'));
      loading = v.isLoading && !v.hasValue;
      items = [for (final c in v.value ?? const <Campaign>[]) (c.id, c.title)];
    } else {
      final v = ref.watch(creatorApplicationsProvider);
      loading = v.isLoading && !v.hasValue;
      final seen = <String>{};
      items = [
        for (final a in v.value ?? const <Application>[])
          if (seen.add(a.campaign.id)) (a.campaign.id, a.campaign.title),
      ];
    }
    return VelvetSheet(
      child: Flexible(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Link a campaign', style: tt.titleLarge),
            const SizedBox(height: 8),
            if (loading)
              const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator()))
            else if (items.isEmpty)
              const EmptyState(icon: LucideIcons.megaphone, title: 'No campaigns', subtitle: 'You can post without linking one.')
            else
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    for (final c in items)
                      ListTile(
                        leading: const Icon(LucideIcons.megaphone),
                        title: Text(c.$2, maxLines: 2, overflow: TextOverflow.ellipsis),
                        onTap: () => Navigator.pop(context, c),
                      ),
                  ],
                ),
              ),
            if (!isBrand)
              TextButton(onPressed: () => Navigator.pop(context, ('', '')), child: const Text('Skip, no campaign')),
          ],
        ),
      ),
    );
  }
}
