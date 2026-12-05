import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'post_card.dart';
import 'post_composer.dart';
import 'social_providers.dart';

String pagePostsSource(String slug) => 'page:$slug';
String creatorPostsSource(String handle) => 'creator:${handle.toLowerCase()}';

class NewPostButton extends ConsumerWidget {
  final String source;
  final String? asPageId;
  final String label;
  const NewPostButton({super.key, required this.source, this.asPageId, this.label = 'New post'});

  @override
  Widget build(BuildContext context, WidgetRef ref) => PillButton(
    label: label,
    trailingIcon: LucideIcons.squarePen,
    onPressed: () => showPostComposer(context, ref, asPageId: asPageId, source: source),
  );
}

List<Widget> postsSlivers(BuildContext context, WidgetRef ref, String source, {bool canPost = false, String? asPageId}) {
  final s = ref.watch(postsProvider(source));
  return [
    if (canPost)
      SliverToBoxAdapter(
        child: Padding(padding: const EdgeInsets.fromLTRB(20, 4, 20, 14), child: NewPostButton(source: source, asPageId: asPageId)),
      ),
    if (s.loading && s.items.isEmpty)
      const SliverToBoxAdapter(
        child: Padding(padding: EdgeInsets.symmetric(horizontal: 20, vertical: 8), child: ShimmerSkeleton(height: 180)),
      )
    else if (s.error != null && s.items.isEmpty)
      SliverToBoxAdapter(child: ErrorView(error: s.error!, onRetry: () => ref.read(postsProvider(source).notifier).refresh()))
    else if (s.items.isEmpty)
      const SliverToBoxAdapter(
        child: EmptyState(icon: LucideIcons.newspaper, title: 'No posts yet', subtitle: 'Updates will show here.'),
      )
    else
      SliverList.builder(
        itemCount: s.items.length,
        itemBuilder: (_, i) => StaggerIn(
          key: ValueKey(s.items[i].id),
          index: i % VelvetMotion.staggerMax,
          child: PostCard(post: s.items[i]),
        ),
      ),
    if (s.loadingMore)
      const SliverToBoxAdapter(
        child: Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator())),
      ),
  ];
}

class PostsColumn extends ConsumerWidget {
  final String source;
  final bool canPost;
  const PostsColumn({super.key, required this.source, this.canPost = false});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(postsProvider(source));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (canPost) Padding(padding: const EdgeInsets.only(bottom: 14), child: NewPostButton(source: source)),
        if (s.loading && s.items.isEmpty)
          const ShimmerSkeleton(height: 160)
        else if (s.items.isEmpty)
          const EmptyState(icon: LucideIcons.newspaper, title: 'No posts yet', subtitle: 'Updates will show here.')
        else ...[
          for (final p in s.items) PostCard(post: p, inset: false),
          if (!s.done)
            TextButton(
              onPressed: s.loadingMore ? null : () => ref.read(postsProvider(source).notifier).loadMore(),
              child: Text(s.loadingMore ? 'Loading…' : 'Load more posts'),
            ),
        ],
      ],
    );
  }
}
