import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/providers/session_controller.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/trust_widgets.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'post_card.dart';
import 'social_models.dart';
import 'social_providers.dart';
import 'social_repository.dart';

class PostDetailScreen extends ConsumerWidget {
  final String id;
  const PostDetailScreen({super.key, required this.id});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(postProvider(id));
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Post'),
      body: AsyncView<Post>(
        value: value,
        onRetry: () => ref.invalidate(postProvider(id)),
        builder: (p) => _Thread(post: p),
      ),
    );
  }
}

class _Thread extends ConsumerStatefulWidget {
  final Post post;
  const _Thread({required this.post});
  @override
  ConsumerState<_Thread> createState() => _ThreadState();
}

class _ThreadState extends ConsumerState<_Thread> {
  final _text = TextEditingController();
  final _focus = FocusNode();
  final List<PostComment> _comments = [];
  final Map<String, List<PostComment>> _replies = {};
  final Map<String, String?> _replyCursor = {};
  final Set<String> _loadingReplies = {};
  String? _cursor;
  bool _loading = true;
  bool _loadingMore = false;
  bool _sending = false;
  Object? _error;
  PostComment? _replyTo;

  SocialRepository get _repo => ref.read(socialRepositoryProvider);

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  Future<void> _load({bool more = false}) async {
    if (more && (_cursor == null || _loadingMore)) return;
    setState(() => more ? _loadingMore = true : _loading = true);
    try {
      final page = await _repo.comments(widget.post.id, cursor: more ? _cursor : null);
      if (!mounted) return;
      setState(() {
        if (!more) {
          _comments.clear();
          _replies.clear();
          _replyCursor.clear();
        }
        for (final c in page.data) {
          _comments.add(c);
          _replies[c.id] = [...c.replies];
        }
        _cursor = page.nextCursor;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _loading = _loadingMore = false);
    }
  }

  Future<void> _moreReplies(PostComment c) async {
    if (!_loadingReplies.add(c.id)) return;
    setState(() {});
    try {
      final first = !_replyCursor.containsKey(c.id);
      final page = await _repo.replies(c.id, cursor: first ? null : _replyCursor[c.id]);
      if (!mounted) return;
      setState(() {
        final existing = first ? <PostComment>[] : (_replies[c.id] ?? []);
        final ids = existing.map((r) => r.id).toSet();
        _replies[c.id] = [...existing, ...page.data.where((r) => ids.add(r.id))];
        _replyCursor[c.id] = page.nextCursor;
      });
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      _loadingReplies.remove(c.id);
      if (mounted) setState(() {});
    }
  }

  void _startReply(PostComment c) {
    setState(() => _replyTo = c);
    _focus.requestFocus();
  }

  Post get _current => ref.read(postOverridesProvider)[widget.post.id] ?? widget.post;

  Future<void> _send() async {
    final text = _text.text.trim();
    if (text.isEmpty || _sending) return;
    final asPageId = ref.read(sessionProvider).isBrand ? postablePages(ref.read(sessionProvider).session).firstOrNull?.id : null;
    setState(() => _sending = true);
    try {
      final c = await _repo.comment(widget.post.id, text: text, parentId: _replyTo?.id, asPageId: asPageId);
      if (!mounted) return;
      final p = _current;
      ref.read(postOverridesProvider.notifier).put(p.copyWith(counts: p.counts.copyWith(comments: p.counts.comments + 1)));
      setState(() {
        if (c.parentId == null) {
          _comments.add(c);
          _replies[c.id] = [];
        } else {
          _replies[c.parentId!] = [...?_replies[c.parentId!], c];
          final i = _comments.indexWhere((x) => x.id == c.parentId);
          if (i >= 0) _comments[i] = _comments[i].copyWith(repliesCount: _comments[i].repliesCount + 1);
        }
        _replyTo = null;
        _text.clear();
      });
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _delete(PostComment c) async {
    try {
      await _repo.deleteComment(c.id);
      if (!mounted) return;
      final p = _current;
      ref.read(postOverridesProvider.notifier).put(p.copyWith(counts: p.counts.copyWith(comments: (p.counts.comments - 1).clamp(0, 1 << 30))));
      setState(() {
        _comments.removeWhere((x) => x.id == c.id);
        for (final l in _replies.values) {
          l.removeWhere((x) => x.id == c.id);
        }
      });
      showSnack(context, 'Comment deleted');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Widget _comment(PostComment c, {bool reply = false}) => _CommentTile(
    comment: c,
    reply: reply,
    onReply: reply ? null : () => _startReply(c),
    onDelete: c.canDelete ? () => _delete(c) : null,
  );

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final signedIn = ref.watch(sessionProvider.select((s) => s.isSignedIn));
    return Column(
      children: [
        Expanded(
          child: NotificationListener<ScrollNotification>(
            onNotification: (n) {
              if (n.metrics.extentAfter < 400) _load(more: true);
              return false;
            },
            child: GlassRefresh(
              onRefresh: () async {
                ref.invalidate(postProvider(widget.post.id));
                await _load();
              },
              child: ListView(
                padding: const EdgeInsets.only(top: 8, bottom: 24),
                children: [
                  PostCard(post: widget.post, detail: true, onComment: () => _focus.requestFocus(), onDeleted: () => context.pop()),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const SectionHeader(title: 'Comments'),
                        if (_loading && _comments.isEmpty)
                          const ShimmerSkeleton(height: 72)
                        else if (_error != null && _comments.isEmpty)
                          ErrorView(error: _error!, onRetry: _load)
                        else if (_comments.isEmpty)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 16),
                            child: Text('Be the first to comment.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                          )
                        else
                          for (final c in _comments) ...[
                            _comment(c),
                            Padding(
                              padding: const EdgeInsets.only(left: 40),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  for (final r in _replies[c.id] ?? const <PostComment>[]) _comment(r, reply: true),
                                  if (c.repliesCount > (_replies[c.id]?.length ?? 0) || (_replyCursor[c.id] != null))
                                    TextButton(
                                      onPressed: _loadingReplies.contains(c.id) ? null : () => _moreReplies(c),
                                      child: Text(_loadingReplies.contains(c.id) ? 'Loading…' : 'View more replies'),
                                    ),
                                ],
                              ),
                            ),
                          ],
                        if (_loadingMore) const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator())),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        if (signedIn)
          Material(
            color: VelvetGlass.cardSurface(context),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (_replyTo != null)
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Replying to ${_replyTo!.author.name}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                            ),
                          ),
                          IconButton(
                            tooltip: 'Cancel reply',
                            icon: const Icon(LucideIcons.x, size: 16),
                            onPressed: () => setState(() => _replyTo = null),
                          ),
                        ],
                      ),
                    Row(
                      children: [
                        Expanded(
                          child: PillInput(
                            controller: _text,
                            focusNode: _focus,
                            hint: _replyTo == null ? 'Add a comment' : 'Write a reply',
                            maxLines: 3,
                            maxLength: 1000,
                            textCapitalization: TextCapitalization.sentences,
                            textInputAction: TextInputAction.send,
                            onSubmitted: (_) => _send(),
                          ),
                        ),
                        const SizedBox(width: 6),
                        CircleIconButton(icon: LucideIcons.send, ink: true, tooltip: 'Send', onPressed: _sending ? null : _send),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _CommentTile extends StatelessWidget {
  final PostComment comment;
  final bool reply;
  final VoidCallback? onReply;
  final VoidCallback? onDelete;
  const _CommentTile({required this.comment, this.reply = false, this.onReply, this.onDelete});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final c = comment;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GestureDetector(
            onTap: () => openPostAuthor(context, c.author.type, c.author.key),
            child: PostAuthorAvatar(author: c.author, radius: reply ? 14 : 17),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                GlassCard(
                  blur: false,
                  shadow: false,
                  radius: 18,
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(c.author.name, style: tt.labelLarge, maxLines: 1, overflow: TextOverflow.ellipsis),
                      const SizedBox(height: 2),
                      MentionText(text: c.text, mentions: c.mentions, style: tt.bodyMedium),
                    ],
                  ),
                ),
                Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 4,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(left: 8),
                      child: Text(fmtAgo(c.createdAt), style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    ),
                    if (onReply != null) TextButton(onPressed: onReply, child: const Text('Reply')),
                    if (onDelete != null)
                      TextButton(onPressed: onDelete, style: TextButton.styleFrom(foregroundColor: Theme.of(context).colorScheme.error), child: const Text('Delete'))
                    else
                      TextButton(
                        onPressed: () => showReportSheet(context, targetType: 'comment', targetId: c.id, targetName: 'this comment'),
                        style: TextButton.styleFrom(foregroundColor: b.onSurfaceVariant),
                        child: const Text('Report'),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
