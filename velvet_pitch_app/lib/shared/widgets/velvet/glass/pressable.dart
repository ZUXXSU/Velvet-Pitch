import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/services.dart';

import '../../../theme/velvet_glass.dart';

class Pressable extends StatefulWidget {
  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final String? semanticLabel;
  final bool selected;
  final bool circle;
  final BorderRadius borderRadius;
  final bool glint;
  final bool haptic;
  final bool tilt;
  final double pressScale;
  final bool excludeSemantics;
  final FocusNode? focusNode;

  const Pressable({
    super.key,
    required this.child,
    this.onTap,
    this.onLongPress,
    this.semanticLabel,
    this.selected = false,
    this.circle = false,
    this.borderRadius = const BorderRadius.all(Radius.circular(999)),
    this.glint = true,
    this.haptic = true,
    this.tilt = true,
    this.pressScale = VelvetMotion.pressScale,
    this.excludeSemantics = false,
    this.focusNode,
  });

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> with TickerProviderStateMixin {
  late final AnimationController _press = AnimationController.unbounded(vsync: this);
  late final AnimationController _glint = AnimationController(vsync: this, duration: const Duration(milliseconds: 520));
  late final AnimationController _hover = AnimationController(vsync: this, duration: VelvetMotion.hover);
  Offset? _tapPoint;
  Offset _tiltVec = Offset.zero;
  bool _focused = false;
  bool _down = false;

  bool get _enabled => widget.onTap != null || widget.onLongPress != null;

  @override
  void dispose() {
    _press.dispose();
    _glint.dispose();
    _hover.dispose();
    super.dispose();
  }

  void _springTo(double target, SpringDescription spring) {
    final sim = SpringSimulation(spring, _press.value, target, _press.velocity);
    _press.animateWith(sim);
  }

  void _down0(Offset local) {
    if (!_enabled) return;
    _down = true;
    _tapPoint = local;
    if (VelvetMotion.reduce(context)) {
      _press.animateTo(1, duration: VelvetMotion.reduced, curve: Curves.linear);
      return;
    }
    _springTo(1, VelvetMotion.press);
    if (widget.glint) _glint.forward(from: 0);
  }

  void _up0() {
    if (!_down) return;
    _down = false;
    if (VelvetMotion.reduce(context)) {
      _press.animateTo(0, duration: VelvetMotion.reduced, curve: Curves.linear);
      return;
    }
    _springTo(0, VelvetMotion.bouncy);
  }

  void _activate() {
    if (!_enabled) return;
    if (widget.haptic) HapticFeedback.selectionClick();
    widget.onTap?.call();
  }

  void _keyActivate() {
    if (!_enabled) return;
    _tapPoint = null;
    _down0(Offset.zero);
    Future<void>.delayed(VelvetMotion.tap, () {
      if (mounted) _up0();
    });
    _activate();
  }

  @override
  Widget build(BuildContext context) {
    final reduce = VelvetMotion.reduce(context);
    final accent = Theme.of(context).colorScheme.primary;
    final canTilt =
        widget.tilt &&
        !reduce &&
        (kIsWeb || defaultTargetPlatform == TargetPlatform.macOS || defaultTargetPlatform == TargetPlatform.windows);
    final visual = AnimatedBuilder(
      animation: Listenable.merge([_press, _hover]),
      child: widget.child,
      builder: (context, child) {
        final p = _press.value;
        final h = _hover.value;
        if (reduce) {
          return Opacity(opacity: (1 - 0.25 * p.clamp(0.0, 1.0)), child: child);
        }
        final scale = 1 - (1 - widget.pressScale) * p;
        final dy = VelvetMotion.pressSink * p - 2 * h * (1 - p.clamp(0.0, 1.0));
        final m = Matrix4.identity()..setEntry(3, 2, 1 / 600);
        m.translateByDouble(0, dy, 0, 1);
        if (canTilt && h > 0) {
          final a = 3 * math.pi / 180 * h;
          m.rotateX(-_tiltVec.dy * a);
          m.rotateY(_tiltVec.dx * a);
        }
        m.scaleByDouble(scale, scale, 1, 1);
        return Transform(transform: m, alignment: Alignment.center, child: child);
      },
    );
    final overlay = widget.glint && !reduce
        ? Positioned.fill(
            child: IgnorePointer(
              child: RepaintBoundary(
                child: CustomPaint(
                  painter: _GlintPainter(
                    press: _press,
                    glint: _glint,
                    tap: () => _tapPoint,
                    circle: widget.circle,
                    radius: widget.borderRadius,
                  ),
                ),
              ),
            ),
          )
        : null;
    final focusRing = _focused
        ? Positioned.fill(
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: ShapeDecoration(
                  shape: widget.circle
                      ? CircleBorder(
                          side: BorderSide(color: accent, width: 2.5, strokeAlign: BorderSide.strokeAlignOutside),
                        )
                      : RoundedRectangleBorder(
                          borderRadius: widget.borderRadius,
                          side: BorderSide(color: accent, width: 2.5, strokeAlign: BorderSide.strokeAlignOutside),
                        ),
                ),
              ),
            ),
          )
        : null;
    Widget body = Stack(clipBehavior: Clip.none, children: [visual, ?overlay, ?focusRing]);
    body = MouseRegion(
      cursor: _enabled ? SystemMouseCursors.click : MouseCursor.defer,
      onEnter: (_) {
        if (_enabled && !reduce) _hover.forward();
      },
      onExit: (_) {
        _hover.reverse();
        _tiltVec = Offset.zero;
      },
      onHover: canTilt
          ? (e) {
              final box = context.findRenderObject() as RenderBox?;
              if (box == null || !box.hasSize) return;
              final s = box.size;
              _tiltVec = Offset((e.localPosition.dx / s.width - 0.5) * 2, (e.localPosition.dy / s.height - 0.5) * 2);
            }
          : null,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: _enabled ? (d) => _down0(d.localPosition) : null,
        onTapUp: _enabled ? (_) => _up0() : null,
        onTapCancel: _enabled ? _up0 : null,
        onTap: _enabled ? _activate : null,
        onLongPress: widget.onLongPress == null
            ? null
            : () {
                _up0();
                HapticFeedback.mediumImpact();
                widget.onLongPress!();
              },
        excludeFromSemantics: true,
        dragStartBehavior: DragStartBehavior.down,
        child: body,
      ),
    );
    body = FocusableActionDetector(
      enabled: _enabled,
      focusNode: widget.focusNode,
      onShowFocusHighlight: (v) => setState(() => _focused = v),
      actions: {ActivateIntent: CallbackAction<ActivateIntent>(onInvoke: (_) => _keyActivate())},
      child: body,
    );
    return Semantics(
      button: true,
      enabled: _enabled,
      selected: widget.selected,
      label: widget.semanticLabel,
      excludeSemantics: widget.excludeSemantics,
      onTap: _enabled ? _activate : null,
      child: body,
    );
  }
}

class _GlintPainter extends CustomPainter {
  final Animation<double> press;
  final Animation<double> glint;
  final Offset? Function() tap;
  final bool circle;
  final BorderRadius radius;

  _GlintPainter({required this.press, required this.glint, required this.tap, required this.circle, required this.radius})
    : super(repaint: Listenable.merge([press, glint]));

  @override
  void paint(Canvas canvas, Size size) {
    final p = press.value.clamp(0.0, 1.0);
    final g = glint.value;
    if (p <= 0.001 && (g <= 0 || g >= 1)) return;
    final rect = Offset.zero & size;
    final rr = circle ? RRect.fromRectXY(rect, size.shortestSide / 2, size.shortestSide / 2) : radius.toRRect(rect);
    canvas.save();
    canvas.clipRRect(rr);
    final at = tap() ?? rect.center;
    if (p > 0.001) {
      final r = size.longestSide * (0.4 + 0.5 * p);
      canvas.drawCircle(
        at,
        r,
        Paint()
          ..shader = RadialGradient(
            colors: [
              Colors.white.withValues(alpha: 0.38 * p),
              Colors.white.withValues(alpha: 0),
            ],
          ).createShader(Rect.fromCircle(center: at, radius: r)),
      );
    }
    if (g > 0 && g < 1) {
      final w = size.width;
      final x = -w * 0.6 + (w * 2.2) * Curves.easeOutCubic.transform(g);
      final band = Rect.fromLTWH(x - w * 0.25, 0, w * 0.5, size.height);
      final fade = g < 0.8 ? 1.0 : (1 - g) / 0.2;
      canvas.drawRect(
        rect,
        Paint()
          ..shader = LinearGradient(
            begin: const Alignment(-1, -0.6),
            end: const Alignment(1, 0.6),
            colors: [
              Colors.white.withValues(alpha: 0),
              Colors.white.withValues(alpha: 0.32 * fade),
              Colors.white.withValues(alpha: 0),
            ],
            stops: const [0, 0.5, 1],
          ).createShader(band),
      );
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_GlintPainter old) => old.circle != circle || old.radius != radius;
}
