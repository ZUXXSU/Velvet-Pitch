import 'package:flutter/material.dart';

import '../theme/velvet_tokens.dart';
import '../widgets/velvet/velvet.dart';
import 'splash_geometry.dart';
import 'splash_painters.dart';

const String kSplashTagline = 'Creators × brands, beautifully.';

class VelvetSplashAnimation extends StatefulWidget {
  final VoidCallback? onFinished;
  final Duration duration;
  final bool autoPlay;
  final double? progress;
  final bool? reduceMotion;

  const VelvetSplashAnimation({
    super.key,
    this.onFinished,
    this.duration = const Duration(milliseconds: 4000),
    this.autoPlay = true,
    this.progress,
    this.reduceMotion,
  });

  @override
  State<VelvetSplashAnimation> createState() => _VelvetSplashAnimationState();
}

class _VelvetSplashAnimationState extends State<VelvetSplashAnimation> with SingleTickerProviderStateMixin {
  late AnimationController _c;
  SplashGeometry? _geo;
  bool _done = false;
  bool _started = false;

  static const Duration _reducedDuration = Duration(milliseconds: 600);

  @override
  void initState() {
    super.initState();
    _c = AnimationController(vsync: this, duration: widget.duration)..addStatusListener(_onStatus);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started || !widget.autoPlay || widget.progress != null) return;
    _started = true;
    final reduce = widget.reduceMotion ?? MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    _c.duration = reduce ? _reducedDuration : widget.duration;
    _c.forward();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  void _onStatus(AnimationStatus s) {
    if (s == AnimationStatus.completed) _finish();
  }

  void _finish() {
    if (_done) return;
    _done = true;
    widget.onFinished?.call();
  }

  void _skip() {
    if (widget.progress != null) return;
    _c.stop();
    _c.value = 1;
    _finish();
  }

  SplashGeometry _geometry(Size size, bool dark) {
    final g = _geo;
    if (g != null && g.size == size && g.dark == dark) return g;
    return _geo = SplashGeometry.build(size, dark: dark);
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final b = context.velvet;
    final reduce = widget.reduceMotion ?? MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final Animation<double> t = widget.progress != null
        ? AlwaysStoppedAnimation<double>(widget.progress!)
        : (reduce ? const AlwaysStoppedAnimation<double>(1.0) : _c);
    final colors = SplashColors.of(b, dark);
    Widget body = Semantics(
      label: 'Velvet Pitch',
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _skip,
        child: Stack(
          fit: StackFit.expand,
          children: [
            const VelvetBackground(),
            LayoutBuilder(
              builder: (context, box) {
                final size = box.biggest;
                if (!size.isFinite || size.isEmpty) return const SizedBox.shrink();
                final geo = _geometry(size, dark);
                Widget layer(CustomPainter p) => CustomPaint(painter: p, size: size, isComplex: true);
                return RepaintBoundary(
                  child: ExcludeSemantics(
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        layer(BurstPainter(progress: t, geo: geo, colors: colors, front: false)),
                        layer(DiscPainter(progress: t, geo: geo, colors: colors)),
                        layer(LogoStrokePainter(progress: t, geo: geo, colors: colors)),
                        layer(StarPopPainter(progress: t, geo: geo, colors: colors)),
                        layer(BurstPainter(progress: t, geo: geo, colors: colors, front: true)),
                        layer(WritingPainter(progress: t, geo: geo, colors: colors)),
                        _Tagline(progress: t, geo: geo, dark: dark),
                      ],
                    ),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
    if (reduce && widget.progress == null) {
      body = FadeTransition(
        opacity: CurvedAnimation(parent: _c, curve: Curves.easeOut),
        child: body,
      );
    }
    return body;
  }
}

class _Tagline extends StatelessWidget {
  final Animation<double> progress;
  final SplashGeometry geo;
  final bool dark;
  const _Tagline({required this.progress, required this.geo, required this.dark});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return AnimatedBuilder(
      animation: progress,
      builder: (context, _) {
        final s = progress.value * kSplashTotalSeconds;
        final a = splashSeg(s, 3.0, 3.6, Curves.easeOut);
        if (a <= 0) return const SizedBox.shrink();
        return Positioned(
          left: 24,
          right: 24,
          top: geo.taglineTop.dy + (1 - a) * 8,
          child: Opacity(
            opacity: a,
            child: Text(
              kSplashTagline,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                fontStyle: FontStyle.italic,
                letterSpacing: 0.4,
                color: dark ? VelvetBrand.wordmarkDark.last : b.onSurfaceVariant,
              ),
            ),
          ),
        );
      },
    );
  }
}
