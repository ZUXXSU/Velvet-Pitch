import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:video_player/video_player.dart';

import '../core/providers/session_controller.dart';
import '../core/router/routes.dart';
import '../shared/assets/app_images.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'network_repository.dart';
import 'network_widgets.dart';

Future<void> openStoryViewer(BuildContext context, List<StoryRing> rings, int start, {void Function(String id)? onSeen}) {
  if (rings.isEmpty) return Future.value();
  return Navigator.of(context, rootNavigator: true).push(
    PageRouteBuilder<void>(
      opaque: false,
      barrierColor: Colors.black,
      transitionDuration: const Duration(milliseconds: 260),
      reverseTransitionDuration: const Duration(milliseconds: 200),
      pageBuilder: (_, _, _) => StoryViewerScreen(rings: rings, start: start, onSeen: onSeen),
      transitionsBuilder: (_, a, _, child) => FadeTransition(
        opacity: a,
        child: ScaleTransition(scale: Tween(begin: 0.94, end: 1.0).animate(CurvedAnimation(parent: a, curve: Curves.easeOutCubic)), child: child),
      ),
    ),
  );
}

String _ago(DateTime? d) {
  if (d == null) return '';
  final m = DateTime.now().difference(d).inMinutes.clamp(1, 1 << 30);
  if (m < 60) return '${m}m';
  final h = (m / 60).round();
  return h < 48 ? '${h}h' : '${(h / 24).round()}d';
}

class StoryViewerScreen extends ConsumerStatefulWidget {
  final List<StoryRing> rings;
  final int start;
  final void Function(String id)? onSeen;
  const StoryViewerScreen({super.key, required this.rings, required this.start, this.onSeen});

  @override
  ConsumerState<StoryViewerScreen> createState() => _StoryViewerScreenState();
}

class _StoryViewerScreenState extends ConsumerState<StoryViewerScreen> with SingleTickerProviderStateMixin {
  late int _ri = widget.start;
  int _si = 0;
  late final AnimationController _progress = AnimationController(vsync: this)..addStatusListener(_onStatus);
  VideoPlayerController? _video;
  double _drag = 0;

  StoryRing get _ring => widget.rings[_ri];
  Story get _story => _ring.stories[_si];

  @override
  void initState() {
    super.initState();
    _si = _firstUnseen(_ring);
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  int _firstUnseen(StoryRing r) {
    final i = r.stories.indexWhere((s) => !s.seen);
    return i < 0 ? 0 : i;
  }

  void _onStatus(AnimationStatus s) {
    if (s == AnimationStatus.completed) _next();
  }

  Future<void> _load() async {
    _progress.stop();
    _progress.value = 0;
    final old = _video;
    _video = null;
    await old?.dispose();
    final s = _story;
    _markSeen(s);
    if (s.isVideo && !s.mediaUrl.startsWith('assets/')) {
      final c = VideoPlayerController.networkUrl(Uri.parse(s.mediaUrl));
      _video = c;
      try {
        await c.initialize();
        if (!mounted || _video != c) return;
        await c.setVolume(0);
        final d = c.value.duration;
        _progress.duration = d > const Duration(seconds: 15) || d == Duration.zero ? const Duration(seconds: 15) : d;
        await c.play();
      } catch (_) {
        _progress.duration = const Duration(seconds: 5);
      }
    } else {
      _progress.duration = Duration(milliseconds: s.durationMs.clamp(1000, 15000));
    }
    if (mounted) {
      setState(() {});
      _progress.forward(from: 0);
    }
  }

  void _markSeen(Story s) {
    if (s.seen || ref.read(currentUserIdProvider) == null) return;
    widget.onSeen?.call(s.id);
    ref.read(networkRepositoryProvider).view(s.id).catchError((_) {});
  }

  void _next() {
    if (_si < _ring.stories.length - 1) {
      _si++;
    } else if (_ri < widget.rings.length - 1) {
      _ri++;
      _si = _firstUnseen(_ring);
    } else {
      _close();
      return;
    }
    HapticFeedback.selectionClick();
    _load();
  }

  void _prev() {
    if (_si > 0) {
      _si--;
    } else if (_ri > 0) {
      _ri--;
      _si = 0;
    }
    _load();
  }

  void _jumpRing(int delta) {
    final n = _ri + delta;
    if (n < 0 || n >= widget.rings.length) return delta > 0 ? _close() : null;
    _ri = n;
    _si = _firstUnseen(_ring);
    _load();
  }

  void _pause() {
    _progress.stop();
    _video?.pause();
  }

  void _resume() {
    _progress.forward();
    _video?.play();
  }

  void _close() {
    _progress.stop();
    if (mounted) Navigator.of(context).maybePop();
  }

  Future<void> _showViewers() async {
    _pause();
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (c) => _ViewersSheet(storyId: _story.id),
    );
    if (mounted) _resume();
  }

  Future<void> _delete() async {
    _pause();
    try {
      await ref.read(networkRepositoryProvider).remove(_story.id);
      ref.invalidate(storiesStripProvider);
      if (mounted) showSnack(context, 'Story deleted');
      _close();
    } catch (e) {
      if (mounted) showError(context, e);
      _resume();
    }
  }

  void _openLink() {
    final l = _story.link;
    if (l == null) return;
    _close();
    if (l.type == 'page' && l.slug != null) {
      context.push(Routes.page(l.slug!));
    } else if (l.type == 'campaign') {
      context.push(Routes.campaignLink(l.id));
    }
  }

  @override
  void dispose() {
    _progress.dispose();
    _video?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = _story;
    final tt = Theme.of(context).textTheme;
    final isAuthor = s.viewsCount != null;
    final v = _video;
    return Scaffold(
      backgroundColor: Colors.black,
      body: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onLongPressStart: (_) => _pause(),
        onLongPressEnd: (_) => _resume(),
        onTapUp: (d) => d.localPosition.dx < MediaQuery.sizeOf(context).width / 3 ? _prev() : _next(),
        onHorizontalDragEnd: (d) {
          final vx = d.primaryVelocity ?? 0;
          if (vx.abs() > 200) _jumpRing(vx < 0 ? 1 : -1);
        },
        onVerticalDragUpdate: (d) => setState(() => _drag = (_drag + d.delta.dy).clamp(0, 400)),
        onVerticalDragEnd: (d) {
          if (_drag > 120 || (d.primaryVelocity ?? 0) > 700) {
            _close();
          } else {
            setState(() => _drag = 0);
          }
        },
        child: Transform.translate(
          offset: Offset(0, _drag),
          child: Opacity(
            opacity: (1 - _drag / 600).clamp(0.3, 1.0),
            child: Stack(
              fit: StackFit.expand,
              children: [
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 220),
                  child: KeyedSubtree(
                    key: ValueKey(s.id),
                    child: v != null && v.value.isInitialized
                        ? Center(child: AspectRatio(aspectRatio: v.value.aspectRatio, child: VideoPlayer(v)))
                        : VelvetImage(url: s.mediaUrl, fallback: AppImages.coverCreatorDefault, fit: BoxFit.contain),
                  ),
                ),
                const Positioned(
                  left: 0,
                  right: 0,
                  top: 0,
                  height: 160,
                  child: DecoratedBox(
                    decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Colors.black54, Colors.transparent])),
                  ),
                ),
                const Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 200,
                  child: DecoratedBox(
                    decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Colors.black54, Colors.transparent])),
                  ),
                ),
                SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(10, 8, 10, 12),
                    child: Column(
                      children: [
                        AnimatedBuilder(
                          animation: _progress,
                          builder: (_, _) => Row(
                            children: [
                              for (var i = 0; i < _ring.stories.length; i++)
                                Expanded(
                                  child: Padding(
                                    padding: const EdgeInsets.symmetric(horizontal: 2),
                                    child: ClipRRect(
                                      borderRadius: BorderRadius.circular(2),
                                      child: LinearProgressIndicator(
                                        minHeight: 2.5,
                                        value: i < _si ? 1 : (i == _si ? _progress.value : 0),
                                        backgroundColor: Colors.white24,
                                        valueColor: const AlwaysStoppedAnimation(Colors.white),
                                      ),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            ActorAvatar(actor: _ring.author, radius: 17),
                            const SizedBox(width: 8),
                            Flexible(
                              child: Text(
                                _ring.author.name,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: tt.labelLarge?.copyWith(color: Colors.white, fontWeight: FontWeight.w700),
                              ),
                            ),
                            const SizedBox(width: 6),
                            Text(_ago(s.createdAt), style: tt.labelMedium?.copyWith(color: Colors.white70)),
                            const Spacer(),
                            if (isAuthor)
                              IconButton(onPressed: _delete, tooltip: 'Delete story', icon: const Icon(LucideIcons.trash2, color: Colors.white)),
                            IconButton(onPressed: _close, tooltip: 'Close', icon: const Icon(LucideIcons.x, color: Colors.white)),
                          ],
                        ),
                        const Spacer(),
                        if (s.caption != null && s.caption!.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
                            child: Text(s.caption!, style: tt.bodyLarge?.copyWith(color: Colors.white), maxLines: 4, overflow: TextOverflow.ellipsis),
                          ),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          alignment: WrapAlignment.center,
                          children: [
                            if (s.link != null)
                              FilledButton.icon(
                                style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: Colors.black, shape: const StadiumBorder()),
                                onPressed: _openLink,
                                icon: const Icon(LucideIcons.arrowUpRight, size: 18),
                                label: ConstrainedBox(
                                  constraints: const BoxConstraints(maxWidth: 220),
                                  child: Text(
                                    s.link!.type == 'campaign' ? 'Apply: ${s.link!.label}' : 'Visit ${s.link!.label}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              ),
                            if (isAuthor)
                              FilledButton.tonalIcon(
                                style: FilledButton.styleFrom(backgroundColor: Colors.white24, foregroundColor: Colors.white, shape: const StadiumBorder()),
                                onPressed: _showViewers,
                                icon: const Icon(LucideIcons.eye, size: 18),
                                label: Text('${s.viewsCount ?? 0}'),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ViewersSheet extends ConsumerWidget {
  final String storyId;
  const _ViewersSheet({required this.storyId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return VelvetSheet(
      child: FutureBuilder<(int, List<NetworkActor>)>(
        future: ref.read(networkRepositoryProvider).viewers(storyId),
        builder: (c, snap) {
          final data = snap.data;
          return Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(data == null ? 'Viewers' : 'Viewed by ${data.$1}', style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 12),
              if (data == null)
                const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
              else if (data.$2.isEmpty)
                const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: Text('No views yet.'))
              else
                ConstrainedBox(
                  constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.5),
                  child: ListView(shrinkWrap: true, children: [for (final a in data.$2) ActorTile(actor: a)]),
                ),
            ],
          );
        },
      ),
    );
  }
}
