import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:intl/intl.dart';

import '../../../theme/velvet_glass.dart';

class StaggerIn extends StatefulWidget {
  final Widget child;
  final int index;
  final Duration duration;
  final double rise;
  final bool animate;

  const StaggerIn({
    super.key,
    required this.child,
    this.index = 0,
    this.duration = VelvetMotion.enterSmall,
    this.rise = VelvetMotion.riseDistance,
    this.animate = true,
  });

  static List<Widget> list(List<Widget> children, {int offset = 0}) => [
    for (var i = 0; i < children.length; i++) StaggerIn(index: i + offset, child: children[i]),
  ];

  @override
  State<StaggerIn> createState() => _StaggerInState();
}

class _StaggerInState extends State<StaggerIn> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this);
  Animation<double> _t = const AlwaysStoppedAnimation(1);
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (!widget.animate) {
      _c.value = 1;
      return;
    }
    if (VelvetMotion.reduce(context)) {
      _c.duration = VelvetMotion.reduced;
      _t = _c;
      _c.forward();
      return;
    }
    _t = delayedEnter(_c, VelvetMotion.staggerDelay(widget.index), widget.duration);
    _c.forward();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduce = VelvetMotion.reduce(context);
    return AnimatedBuilder(
      animation: _t,
      child: widget.child,
      builder: (context, child) {
        final t = _t.value;
        if (reduce) return Opacity(opacity: t, child: child);
        return Opacity(
          opacity: t.clamp(0.0, 1.0),
          child: Transform.translate(offset: Offset(0, widget.rise * (1 - t)), child: child),
        );
      },
    );
  }
}

Animation<double> delayedEnter(AnimationController c, Duration delay, Duration duration) {
  final total = delay + duration;
  c.duration = total;
  final start = total.inMicroseconds == 0 ? 0.0 : delay.inMicroseconds / total.inMicroseconds;
  return CurvedAnimation(
    parent: c,
    curve: Interval(start, 1, curve: VelvetMotion.enter),
  );
}

class CountUp extends StatelessWidget {
  final num value;
  final String Function(num v)? format;
  final TextStyle? style;
  final Duration duration;
  final TextAlign? textAlign;

  const CountUp({super.key, required this.value, this.format, this.style, this.duration = VelvetMotion.countUp, this.textAlign});

  @override
  Widget build(BuildContext context) {
    final reduce = VelvetMotion.reduce(context);
    final fmt = format ?? (v) => NumberFormat.decimalPattern('en_IN').format(v.round());
    final s = (style ?? DefaultTextStyle.of(context).style).copyWith(fontFeatures: const [FontFeature.tabularFigures()]);
    if (reduce) return Text(fmt(value), style: s, textAlign: textAlign);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: value.toDouble()),
      duration: duration,
      curve: VelvetMotion.enter,
      builder: (context, v, _) => Text(fmt(value is int ? v.round() : v), style: s, textAlign: textAlign),
    );
  }
}

class DrawCheck extends StatefulWidget {
  final double size;
  final Color? color;
  final Color? background;
  final Duration delay;

  const DrawCheck({super.key, this.size = 72, this.color, this.background, this.delay = Duration.zero});

  @override
  State<DrawCheck> createState() => _DrawCheckState();
}

class _DrawCheckState extends State<DrawCheck> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: VelvetMotion.draw);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_c.isAnimating || _c.value > 0) return;
    if (VelvetMotion.reduce(context)) {
      _c.value = 1;
      return;
    }
    _c.duration = VelvetMotion.draw + widget.delay;
    _c.forward();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bg = widget.background ?? const Color(0xFF17B26A);
    final fg = widget.color ?? Colors.white;
    return Semantics(
      label: 'Success',
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final total = _c.duration?.inMicroseconds ?? 1;
            final lead = total == 0 ? 0.0 : widget.delay.inMicroseconds / total;
            final v = lead >= 1 ? _c.value : ((_c.value - lead) / (1 - lead)).clamp(0.0, 1.0);
            final disc = Curves.easeOutBack.transform((v * 1.6).clamp(0.0, 1.0));
            final stroke = ((v - 0.35) / 0.65).clamp(0.0, 1.0);
            return Transform.scale(
              scale: 0.6 + 0.4 * disc,
              child: Container(
                width: widget.size,
                height: widget.size,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: bg,
                  boxShadow: [
                    BoxShadow(
                      color: bg.withValues(alpha: 0.4 * disc),
                      blurRadius: 24,
                      offset: const Offset(0, 10),
                    ),
                  ],
                  gradient: RadialGradient(
                    center: const Alignment(-0.3, -0.5),
                    colors: [Color.alphaBlend(Colors.white.withValues(alpha: 0.35), bg), bg],
                  ),
                ),
                child: CustomPaint(painter: _CheckPainter(stroke, fg)),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _CheckPainter extends CustomPainter {
  final double t;
  final Color color;
  _CheckPainter(this.t, this.color);

  @override
  void paint(Canvas canvas, Size size) {
    if (t <= 0) return;
    final w = size.width;
    final path = Path()
      ..moveTo(w * 0.28, w * 0.52)
      ..lineTo(w * 0.44, w * 0.67)
      ..lineTo(w * 0.73, w * 0.36);
    final metric = path.computeMetrics().first;
    canvas.drawPath(
      metric.extractPath(0, metric.length * t),
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = w * 0.085
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_CheckPainter old) => old.t != t || old.color != color;
}

class SparkleBurst extends StatefulWidget {
  final Widget child;
  final bool active;
  final Color? color;
  final int count;

  const SparkleBurst({super.key, required this.child, required this.active, this.color, this.count = 6});

  @override
  State<SparkleBurst> createState() => _SparkleBurstState();
}

class _SparkleBurstState extends State<SparkleBurst> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 560));

  @override
  void didUpdateWidget(SparkleBurst old) {
    super.didUpdateWidget(old);
    if (widget.active && !old.active && !VelvetMotion.reduce(context)) _c.forward(from: 0);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? const Color(0xFFF2C46D);
    return Stack(
      clipBehavior: Clip.none,
      alignment: Alignment.center,
      children: [
        ScaleTransition(
          scale: TweenSequence<double>([
            TweenSequenceItem(tween: Tween<double>(begin: 1, end: 1.25), weight: 35),
            TweenSequenceItem(tween: Tween<double>(begin: 1.25, end: 1).chain(CurveTween(curve: VelvetCurves.springBouncy)), weight: 65),
          ]).animate(_c),
          child: widget.child,
        ),
        Positioned.fill(
          child: IgnorePointer(
            child: RepaintBoundary(child: CustomPaint(painter: _BurstPainter(_c, color, widget.count))),
          ),
        ),
      ],
    );
  }
}

class _BurstPainter extends CustomPainter {
  final Animation<double> a;
  final Color color;
  final int count;
  _BurstPainter(this.a, this.color, this.count) : super(repaint: a);

  @override
  void paint(Canvas canvas, Size size) {
    final t = a.value;
    if (t <= 0 || t >= 1) return;
    final c = size.center(Offset.zero);
    final base = size.shortestSide * 0.5;
    final e = Curves.easeOutCubic.transform(t);
    final paint = Paint()..color = color.withValues(alpha: (1 - t).clamp(0.0, 1.0));
    for (var i = 0; i < count; i++) {
      final ang = -math.pi / 2 + i * 2 * math.pi / count;
      final d = base + base * 0.9 * e;
      final p = c + Offset(math.cos(ang), math.sin(ang)) * d;
      final r = 3.2 * (1 - t * 0.6);
      final star = Path()
        ..moveTo(p.dx, p.dy - r * 1.6)
        ..quadraticBezierTo(p.dx, p.dy, p.dx + r * 1.6, p.dy)
        ..quadraticBezierTo(p.dx, p.dy, p.dx, p.dy + r * 1.6)
        ..quadraticBezierTo(p.dx, p.dy, p.dx - r * 1.6, p.dy)
        ..quadraticBezierTo(p.dx, p.dy, p.dx, p.dy - r * 1.6)
        ..close();
      canvas.drawPath(star, paint);
    }
  }

  @override
  bool shouldRepaint(_BurstPainter old) => old.color != color || old.count != count;
}

class ShimmerSkeleton extends StatefulWidget {
  final double? width;
  final double height;
  final BorderRadius borderRadius;

  const ShimmerSkeleton({super.key, this.width, this.height = 16, this.borderRadius = const BorderRadius.all(Radius.circular(12))});

  static Widget card({double height = 120}) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: ShimmerSkeleton(height: height, borderRadius: const BorderRadius.all(Radius.circular(28))),
  );

  @override
  State<ShimmerSkeleton> createState() => _ShimmerSkeletonState();
}

class _ShimmerSkeletonState extends State<ShimmerSkeleton> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: VelvetMotion.shimmer);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (VelvetMotion.reduce(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final base = dark ? const Color(0xFF3A2040) : const Color(0xFFFFE6F1);
    final hi = dark ? const Color(0xFF52304F) : Colors.white;
    return Semantics(
      label: 'Loading',
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final x = -1.5 + 3 * _c.value;
            return Container(
              width: widget.width,
              height: widget.height,
              decoration: BoxDecoration(
                borderRadius: widget.borderRadius,
                gradient: LinearGradient(
                  begin: Alignment(x - 1, -0.3),
                  end: Alignment(x + 1, 0.3),
                  colors: [base, hi, base],
                  stops: const [0.25, 0.5, 0.75],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class SkeletonList extends StatelessWidget {
  final int count;
  final double itemHeight;
  final EdgeInsetsGeometry padding;
  const SkeletonList({super.key, this.count = 5, this.itemHeight = 112, this.padding = const EdgeInsets.all(20)});

  @override
  Widget build(BuildContext context) => ListView(
    padding: padding,
    physics: const NeverScrollableScrollPhysics(),
    children: [for (var i = 0; i < count; i++) ShimmerSkeleton.card(height: itemHeight)],
  );
}

class BlurUpImage extends StatelessWidget {
  final Widget child;
  const BlurUpImage({super.key, required this.child});

  static Widget frameBuilder(BuildContext context, Widget child, int? frame, bool sync) {
    if (sync) return child;
    final loaded = frame != null;
    final reduce = VelvetMotion.reduce(context);
    return AnimatedOpacity(
      opacity: loaded ? 1 : 0,
      duration: reduce ? VelvetMotion.reduced : VelvetMotion.enterLarge,
      curve: VelvetMotion.enter,
      child: AnimatedScale(scale: loaded || reduce ? 1 : 1.02, duration: VelvetMotion.enterLarge, curve: VelvetMotion.enter, child: child),
    );
  }

  @override
  Widget build(BuildContext context) => StaggerIn(child: child);
}

class VelvetPageTransitionsBuilder extends PageTransitionsBuilder {
  const VelvetPageTransitionsBuilder();

  @override
  Duration get transitionDuration => VelvetMotion.page;

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) => velvetPageTransition(context, animation, secondaryAnimation, child);
}

Widget velvetPageTransition(BuildContext context, Animation<double> animation, Animation<double> secondary, Widget child) {
  if (VelvetMotion.reduce(context)) {
    return FadeTransition(
      opacity: CurvedAnimation(parent: animation, curve: const Interval(0, 0.33)),
      child: child,
    );
  }
  final enter = CurvedAnimation(parent: animation, curve: VelvetMotion.enter, reverseCurve: VelvetMotion.exit);
  final out = CurvedAnimation(parent: secondary, curve: VelvetMotion.enter);
  return AnimatedBuilder(
    animation: Listenable.merge([enter, out]),
    child: child,
    builder: (context, c) => Opacity(
      opacity: enter.value.clamp(0.0, 1.0),
      child: Transform.translate(
        offset: Offset(VelvetMotion.pageSlide * (1 - enter.value) - VelvetMotion.pageSlide * 0.5 * out.value, 0),
        child: c,
      ),
    ),
  );
}

class CountUpText extends StatelessWidget {
  final String text;
  final TextStyle? style;
  final int? maxLines;
  final TextAlign? textAlign;
  final Duration duration;

  const CountUpText(this.text, {super.key, this.style, this.maxLines, this.textAlign, this.duration = VelvetMotion.countUp});

  static final _re = RegExp(r'^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$', dotAll: true);

  static String _group(int v, bool indian) {
    final s = v.toString();
    if (s.length <= 3) return s;
    final last = s.substring(s.length - 3);
    var head = s.substring(0, s.length - 3);
    final step = indian ? 2 : 3;
    final parts = <String>[];
    while (head.length > step) {
      parts.insert(0, head.substring(head.length - step));
      head = head.substring(0, head.length - step);
    }
    if (head.isNotEmpty) parts.insert(0, head);
    return '${parts.join(',')},$last';
  }

  static String render(String template, double t) {
    final m = _re.firstMatch(template);
    if (m == null) return template;
    final raw = m.group(2)!;
    final commas = raw.contains(',');
    final indian = commas && RegExp(r'\d,\d\d,\d\d\d').hasMatch(raw);
    final clean = raw.replaceAll(',', '');
    final dot = clean.indexOf('.');
    final decimals = dot < 0 ? 0 : clean.length - dot - 1;
    final target = double.tryParse(clean) ?? 0;
    final v = target * t;
    String num;
    if (decimals > 0) {
      final fixed = v.toStringAsFixed(decimals);
      final i = fixed.indexOf('.');
      final whole = int.parse(fixed.substring(0, i));
      num = '${commas ? _group(whole, indian) : whole}${fixed.substring(i)}';
    } else {
      final whole = v.round();
      num = commas ? _group(whole, indian) : '$whole';
    }
    return '${m.group(1)}$num${m.group(3)}';
  }

  @override
  Widget build(BuildContext context) {
    final s = (style ?? DefaultTextStyle.of(context).style).copyWith(fontFeatures: const [FontFeature.tabularFigures()]);
    if (VelvetMotion.reduce(context) || !_re.hasMatch(text)) {
      return Text(text, style: s, maxLines: maxLines, textAlign: textAlign);
    }
    return TweenAnimationBuilder<double>(
      key: ValueKey(text),
      tween: Tween(begin: 0, end: 1),
      duration: duration,
      curve: VelvetMotion.enter,
      builder: (context, t, _) => Text(render(text, t), style: s, maxLines: maxLines, textAlign: textAlign),
    );
  }
}

class AutoStagger extends StatefulWidget {
  final Widget child;
  final double rowHeight;
  const AutoStagger({super.key, required this.child, this.rowHeight = 96});

  @override
  State<AutoStagger> createState() => _AutoStaggerState();
}

class _StaggerMarker extends InheritedWidget {
  const _StaggerMarker({required super.child});

  @override
  bool updateShouldNotify(_StaggerMarker oldWidget) => false;
}

class _AutoStaggerState extends State<AutoStagger> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: VelvetMotion.enterSmall);
  Animation<double> _fade = const AlwaysStoppedAnimation(0);
  bool _nested = false;
  bool _scheduled = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_scheduled) return;
    _scheduled = true;
    _nested = context.getInheritedWidgetOfExactType<_StaggerMarker>() != null;
    if (_nested) {
      _c.value = 1;
      return;
    }
    final reduce = VelvetMotion.reduce(context);
    if (reduce) {
      _c.duration = VelvetMotion.reduced;
      _fade = _c;
      _c.forward();
      return;
    }
    _fade = CurvedAnimation(parent: _c, curve: VelvetMotion.enter);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final box = context.findRenderObject() as RenderBox?;
      final y = box != null && box.hasSize && box.attached ? box.localToGlobal(Offset.zero).dy : 0.0;
      final screen = MediaQuery.sizeOf(context).height;
      final idx = y > screen ? 0 : (y.clamp(0, double.infinity) / widget.rowHeight).floor();
      setState(() => _fade = delayedEnter(_c, VelvetMotion.staggerDelay(idx), VelvetMotion.enterSmall));
      _c.forward();
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_nested) return widget.child;
    final reduce = VelvetMotion.reduce(context);
    Widget child = _StaggerMarker(child: widget.child);
    if (!reduce) {
      child = AnimatedBuilder(
        animation: _fade,
        child: child,
        builder: (context, c) =>
            Transform.translate(offset: Offset(0, VelvetMotion.riseDistance * (1 - _fade.value.clamp(0.0, 1.0))), child: c),
      );
    }
    return FadeTransition(opacity: _fade, child: child);
  }
}

class AnimatedProgress extends StatelessWidget {
  final double value;
  final double minHeight;
  final Color? color;
  const AnimatedProgress({super.key, required this.value, this.minHeight = 8, this.color});

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final c = color ?? (dark ? VelvetGlass.roseDark : VelvetGlass.rose);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: value.clamp(0.0, 1.0)),
      duration: VelvetMotion.reduce(context) ? Duration.zero : VelvetMotion.countUp,
      curve: VelvetMotion.enter,
      builder: (context, v, _) => Semantics(
        value: '${(value * 100).round()}%',
        child: Container(
          height: minHeight,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(minHeight),
            color: (dark ? Colors.white : const Color(0xFF2B0F20)).withValues(alpha: 0.08),
          ),
          alignment: Alignment.centerLeft,
          child: FractionallySizedBox(
            widthFactor: v,
            child: Container(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(minHeight),
                gradient: LinearGradient(colors: [c.withValues(alpha: 0.75), c]),
                boxShadow: [BoxShadow(color: c.withValues(alpha: 0.35), blurRadius: 6, offset: const Offset(0, 2))],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

void showSuccess(BuildContext context, String message) {
  final overlay = Overlay.maybeOf(context, rootOverlay: true);
  if (overlay == null) return;
  late OverlayEntry entry;
  entry = OverlayEntry(
    builder: (_) => _SuccessOverlay(message: message, onDone: () => entry.remove()),
  );
  overlay.insert(entry);
  SemanticsService.sendAnnouncement(View.of(context), message, Directionality.of(context));
}

class _SuccessOverlay extends StatefulWidget {
  final String message;
  final VoidCallback onDone;
  const _SuccessOverlay({required this.message, required this.onDone});

  @override
  State<_SuccessOverlay> createState() => _SuccessOverlayState();
}

class _SuccessOverlayState extends State<_SuccessOverlay> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500));

  @override
  void initState() {
    super.initState();
    _c.forward().whenComplete(() {
      if (mounted) widget.onDone();
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return IgnorePointer(
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, child) {
          final v = _c.value;
          final o = v < 0.15 ? v / 0.15 : (v > 0.82 ? (1 - v) / 0.18 : 1.0);
          return Opacity(
            opacity: o.clamp(0.0, 1.0),
            child: Transform.scale(scale: 0.96 + 0.04 * o, child: child),
          );
        },
        child: Center(
          child: Material(
            type: MaterialType.transparency,
            child: Container(
              constraints: const BoxConstraints(maxWidth: 280),
              padding: const EdgeInsets.fromLTRB(28, 28, 28, 22),
              decoration: BoxDecoration(
                color: dark ? const Color(0xF22E1830) : const Color(0xF7FFFFFF),
                borderRadius: BorderRadius.circular(32),
                border: Border.all(color: Colors.white.withValues(alpha: dark ? 0.14 : 0.9)),
                boxShadow: dark ? VelvetGlass.dark.shadow : VelvetGlass.light.roseShadow,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const DrawCheck(size: 68),
                  const SizedBox(height: 14),
                  Text(
                    widget.message,
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(color: dark ? VelvetGlass.inkDark : VelvetGlass.inkLight),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class PopIn extends StatelessWidget {
  final Widget child;
  final double from;
  const PopIn({super.key, required this.child, this.from = 0.82});

  @override
  Widget build(BuildContext context) {
    if (VelvetMotion.reduce(context)) return child;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: from, end: 1),
      duration: const Duration(milliseconds: 620),
      curve: VelvetCurves.springBouncy,
      builder: (context, v, c) => Transform.scale(scale: v, child: c),
      child: child,
    );
  }
}

class LoadingDots extends StatefulWidget {
  final Color? color;
  final double size;
  const LoadingDots({super.key, this.color, this.size = 7});

  @override
  State<LoadingDots> createState() => _LoadingDotsState();
}

class _LoadingDotsState extends State<LoadingDots> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (VelvetMotion.reduce(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? Theme.of(context).colorScheme.primary;
    return Semantics(
      label: 'Loading',
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) => FittedBox(
            fit: BoxFit.scaleDown,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (var i = 0; i < 3; i++)
                  Padding(
                    padding: EdgeInsets.symmetric(horizontal: widget.size * 0.3),
                    child: Transform.scale(
                      scale: _c.isAnimating ? 0.6 + 0.4 * math.sin(((_c.value - i * 0.18) % 1) * math.pi).abs() : 1,
                      child: Container(
                        width: widget.size,
                        height: widget.size,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: color.withValues(
                            alpha: _c.isAnimating ? 0.55 + 0.45 * math.sin(((_c.value - i * 0.18) % 1) * math.pi).abs() : 0.8,
                          ),
                        ),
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
