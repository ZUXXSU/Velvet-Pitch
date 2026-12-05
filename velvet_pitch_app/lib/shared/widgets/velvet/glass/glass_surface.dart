import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

import '../../../theme/velvet_glass.dart';

enum GlassTint { clear, rose, frost }

class GlassScope extends InheritedWidget {
  final bool lowEndGlass;
  const GlassScope({super.key, required this.lowEndGlass, required super.child});

  static bool lowEndOf(BuildContext context) => context.dependOnInheritedWidgetOfExactType<GlassScope>()?.lowEndGlass ?? false;

  static bool solidOf(BuildContext context) => lowEndOf(context) || VelvetMotion.reduce(context);

  @override
  bool updateShouldNotify(GlassScope oldWidget) => oldWidget.lowEndGlass != lowEndGlass;
}

class GlassSurface extends StatelessWidget {
  final Widget child;
  final BorderRadius borderRadius;
  final bool circle;
  final GlassTint tint;
  final bool blur;
  final bool pressed;
  final bool shadow;
  final EdgeInsetsGeometry? padding;
  final Color? fill;
  final double sigma;

  const GlassSurface({
    super.key,
    required this.child,
    this.borderRadius = const BorderRadius.all(Radius.circular(999)),
    this.circle = false,
    this.tint = GlassTint.clear,
    this.blur = true,
    this.pressed = false,
    this.shadow = true,
    this.padding,
    this.fill,
    this.sigma = VelvetGlass.blur,
  });

  static bool usesBlur(BuildContext context, {required bool blur, GlassTint tint = GlassTint.clear}) =>
      blur && tint == GlassTint.clear && !GlassScope.solidOf(context);

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    final doBlur = usesBlur(context, blur: blur, tint: tint);
    final color =
        fill ??
        switch (tint) {
          GlassTint.rose => doBlur ? g.roseFill : g.roseFallbackFill,
          GlassTint.frost => g.fallbackFill,
          GlassTint.clear => doBlur ? g.fill : g.fallbackFill,
        };
    final rose = tint == GlassTint.rose;
    final shape = circle ? const CircleBorder() : RoundedRectangleBorder(borderRadius: borderRadius);
    Widget body = CustomPaint(
      foregroundPainter: _GlassEdgePainter(
        circle: circle,
        radius: borderRadius,
        edgeStart: g.edgeStart,
        edgeEnd: g.edgeEnd,
        hairline: g.hairline,
        sheen: rose ? g.sheen * 0.7 : g.sheen,
        inner: rose ? const Color(0x1F000000) : g.innerShadow,
      ),
      child: DecoratedBox(
        decoration: ShapeDecoration(color: color, shape: shape),
        child: padding == null ? child : Padding(padding: padding!, child: child),
      ),
    );
    if (doBlur) {
      body = BackdropFilter(
        filter: ImageFilter.blur(sigmaX: sigma / 2, sigmaY: sigma / 2),
        child: body,
      );
    }
    body = circle ? ClipOval(child: body) : ClipRRect(borderRadius: borderRadius, child: body);
    if (!shadow) return body;
    final shadows = pressed ? g.shadowPressed : (rose ? g.roseShadow : g.shadow);
    return DecoratedBox(
      decoration: ShapeDecoration(shape: shape, shadows: shadows),
      child: body,
    );
  }
}

class _GlassEdgePainter extends CustomPainter {
  final bool circle;
  final BorderRadius radius;
  final Color edgeStart;
  final Color edgeEnd;
  final Color hairline;
  final double sheen;
  final Color inner;

  _GlassEdgePainter({
    required this.circle,
    required this.radius,
    required this.edgeStart,
    required this.edgeEnd,
    required this.hairline,
    required this.sheen,
    required this.inner,
  });

  RRect _rrect(Rect r) => circle ? RRect.fromRectXY(r, r.shortestSide / 2, r.shortestSide / 2) : radius.toRRect(r);

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final outer = _rrect(rect);
    canvas.save();
    canvas.clipRRect(outer);
    final sheenRect = Rect.fromLTWH(0, 0, size.width, size.height * 0.45);
    canvas.drawRect(
      sheenRect,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            Colors.white.withValues(alpha: sheen),
            Colors.white.withValues(alpha: 0),
          ],
        ).createShader(sheenRect),
    );
    final innerRect = Rect.fromLTWH(0, size.height * 0.6, size.width, size.height * 0.4);
    canvas.drawRect(
      innerRect,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [inner.withValues(alpha: 0), inner],
        ).createShader(innerRect),
    );
    canvas.restore();
    canvas.drawRRect(
      outer.deflate(0.25),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 0.5
        ..color = hairline,
    );
    canvas.drawRRect(
      outer.deflate(1),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..shader = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [edgeStart, edgeEnd]).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_GlassEdgePainter old) =>
      old.circle != circle ||
      old.radius != radius ||
      old.edgeStart != edgeStart ||
      old.edgeEnd != edgeEnd ||
      old.hairline != hairline ||
      old.sheen != sheen ||
      old.inner != inner;
}

class EmbossedIcon extends StatelessWidget {
  final IconData icon;
  final double size;
  final Color color;
  const EmbossedIcon(this.icon, {super.key, this.size = 22, required this.color});

  @override
  Widget build(BuildContext context) {
    final dark = color.computeLuminance() < 0.5;
    return Icon(
      icon,
      size: size,
      color: color,
      shadows: [
        Shadow(color: dark ? Colors.white.withValues(alpha: 0.7) : Colors.black.withValues(alpha: 0.18), offset: const Offset(0, 1)),
        Shadow(
          color: Colors.black.withValues(alpha: dark ? 0.10 : 0.22),
          blurRadius: 3,
          offset: const Offset(0, 1.5),
        ),
      ],
    );
  }
}

class GlassIconWell extends StatelessWidget {
  final IconData icon;
  final Color color;
  final double size;
  final double iconSize;
  const GlassIconWell({super.key, required this.icon, required this.color, this.size = 36, this.iconSize = 18});

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return SizedBox(
      width: size,
      height: size,
      child: GlassSurface(
        circle: true,
        tint: GlassTint.frost,
        fill: dark ? const Color(0xFF4A2848) : const Color(0xFFFFEAF3),
        blur: false,
        shadow: false,
        child: Center(
          child: EmbossedIcon(icon, size: iconSize, color: color),
        ),
      ),
    );
  }
}
