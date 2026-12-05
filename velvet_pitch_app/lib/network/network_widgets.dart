import 'package:flutter/material.dart';
import '../core/push/push_service.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/providers/providers.dart';
import '../core/router/routes.dart';
import '../shared/assets/app_images.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'network_repository.dart';
import 'story_viewer.dart';

String _fmt(int n) => n >= 1000000 ? '${(n / 1000000).toStringAsFixed(1)}M' : n >= 1000 ? '${(n / 1000).toStringAsFixed(1)}K' : '$n';

String _title(String s) => s.isEmpty ? s : s[0].toUpperCase() + s.substring(1).replaceAll('_', ' ');

void openActor(BuildContext context, NetworkActor a) {
  if (a.isPage && a.slug != null) {
    context.push(Routes.page(a.slug!));
  } else if (a.handle != null) {
    context.push(Routes.creatorPublic(a.handle!));
  }
}

class ActorAvatar extends StatelessWidget {
  final NetworkActor actor;
  final double radius;
  const ActorAvatar({super.key, required this.actor, this.radius = 22});
  @override
  Widget build(BuildContext context) =>
      Avatar(url: actor.avatarUrl, radius: radius, fallbackAsset: actor.isPage ? AppImages.avatarBrandDefault : AppImages.avatarCreatorDefault);
}

class ActorTile extends StatelessWidget {
  final NetworkActor actor;
  final Widget? trailing;
  const ActorTile({super.key, required this.actor, this.trailing});
  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final sub = [
      actor.isPage ? 'Brand' : '@${actor.handle ?? ''}',
      if (actor.category.isNotEmpty) _title(actor.category),
      if ((actor.city ?? '').isNotEmpty) actor.city!,
    ].join(' · ');
    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 4),
      leading: ActorAvatar(actor: actor, radius: 20),
      title: Row(
        children: [
          Flexible(child: Text(actor.name, maxLines: 1, overflow: TextOverflow.ellipsis)),
          if (actor.verified) Padding(padding: const EdgeInsets.only(left: 4), child: Icon(LucideIcons.badgeCheck, size: 15, color: b.info)),
        ],
      ),
      subtitle: Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis),
      trailing: trailing,
      onTap: () => openActor(context, actor),
    );
  }
}

class ActorRail extends StatelessWidget {
  final String title;
  final List<NetworkActor> actors;
  final EdgeInsets padding;
  const ActorRail({super.key, required this.title, required this.actors, this.padding = const EdgeInsets.symmetric(horizontal: 20)});
  @override
  Widget build(BuildContext context) {
    if (actors.isEmpty) return const SizedBox.shrink();
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(padding: EdgeInsets.fromLTRB(padding.left, 16, padding.right, 8), child: Text(title, style: tt.titleLarge)),
        SizedBox(
          height: 150 * scale,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: padding,
            itemCount: actors.length,
            separatorBuilder: (_, _) => const SizedBox(width: 10),
            itemBuilder: (c, i) {
              final a = actors[i];
              return StaggerIn(
                index: i,
                child: GlassCard(
                  blur: false,
                  padding: const EdgeInsets.all(10),
                  radius: 22,
                  onTap: () => openActor(c, a),
                  child: SizedBox(
                    width: 104,
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        ActorAvatar(actor: a, radius: 28),
                        const SizedBox(height: 8),
                        Text(a.name, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: tt.labelLarge),
                        Text(
                          a.category.isNotEmpty ? _title(a.category) : (a.isPage ? 'Brand' : '@${a.handle ?? ''}'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class StoryRingAvatar extends StatelessWidget {
  final NetworkActor actor;
  final bool unseen;
  final double radius;
  final String? label;
  final VoidCallback? onTap;
  const StoryRingAvatar({super.key, required this.actor, this.unseen = true, this.radius = 30, this.label, this.onTap});
  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final ring = Container(
      padding: const EdgeInsets.all(2.5),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: unseen ? SweepGradient(colors: [b.accent, const Color(0xFFF9A8D4), const Color(0xFFC084FC), b.accent]) : null,
        color: unseen ? null : b.outline,
      ),
      child: Container(
        padding: const EdgeInsets.all(2),
        decoration: BoxDecoration(shape: BoxShape.circle, color: b.surfaceSolid),
        child: ActorAvatar(actor: actor, radius: radius),
      ),
    );
    return Semantics(
      button: true,
      label: 'Stories by ${actor.name}',
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: label == null
            ? ring
            : SizedBox(
                width: radius * 2 + 14,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ring,
                    const SizedBox(height: 4),
                    Text(label!, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelSmall),
                  ],
                ),
              ),
      ),
    );
  }
}

class StoriesStrip extends ConsumerStatefulWidget {
  const StoriesStrip({super.key});
  @override
  ConsumerState<StoriesStrip> createState() => _StoriesStripState();
}

class _StoriesStripState extends ConsumerState<StoriesStrip> {
  final Set<String> _seen = {};

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final canPost = session.isCreator || session.isBrand;
    final value = ref.watch(storiesStripProvider);
    final rings = (value.value ?? const <StoryRing>[])
        .map((r) => StoryRing(author: r.author, stories: [for (final s in r.stories) _seen.contains(s.id) ? s.markSeen() : s]))
        .toList();
    if (!canPost && rings.isEmpty) return const SizedBox.shrink();
    final b = context.velvet;
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6);
    return SizedBox(
      height: 64 + 26 * scale + 14,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(16, 6, 16, 0),
        children: [
          if (canPost)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Semantics(
                button: true,
                label: 'Add a story',
                child: InkWell(
                  borderRadius: BorderRadius.circular(40),
                  onTap: () => showStoryComposer(context, ref),
                  child: SizedBox(
                    width: 74,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 69,
                          height: 69,
                          decoration: BoxDecoration(shape: BoxShape.circle, color: b.surfaceMuted, border: Border.all(color: b.accent.withValues(alpha: 0.6), width: 2)),
                          child: Icon(LucideIcons.plus, color: b.accent),
                        ),
                        const SizedBox(height: 4),
                        Text('Your story', maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelSmall),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          if (value.isLoading && rings.isEmpty)
            for (var i = 0; i < 4; i++)
              const Padding(
                padding: EdgeInsets.only(right: 10),
                child: ShimmerSkeleton(width: 68, height: 68, borderRadius: BorderRadius.all(Radius.circular(34))),
              ),
          for (var i = 0; i < rings.length; i++)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: StaggerIn(
                index: i,
                child: StoryRingAvatar(
                  actor: rings[i].author,
                  unseen: rings[i].hasUnseen,
                  label: rings[i].author.name,
                  onTap: () => openStoryViewer(context, rings, i, onSeen: (id) => setState(() => _seen.add(id))),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

Future<void> showStoryComposer(BuildContext context, WidgetRef ref, {String? pageId}) async {
  final kind = await showModalBottomSheet<String>(
    context: context,
    builder: (c) => SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(leading: const Icon(LucideIcons.image), title: const Text('Photo'), onTap: () => Navigator.pop(c, 'image')),
          ListTile(leading: const Icon(LucideIcons.video), title: const Text('Short video (15s)'), onTap: () => Navigator.pop(c, 'video')),
          ListTile(leading: const Icon(LucideIcons.camera), title: const Text('Take photo'), onTap: () => Navigator.pop(c, 'camera')),
          const SizedBox(height: 12),
        ],
      ),
    ),
  );
  if (kind == null || !context.mounted) return;
  final picker = ImagePicker();
  final XFile? f = switch (kind) {
    'video' => await picker.pickVideo(source: ImageSource.gallery, maxDuration: const Duration(seconds: 15)),
    'camera' => await picker.pickImage(source: ImageSource.camera, maxWidth: 1440, imageQuality: 85),
    _ => await picker.pickImage(source: ImageSource.gallery, maxWidth: 1440, imageQuality: 85),
  };
  if (f == null || !context.mounted) return;
  final result = await showModalBottomSheet<(String, StoryLink?)>(context: context, isScrollControlled: true, builder: (c) => const _CaptionSheet());
  if (result == null || !context.mounted) return;
  final (caption, link) = result;
  try {
    final isVideo = kind == 'video';
    final bytes = await f.readAsBytes();
    final name = f.name.toLowerCase();
    final type = f.mimeType ??
        (isVideo ? (name.endsWith('.mov') ? 'video/quicktime' : 'video/mp4') : (name.endsWith('.png') ? 'image/png' : 'image/jpeg'));
    final uploads = ref.read(uploadsRepositoryProvider);
    final target = await uploads.presign(purpose: 'story', contentType: type, sizeBytes: bytes.length);
    final key = await uploads.upload(target, bytes);
    await ref.read(networkRepositoryProvider).create(mediaKey: key, isVideo: isVideo, caption: caption.trim(), pageId: pageId, link: link);
    ref.invalidate(storiesStripProvider);
    ref.invalidate(myStoriesProvider);
    HapticFeedback.mediumImpact();
    if (context.mounted) showSnack(context, 'Story shared for 24 hours');
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}

class _CaptionSheet extends ConsumerStatefulWidget {
  const _CaptionSheet();
  @override
  ConsumerState<_CaptionSheet> createState() => _CaptionSheetState();
}

class _CaptionSheetState extends ConsumerState<_CaptionSheet> {
  final _c = TextEditingController();
  final _q = TextEditingController();
  StoryLink? _link;
  List<StoryLink> _options = const [];
  int _seq = 0;

  @override
  void dispose() {
    _c.dispose();
    _q.dispose();
    super.dispose();
  }

  Future<void> _search(String v) async {
    final q = v.trim();
    final n = ++_seq;
    if (q.isEmpty) return setState(() => _options = const []);
    try {
      final r = await ref.read(networkRepositoryProvider).searchLinks(q);
      if (mounted && n == _seq) setState(() => _options = r);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
    child: VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('New story', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 12),
          TextField(controller: _c, maxLength: 200, decoration: const InputDecoration(hintText: 'Caption (optional)')),
          if (_link != null)
            InputChip(
              avatar: const Icon(LucideIcons.link2, size: 16),
              label: Text(_link!.label, maxLines: 1, overflow: TextOverflow.ellipsis),
              onDeleted: () => setState(() => _link = null),
            )
          else ...[
            TextField(
              controller: _q,
              maxLength: 80,
              onChanged: _search,
              decoration: const InputDecoration(hintText: 'Link a campaign or page (optional)', prefixIcon: Icon(LucideIcons.link2)),
            ),
            for (final o in _options)
              ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                title: Text(o.label, maxLines: 1, overflow: TextOverflow.ellipsis),
                trailing: Text(o.type == 'campaign' ? 'Campaign' : 'Page'),
                onTap: () => setState(() {
                  _link = o;
                  _options = const [];
                }),
              ),
          ],
          const SizedBox(height: 8),
          PillButton(label: 'Share story', onPressed: () => Navigator.pop(context, (_c.text, _link))),
        ],
      ),
    ),
  );
}

class HighlightsRow extends ConsumerWidget {
  final String kind;
  final String keyId;
  final bool canEdit;
  final String? pageId;
  const HighlightsRow({super.key, required this.kind, required this.keyId, this.canEdit = false, this.pageId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(highlightsProvider((kind, keyId))).value ?? const <Highlight>[];
    if (list.isEmpty && !canEdit) return const SizedBox.shrink();
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6);
    final rings = [for (final h in list) StoryRing(author: h.stories.isEmpty ? NetworkActor(kind: kind, id: h.id, name: h.title) : h.stories.first.author, stories: h.stories)];
    Widget bubble({required Widget child, required String label, VoidCallback? onTap, VoidCallback? onLongPress}) => Padding(
      padding: const EdgeInsets.only(right: 12),
      child: InkWell(
        borderRadius: BorderRadius.circular(40),
        onTap: onTap,
        onLongPress: onLongPress,
        child: SizedBox(
          width: 68,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 60,
                height: 60,
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(shape: BoxShape.circle, color: b.surfaceMuted, border: Border.all(color: b.outline, width: 1.5)),
                child: child,
              ),
              const SizedBox(height: 4),
              Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.labelSmall),
            ],
          ),
        ),
      ),
    );
    return SizedBox(
      height: 60 + 24 * scale + 8,
      child: ListView(
        scrollDirection: Axis.horizontal,
        children: [
          if (canEdit)
            bubble(
              label: 'New',
              child: Icon(LucideIcons.plus, color: b.onSurfaceVariant),
              onTap: () => showModalBottomSheet<void>(
                context: context,
                isScrollControlled: true,
                builder: (_) => _HighlightEditor(pageId: pageId, onSaved: () => ref.invalidate(highlightsProvider((kind, keyId)))),
              ),
            ),
          for (var i = 0; i < list.length; i++)
            bubble(
              label: list[i].title,
              child: VelvetImage(url: list[i].coverUrl, fallback: AppImages.coverCreatorDefault),
              onTap: () => openStoryViewer(context, rings, i),
              onLongPress: canEdit
                  ? () async {
                      try {
                        await ref.read(networkRepositoryProvider).deleteHighlight(list[i].id);
                        ref.invalidate(highlightsProvider((kind, keyId)));
                        if (context.mounted) showSnack(context, 'Highlight removed');
                      } catch (e) {
                        if (context.mounted) showError(context, e);
                      }
                    }
                  : null,
            ),
        ],
      ),
    );
  }
}

class _HighlightEditor extends ConsumerStatefulWidget {
  final String? pageId;
  final VoidCallback onSaved;
  const _HighlightEditor({this.pageId, required this.onSaved});
  @override
  ConsumerState<_HighlightEditor> createState() => _HighlightEditorState();
}

class _HighlightEditorState extends ConsumerState<_HighlightEditor> {
  final _title = TextEditingController();
  final List<String> _picked = [];
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      await ref.read(networkRepositoryProvider).createHighlight(_title.text.trim(), _picked, pageId: widget.pageId);
      widget.onSaved();
      if (mounted) Navigator.pop(context);
    } catch (e) {
      if (mounted) showError(context, e);
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final mine = ref.watch(myStoriesProvider(widget.pageId));
    final b = context.velvet;
    final stories = mine.value ?? const <Story>[];
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: VelvetSheet(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('New highlight', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 12),
            TextField(controller: _title, maxLength: 30, onChanged: (_) => setState(() {}), decoration: const InputDecoration(hintText: 'Title')),
            const SizedBox(height: 8),
            if (mine.isLoading)
              const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator()))
            else if (stories.isEmpty)
              const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text('Share a story first, then pin it here.'))
            else
              ConstrainedBox(
                constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.4),
                child: GridView.count(
                  shrinkWrap: true,
                  crossAxisCount: 3,
                  childAspectRatio: 9 / 16,
                  mainAxisSpacing: 8,
                  crossAxisSpacing: 8,
                  children: [
                    for (final s in stories)
                      GestureDetector(
                        onTap: () => setState(() => _picked.contains(s.id) ? _picked.remove(s.id) : _picked.add(s.id)),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 180),
                          clipBehavior: Clip.antiAlias,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: _picked.contains(s.id) ? b.accent : Colors.transparent, width: 3),
                          ),
                          child: s.isVideo
                              ? ColoredBox(color: b.surfaceMuted, child: Icon(LucideIcons.video, color: b.onSurfaceVariant))
                              : VelvetImage(url: s.mediaUrl, fallback: AppImages.coverCreatorDefault),
                        ),
                      ),
                  ],
                ),
              ),
            const SizedBox(height: 12),
            PillButton(label: 'Save highlight', loading: _busy, onPressed: _title.text.trim().isEmpty || _picked.isEmpty || _busy ? null : _save),
          ],
        ),
      ),
    );
  }
}

class CreatorNetworkCard extends ConsumerWidget {
  final String handle;
  final NetworkActor author;
  final bool isSelf;
  const CreatorNetworkCard({super.key, required this.handle, required this.author, this.isSelf = false});

  Future<void> _toggle(BuildContext context, WidgetRef ref, CreatorNetwork n) async {
    if (ref.read(currentUserIdProvider) == null) {
      context.push(Routes.welcome);
      return;
    }
    HapticFeedback.selectionClick();
    try {
      await ref.read(networkRepositoryProvider).follow(handle, !n.following);
      ref.invalidate(creatorNetworkProvider(handle));
      ref.invalidate(suggestionsProvider);
      if (context.mounted && !n.following) ref.read(pushServiceProvider).maybePromptAfterAction(context);
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  void _list(BuildContext context, String which) => showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (_) => _NetworkListSheet(handle: handle, which: which),
  );

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final n = ref.watch(creatorNetworkProvider(handle)).value;
    final stories = ref.watch(authorStoriesProvider(('creator', handle))).value ?? const <Story>[];
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    Widget count(String label, int? v, String which) => InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () => _list(context, which),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AnimatedSwitcher(duration: const Duration(milliseconds: 220), child: Text(v == null ? '–' : _fmt(v), key: ValueKey(v), style: tt.titleLarge)),
            Text(label, style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant)),
          ],
        ),
      ),
    );
    return GlassCard(
      blur: false,
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 10,
            runSpacing: 10,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (stories.isNotEmpty)
                StoryRingAvatar(
                  actor: author,
                  radius: 22,
                  unseen: stories.any((s) => !s.seen),
                  onTap: () => openStoryViewer(context, [StoryRing(author: author, stories: stories)], 0),
                ),
              count('Followers', n?.followersCount, 'followers'),
              count('Following', n?.followingCount, 'following'),
              if (n != null && !n.isSelf && !isSelf)
                GlassButton(
                  label: n.following ? 'Following' : 'Follow',
                  leadingIcon: n.following ? LucideIcons.userCheck : LucideIcons.userPlus,
                  secondary: n.following,
                  compact: true,
                  expand: false,
                  trailingIcon: null,
                  onPressed: () => _toggle(context, ref, n),
                ),
            ],
          ),
          const SizedBox(height: 10),
          HighlightsRow(kind: 'creator', keyId: handle, canEdit: isSelf),
        ],
      ),
    );
  }
}

class _NetworkListSheet extends ConsumerWidget {
  final String handle;
  final String which;
  const _NetworkListSheet({required this.handle, required this.which});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final v = ref.watch(networkListProvider((handle, which)));
    final list = v.value ?? const <NetworkActor>[];
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(which == 'followers' ? 'Followers' : 'Following', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          if (v.isLoading)
            const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
          else if (list.isEmpty)
            Padding(padding: const EdgeInsets.symmetric(vertical: 16), child: Text(which == 'followers' ? 'No followers yet.' : 'Not following anyone yet.'))
          else
            ConstrainedBox(
              constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.6),
              child: ListView(shrinkWrap: true, children: [for (final a in list) ActorTile(actor: a)]),
            ),
        ],
      ),
    );
  }
}

class SimilarCreatorsRail extends ConsumerWidget {
  final String handle;
  const SimilarCreatorsRail({super.key, required this.handle});
  @override
  Widget build(BuildContext context, WidgetRef ref) =>
      ActorRail(title: 'Similar creators', actors: ref.watch(similarCreatorsProvider(handle)).value ?? const [], padding: EdgeInsets.zero);
}

class SimilarBrandsRail extends ConsumerWidget {
  final String slug;
  const SimilarBrandsRail({super.key, required this.slug});
  @override
  Widget build(BuildContext context, WidgetRef ref) => ActorRail(title: 'Similar brands', actors: ref.watch(similarPagesProvider(slug)).value ?? const []);
}

class SuggestedForYouRail extends ConsumerWidget {
  const SuggestedForYouRail({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => ActorRail(title: 'Suggested for you', actors: ref.watch(suggestionsProvider).value ?? const []);
}

class CityRankTile extends ConsumerWidget {
  final String handle;
  final String city;
  const CityRankTile({super.key, required this.handle, required this.city});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (city.isEmpty) return const SizedBox.shrink();
    final list = ref.watch(cityLeaderboardProvider(city)).value;
    if (list == null) return const SizedBox.shrink();
    final idx = list.indexWhere((c) => c.handle == handle.toLowerCase());
    final b = context.velvet;
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: GlassCard(
        blur: false,
        padding: const EdgeInsets.all(12),
        onTap: () => context.push(Routes.trendingCity(city)),
        child: Row(
          children: [
            CircleAvatar(radius: 20, backgroundColor: b.accentSoft, child: Icon(LucideIcons.trophy, color: b.accent, size: 20)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(idx >= 0 ? '#${idx + 1} trending in $city' : 'Top creators in $city', maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.titleSmall),
                  Text('See the $city leaderboard', maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                ],
              ),
            ),
            Icon(LucideIcons.chevronRight, color: b.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

class PageNetworkSection extends ConsumerWidget {
  final String slug;
  final NetworkActor author;
  final bool canEdit;
  final String pageId;
  const PageNetworkSection({super.key, required this.slug, required this.author, required this.pageId, this.canEdit = false});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final stories = ref.watch(authorStoriesProvider(('page', slug))).value ?? const <Story>[];
    final hl = ref.watch(highlightsProvider(('page', slug))).value ?? const <Highlight>[];
    if (stories.isEmpty && hl.isEmpty && !canEdit) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
      child: GlassCard(
        blur: false,
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                if (stories.isNotEmpty) ...[
                  StoryRingAvatar(
                    actor: author,
                    radius: 20,
                    unseen: stories.any((s) => !s.seen),
                    onTap: () => openStoryViewer(context, [StoryRing(author: author, stories: stories)], 0),
                  ),
                  const SizedBox(width: 10),
                ],
                Expanded(child: Text('Stories & highlights', maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.titleSmall)),
                if (canEdit)
                  GlassButton(
                    label: 'Story',
                    leadingIcon: LucideIcons.plus,
                    secondary: true,
                    compact: true,
                    expand: false,
                    trailingIcon: null,
                    onPressed: () async {
                      await showStoryComposer(context, ref, pageId: pageId);
                      ref.invalidate(authorStoriesProvider(('page', slug)));
                    },
                  ),
              ],
            ),
            const SizedBox(height: 10),
            HighlightsRow(kind: 'page', keyId: slug, canEdit: canEdit, pageId: canEdit ? pageId : null),
          ],
        ),
      ),
    );
  }
}

class TrendingSection extends ConsumerWidget {
  final bool showMore;
  final int limit;
  const TrendingSection({super.key, this.showMore = true, this.limit = 5});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(trendingProvider).value;
    if (t == null || t.isEmpty) return const SizedBox.shrink();
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    Widget rank(NetworkActor a) => ListTile(
      contentPadding: EdgeInsets.zero,
      dense: true,
      leading: SizedBox(
        width: 64,
        child: Row(
          children: [
            SizedBox(width: 20, child: Text('${a.rank}', textAlign: TextAlign.center, style: tt.labelLarge?.copyWith(color: a.rank <= 3 ? b.accent : b.onSurfaceVariant, fontWeight: FontWeight.w800))),
            const SizedBox(width: 6),
            ActorAvatar(actor: a, radius: 18),
          ],
        ),
      ),
      title: Text(a.name, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text('${_fmt(a.followers)} followers${(a.city ?? '').isNotEmpty ? ' · ${a.city}' : ''}', maxLines: 1, overflow: TextOverflow.ellipsis),
      trailing: a.newFollowers > 0 ? Text('+${a.newFollowers}', style: tt.labelMedium?.copyWith(color: b.accent, fontWeight: FontWeight.w700)) : null,
      onTap: () => openActor(context, a),
    );
    Widget card(String title, IconData icon, List<Widget> children) => Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: GlassCard(
        blur: false,
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [Icon(icon, size: 16, color: b.accent), const SizedBox(width: 6), Text(title, style: tt.titleSmall)]),
            const SizedBox(height: 4),
            ...children,
          ],
        ),
      ),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 16, bottom: 8),
            child: Row(
              children: [
                Expanded(child: Text('Trending this week', style: tt.titleLarge)),
                if (showMore) TextButton(onPressed: () => context.push(Routes.trending), child: const Text('See all')),
              ],
            ),
          ),
          if (t.brands.isNotEmpty) card('Brands', LucideIcons.flame, [for (final a in t.brands.take(limit)) rank(a)]),
          if (t.creators.isNotEmpty) card('Creators', LucideIcons.flame, [for (final a in t.creators.take(limit)) rank(a)]),
          if (t.hashtags.isNotEmpty)
            card('Hashtags', LucideIcons.hash, [
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [for (final h in t.hashtags.take(limit * 2)) Chip(label: Text('#${h.tag} · ${_fmt(h.posts)}', overflow: TextOverflow.ellipsis))],
              ),
              const SizedBox(height: 6),
            ]),
        ],
      ),
    );
  }
}
