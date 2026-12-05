import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import 'velvet_image.dart';

class VelvetVideo extends StatefulWidget {
  final String asset;
  final String poster;
  final bool loop;
  final bool autoplay;
  final BoxFit fit;
  final Widget? fallback;

  const VelvetVideo({
    super.key,
    required this.asset,
    required this.poster,
    this.loop = true,
    this.autoplay = true,
    this.fit = BoxFit.cover,
    this.fallback,
  });

  @override
  State<VelvetVideo> createState() => _VelvetVideoState();
}

class _VelvetVideoState extends State<VelvetVideo> with WidgetsBindingObserver {
  VideoPlayerController? _controller;
  bool _ready = false;
  bool _failed = false;
  bool _started = false;
  bool _foreground = true;
  bool _visible = true;
  bool _reduced = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reduced = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    _visible = TickerMode.of(context);
    if (_reduced) {
      _disposeController();
    } else if (!_started && !_failed) {
      _start();
    }
    _syncPlayback();
  }

  @override
  void didUpdateWidget(covariant VelvetVideo old) {
    super.didUpdateWidget(old);
    if (old.asset != widget.asset) {
      _disposeController();
      _failed = false;
      _started = false;
      if (!_reduced) _start();
    } else if (old.loop != widget.loop) {
      _controller?.setLooping(widget.loop);
    }
    _syncPlayback();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    _syncPlayback();
  }

  Future<void> _start() async {
    _started = true;
    final c = VideoPlayerController.asset(widget.asset, videoPlayerOptions: VideoPlayerOptions(mixWithOthers: true));
    _controller = c;
    try {
      await c.initialize();
      if (!mounted || _controller != c) {
        await c.dispose();
        return;
      }
      await c.setVolume(0);
      await c.setLooping(widget.loop);
      setState(() => _ready = true);
      _syncPlayback();
    } catch (_) {
      if (_controller == c) {
        _controller = null;
        if (mounted) setState(() => _failed = true);
      }
      await c.dispose();
    }
  }

  void _syncPlayback() {
    final c = _controller;
    if (c == null || !_ready) return;
    final shouldPlay = widget.autoplay && _foreground && _visible && !_reduced;
    if (shouldPlay && !c.value.isPlaying && !(c.value.position >= c.value.duration && !widget.loop)) {
      c.play();
    } else if (!shouldPlay && c.value.isPlaying) {
      c.pause();
    }
  }

  void _disposeController() {
    final c = _controller;
    _controller = null;
    _ready = false;
    _started = false;
    c?.dispose();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _disposeController();
    super.dispose();
  }

  Widget _poster() => widget.fallback ?? VelvetImage(url: null, fallback: widget.poster, fit: widget.fit);

  @override
  Widget build(BuildContext context) {
    final c = _controller;
    final showVideo = _ready && c != null && !_failed && !_reduced;
    return Stack(
      fit: StackFit.expand,
      children: [
        _poster(),
        if (showVideo)
          ClipRect(
            child: FittedBox(
              fit: widget.fit,
              child: SizedBox(width: c.value.size.width, height: c.value.size.height, child: VideoPlayer(c)),
            ),
          ),
      ],
    );
  }
}
