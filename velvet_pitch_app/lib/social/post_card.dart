import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';
import 'package:video_player/video_player.dart';

import '../core/providers/session_controller.dart';
import '../core/router/routes.dart';
import '../shared/assets/app_images.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/util/links.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/page_avatar.dart';
import '../shared/widgets/trust_widgets.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'post_composer.dart';
import 'social_models.dart';
import 'social_providers.dart';
import 'social_repository.dart';
import '../workflow/workflow_providers.dart';

void openPostAuthor(BuildContext context, String type, String key) {
  if (key.isEmpty) return;
  if (type == 'page') context.push(Routes.page(key));
  if (type == 'creator') context.push(Routes.creatorPublic(key));
}

class PostAuthorAvatar extends StatelessWidget {
  final PostAuthor author;
  final double radius;
  const PostAuthorAvatar({super.key, required this.author, this.radius = 20});

  @override
  Widget build(BuildContext context) =>
      PageAvatar(url: author.avatarUrl, name: author.name, seed: author.id, radius: radius, fallback: author.avatarFallback);
}

class MentionText extends StatefulWidget {
  final String text;
  final List<Mention> mentions;
  final TextStyle? style;
  final int? maxLines;
  const MentionText({super.key, required this.text, required this.mentions, this.style, this.maxLines});

  @override
  State<MentionText> createState() => _MentionTextState();
}

class _MentionTextState extends State<MentionText> {
  final List<TapGestureRecognizer> _recognizers = [];

  void _clear() {
    for (final r in _recognizers) {
      r.dispose();
    }
    _recognizers.clear();
  }

  @override
  void dispose() {
    _clear();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _clear();
    final b = context.velvet;
    final byKey = {for (final m in widget.mentions) m.key.toLowerCase(): m};
    final spans = <InlineSpan>[];
    var last = 0;
    for (final m in RegExp(r'@([a-zA-Z0-9._-]{2,60})').allMatches(widget.text)) {
      final mention = byKey[m.group(1)!.toLowerCase()];
      if (mention == null) continue;
      if (m.start > last) spans.add(TextSpan(text: widget.text.substring(last, m.start)));
      final r = TapGestureRecognizer()..onTap = () => openPostAuthor(context, mention.type, mention.key);
      _recognizers.add(r);
      spans.add(
        TextSpan(
          text: widget.text.substring(m.start, m.end),
          style: TextStyle(color: b.accent, fontWeight: FontWeight.w600),
          recognizer: r,
          semanticsLabel: mention.name,
        ),
      );
      last = m.end;
    }
    if (last < widget.text.length) spans.add(TextSpan(text: widget.text.substring(last)));
    return Text.rich(
      TextSpan(style: widget.style ?? Theme.of(context).textTheme.bodyLarge, children: spans),
      maxLines: widget.maxLines,
      overflow: widget.maxLines == null ? null : TextOverflow.ellipsis,
    );
  }
}

class PostMediaView extends StatefulWidget {
  final List<PostMedia> media;
  const PostMediaView({super.key, required this.media});

  @override
  State<PostMediaView> createState() => _PostMediaViewState();
}

class _PostMediaViewState extends State<PostMediaView> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final video = widget.media.where((m) => m.isVideo).firstOrNull;
    final radius = BorderRadius.circular(20);
    if (video != null) {
      return AspectRatio(
        aspectRatio: 16 / 10,
        child: Material(
          color: Colors.black,
          borderRadius: radius,
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: () => _playVideo(context, video),
            child: Stack(
              fit: StackFit.expand,
              children: [
                const VelvetImage(url: null, fallback: AppImages.coverCreatorDefault),
                Container(color: Colors.black38),
                Center(
                  child: Container(
                    width: 64,
                    height: 64,
                    decoration: BoxDecoration(color: b.accent, shape: BoxShape.circle),
                    child: const Icon(LucideIcons.play, color: Colors.white, size: 28, semanticLabel: 'Play video'),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }
    final images = widget.media;
    return AspectRatio(
      aspectRatio: 1,
      child: ClipRRect(
        borderRadius: radius,
        child: Stack(
          children: [
            PageView.builder(
              itemCount: images.length,
              onPageChanged: (i) => setState(() => _index = i),
              itemBuilder: (_, i) => VelvetImage(url: images[i].url, fallback: AppImages.coverCreatorDefault),
            ),
            if (images.length > 1) ...[
              Positioned(top: 10, right: 10, child: StatPill(icon: LucideIcons.images, label: '${_index + 1}/${images.length}', onMedia: true)),
              Positioned(
                bottom: 10,
                left: 0,
                right: 0,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    for (var i = 0; i < images.length; i++)
                      AnimatedContainer(
                        duration: VelvetMotion.reduce(context) ? Duration.zero : const Duration(milliseconds: 200),
                        width: i == _index ? 16 : 6,
                        height: 6,
                        margin: const EdgeInsets.symmetric(horizontal: 2),
                        decoration: BoxDecoration(
                          color: i == _index ? Colors.white : Colors.white54,
                          borderRadius: BorderRadius.circular(3),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

Future<void> _playVideo(BuildContext context, PostMedia m) async {
  final url = m.url;
  if (url == null || url.isEmpty) {
    showSnack(context, 'Video is still processing');
    return;
  }
  await showDialog<void>(context: context, builder: (_) => _VideoDialog(url: url));
}

class _VideoDialog extends StatefulWidget {
  final String url;
  const _VideoDialog({required this.url});
  @override
  State<_VideoDialog> createState() => _VideoDialogState();
}

class _VideoDialogState extends State<_VideoDialog> {
  late final VideoPlayerController _c = VideoPlayerController.networkUrl(Uri.parse(widget.url));
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _c.initialize().then((_) {
      if (!mounted) return;
      setState(() {});
      _c.play();
    }, onError: (_) {
      if (mounted) setState(() => _failed = true);
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: Colors.black,
      insetPadding: const EdgeInsets.all(16),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: Stack(
        alignment: Alignment.center,
        children: [
          if (_failed)
            Padding(
              padding: const EdgeInsets.all(24),
              child: PillButton(label: 'Open video', onPressed: () => openExternal(context, widget.url)),
            )
          else if (_c.value.isInitialized)
            GestureDetector(
              onTap: () => setState(() => _c.value.isPlaying ? _c.pause() : _c.play()),
              child: AspectRatio(aspectRatio: _c.value.aspectRatio, child: VideoPlayer(_c)),
            )
          else
            const SizedBox(height: 200, child: Center(child: CircularProgressIndicator())),
          Positioned(
            top: 8,
            right: 8,
            child: CircleIconButton(icon: LucideIcons.x, size: 40, iconSize: 18, tooltip: 'Close', onPressed: () => Navigator.pop(context)),
          ),
        ],
      ),
    );
  }
}

Future<void> sharePost(BuildContext context, WidgetRef ref, Post p) async {
  final box = context.findRenderObject() as RenderBox?;
  final link = await ref.read(socialRepositoryProvider).share(p.id);
  ref.read(postOverridesProvider.notifier).put(p.copyWith(counts: p.counts.copyWith(shares: p.counts.shares + 1)));
  try {
    await SharePlus.instance.share(
      ShareParams(
        text: '${link.title} ${link.url}',
        subject: link.title,
        sharePositionOrigin: box == null ? null : box.localToGlobal(Offset.zero) & box.size,
      ),
    );
  } catch (_) {
    await Clipboard.setData(ClipboardData(text: link.url));
    if (context.mounted) showSnack(context, 'Link copied');
  }
}

Future<void> reactToPost(BuildContext context, WidgetRef ref, Post p, String? type) async {
  HapticFeedback.selectionClick();
  final repo = ref.read(socialRepositoryProvider);
  final overrides = ref.read(postOverridesProvider.notifier);
  final prev = p;
  final by = Map<String, int>.from(p.counts.byType);
  var total = p.counts.reactions;
  if (p.viewerReaction != null) {
    by[p.viewerReaction!] = ((by[p.viewerReaction!] ?? 1) - 1).clamp(0, 1 << 30);
    total--;
  }
  if (type != null) {
    by[type] = (by[type] ?? 0) + 1;
    total++;
  }
  overrides.put(p.copyWith(counts: p.counts.copyWith(reactions: total.clamp(0, 1 << 30), byType: by), viewerReaction: type, clearReaction: type == null));
  try {
    final r = type == null ? await repo.unreact(p.id) : await repo.react(p.id, type);
    overrides.put(p.copyWith(counts: r.counts, viewerReaction: r.reaction, clearReaction: r.reaction == null));
  } catch (e) {
    overrides.put(prev);
    if (context.mounted) showError(context, e);
  }
}

Future<void> deletePost(BuildContext context, WidgetRef ref, Post p, {VoidCallback? onDeleted}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  backgroundColor: Colors.transparent,
  builder: (_) => ConfirmSheet(
    title: 'Delete post?',
    body: 'This removes the post, its reactions and comments.',
    confirmLabel: 'Delete',
    onConfirm: () async {
      try {
        await ref.read(socialRepositoryProvider).delete(p.id);
        ref.read(postOverridesProvider.notifier).remove(p.id);
        if (context.mounted) showSnack(context, 'Post deleted');
        onDeleted?.call();
      } catch (e) {
        if (context.mounted) showError(context, e);
      }
    },
  ),
);

class PostCard extends ConsumerWidget {
  final Post post;
  final bool detail;
  final VoidCallback? onComment;
  final VoidCallback? onDeleted;
  final bool inset;
  const PostCard({super.key, required this.post, this.detail = false, this.onComment, this.onDeleted, this.inset = true});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final overrides = ref.watch(postOverridesProvider);
    if (overrides.containsKey(post.id) && overrides[post.id] == null) return const SizedBox.shrink();
    final p = overrides[post.id] ?? post;
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final open = detail ? null : () => context.push(Routes.post(p.id));
    return GlassCard(
      margin: EdgeInsets.fromLTRB(inset ? 20 : 0, 0, inset ? 20 : 0, 14),
      padding: const EdgeInsets.fromLTRB(16, 14, 8, 8),
      blur: false,
      onTap: open,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Semantics(
                button: true,
                label: p.author.name,
                child: GestureDetector(
                  onTap: () => openPostAuthor(context, p.author.type, p.author.key),
                  child: PostAuthorAvatar(author: p.author),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(child: Text(p.author.name, style: tt.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis)),
                        if (p.author.verified)
                          Padding(
                            padding: const EdgeInsets.only(left: 4),
                            child: Icon(LucideIcons.badgeCheck, size: 15, color: b.info, semanticLabel: 'Verified'),
                          ),
                      ],
                    ),
                    Text(
                      [
                        if (p.author.key.isNotEmpty) p.author.type == 'creator' ? '@${p.author.key}' : p.author.key,
                        fmtAgo(p.createdAt),
                        if (p.editedAt != null) 'edited',
                      ].join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
              _PostMenu(post: p, onDeleted: onDeleted),
            ],
          ),
          if (p.text.isNotEmpty) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: MentionText(text: p.text, mentions: p.mentions, maxLines: detail ? null : 6),
            ),
          ],
          if (p.media.isNotEmpty) ...[
            const SizedBox(height: 12),
            Padding(padding: const EdgeInsets.only(right: 8), child: PostMediaView(media: p.media)),
          ],
          if (p.campaign != null) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: ActionChip(
                avatar: Icon(LucideIcons.megaphone, size: 16, color: b.accent),
                label: Text(p.campaign!.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                onPressed: () => context.push(Routes.campaignLink(p.campaign!.id)),
              ),
            ),
          ],
          const SizedBox(height: 6),
          _ReactionBar(post: p, onComment: onComment ?? open),
        ],
      ),
    );
  }
}

class _PostMenu extends ConsumerWidget {
  final Post post;
  final VoidCallback? onDeleted;
  const _PostMenu({required this.post, this.onDeleted});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return PopupMenuButton<String>(
      tooltip: 'More',
      icon: const Icon(LucideIcons.moreHorizontal, size: 20),
      onSelected: (v) {
        switch (v) {
          case 'edit':
            showPostComposer(context, ref, editing: post);
          case 'delete':
            deletePost(context, ref, post, onDeleted: onDeleted);
          case 'report':
            showReportSheet(context, targetType: 'post', targetId: post.id, targetName: 'this post');
        }
      },
      itemBuilder: (_) => [
        if (post.canEdit) const PopupMenuItem(value: 'edit', child: Text('Edit')),
        if (post.canEdit) const PopupMenuItem(value: 'delete', child: Text('Delete')),
        if (!post.canEdit) const PopupMenuItem(value: 'report', child: Text('Report')),
      ],
    );
  }
}

class _ReactionBar extends ConsumerWidget {
  final Post post;
  final VoidCallback? onComment;
  const _ReactionBar({required this.post, this.onComment});

  Future<void> _message(BuildContext context, WidgetRef ref) async {
    HapticFeedback.selectionClick();
    try {
      final inbox = await ref.read(inboxProvider.future);
      final name = post.author.name.trim().toLowerCase();
      final match = inbox.where((c) => c.counterpartName.trim().toLowerCase() == name).firstOrNull;
      if (!context.mounted) return;
      context.push(match == null ? Routes.messages : Routes.thread(match.id));
    } catch (_) {
      if (context.mounted) context.push(Routes.messages);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final liked = post.viewerReaction != null;
    final signedIn = ref.watch(sessionProvider.select((s) => s.isSignedIn));
    final own = post.canEdit;
    return Row(
      children: [
        Expanded(
          child: _BarAction(
            icon: LucideIcons.heart,
            label: post.counts.reactions == 0 ? 'Like' : formatCount(post.counts.reactions),
            semantics: liked ? 'Unlike' : 'Like',
            color: liked ? b.accent : b.onSurfaceVariant,
            selected: liked,
            onTap: signedIn ? () => reactToPost(context, ref, post, liked ? null : 'like') : null,
          ),
        ),
        Expanded(
          child: _BarAction(
            icon: LucideIcons.send,
            label: 'Message',
            semantics: own ? 'Message unavailable on your own post' : 'Message ${post.author.name}',
            color: b.onSurfaceVariant,
            onTap: signedIn && !own ? () => _message(context, ref) : null,
          ),
        ),
        Expanded(
          child: Builder(
            builder: (bc) => _BarAction(
              icon: LucideIcons.share2,
              label: post.counts.shares == 0 ? 'Share' : formatCount(post.counts.shares),
              semantics: 'Share',
              color: b.onSurfaceVariant,
              onTap: () => sharePost(bc, ref, post),
            ),
          ),
        ),
      ],
    );
  }
}

class _BarAction extends StatelessWidget {
  final IconData icon;
  final String label;
  final String semantics;
  final Color color;
  final bool selected;
  final VoidCallback? onTap;
  const _BarAction({required this.icon, required this.label, required this.semantics, required this.color, this.selected = false, this.onTap});

  @override
  Widget build(BuildContext context) {
    final c = onTap == null ? color.withValues(alpha: 0.38) : color;
    return Semantics(
      button: true,
      selected: selected,
      enabled: onTap != null,
      label: semantics,
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 44),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AnimatedSwitcher(
                duration: VelvetMotion.reduce(context) ? Duration.zero : const Duration(milliseconds: 220),
                transitionBuilder: (w, a) => ScaleTransition(scale: a, child: w),
                child: Icon(icon, size: 20, color: c, fill: selected ? 1 : 0, key: ValueKey(selected)),
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelLarge?.copyWith(color: c)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
