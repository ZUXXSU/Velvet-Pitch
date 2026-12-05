import 'dart:math' as math;

import 'package:flutter/animation.dart';
import 'package:flutter/rendering.dart';

import '../theme/velvet_tokens.dart';
import '../widgets/velvet/ornaments.dart';
import 'splash_geometry.dart';
import 'splash_paths.dart';

class SplashColors {
  final Color glow;
  final Color ornament0;
  final Color ornament1;
  final Color ornament2;
  final Color ornament3;
  final Color pen;
  final bool dark;

  const SplashColors({
    required this.glow,
    required this.ornament0,
    required this.ornament1,
    required this.ornament2,
    required this.ornament3,
    required this.pen,
    required this.dark,
  });

  factory SplashColors.of(VelvetPalette b, bool dark) => SplashColors(
    glow: VelvetBrand.logo,
    ornament0: VelvetBrand.logo,
    ornament1: b.accent,
    ornament2: b.gold,
    ornament3: const Color(0xFFFFFFFF),
    pen: VelvetBrand.logo,
    dark: dark,
  );

  Color ornament(int i) => switch (i) {
    0 => ornament0,
    1 => ornament1,
    2 => ornament2,
    _ => ornament3,
  };

  @override
  bool operator ==(Object other) =>
      other is SplashColors && other.glow == glow && other.ornament1 == ornament1 && other.ornament2 == ornament2 && other.dark == dark;

  @override
  int get hashCode => Object.hash(glow, ornament1, ornament2, dark);
}

abstract class SplashPainterBase extends CustomPainter {
  final Animation<double> progress;
  final SplashGeometry geo;
  final SplashColors colors;

  const SplashPainterBase({required this.progress, required this.geo, required this.colors}) : super(repaint: progress);

  double get seconds => progress.value * kSplashTotalSeconds;

  @override
  bool shouldRepaint(covariant SplashPainterBase old) => old.progress != progress || old.geo != geo || old.colors != colors;
}

class DiscPainter extends SplashPainterBase {
  DiscPainter({required super.progress, required super.geo, required super.colors});

  static const MaskFilter _halo = MaskFilter.blur(BlurStyle.normal, 26);
  static const MaskFilter _sweep = MaskFilter.blur(BlurStyle.normal, 14);
  final Paint _p = Paint();

  @override
  void paint(Canvas canvas, Size size) {
    final s = seconds;
    final pop = splashSeg(s, 0.0, 0.45, Curves.easeOutBack);
    if (pop <= 0) return;
    final c = geo.discCenter(s);
    final r = geo.discDiameter / 2 * geo.discScale(s);

    final haloAlpha = (colors.dark ? 0.55 : 0.4) * splashSeg(s, 0.0, 0.3);
    _p
      ..style = PaintingStyle.fill
      ..maskFilter = _halo
      ..color = colors.glow.withValues(alpha: haloAlpha);
    canvas.drawCircle(c, r * 1.12, _p);

    final ring = splashSeg(s, 0.1, 0.75, Curves.easeOut);
    if (ring > 0 && ring < 1) {
      _p
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3 * geo.unitScale
        ..maskFilter = null
        ..color = const Color(0xFFFF8DC2).withValues(alpha: (1 - ring) * 0.7);
      canvas.drawCircle(c, geo.discDiameter / 2 * (1.0 + 0.75 * ring), _p);
    }

    _p
      ..style = PaintingStyle.fill
      ..maskFilter = null
      ..color = VelvetBrand.logo;
    canvas.drawCircle(c, r, _p);

    final sweep = splashSeg(s, 1.4, 1.95, Curves.easeInOut);
    if (sweep > 0 && sweep < 1) {
      canvas.save();
      canvas.clipPath(Path()..addOval(Rect.fromCircle(center: c, radius: r)));
      canvas.translate(c.dx + (sweep - 0.5) * r * 3.2, c.dy);
      canvas.rotate(math.pi / 6);
      _p
        ..maskFilter = _sweep
        ..color = const Color(0xFFFFFFFF).withValues(alpha: 0.55 * math.sin(sweep * math.pi));
      canvas.drawRect(Rect.fromCenter(center: Offset.zero, width: r * 0.35, height: r * 3), _p);
      canvas.restore();
      _p.maskFilter = null;
    }
  }
}

class LogoStrokePainter extends SplashPainterBase {
  LogoStrokePainter({required super.progress, required super.geo, required super.colors});

  static const MaskFilter _tipGlow = MaskFilter.blur(BlurStyle.normal, 5);
  final Paint _p = Paint();

  @override
  void paint(Canvas canvas, Size size) {
    final s = seconds;
    if (s < 0.35 || geo.discScale(s) <= 0) return;
    final draw = splashSeg(s, 0.35, 1.0, Curves.easeInOutCubic);
    final fill = splashSeg(s, 0.95, 1.35, Curves.easeOut);
    canvas.save();
    geo.applyDiscTransform(canvas, s);
    geo.applyContentTransform(canvas);
    final k = geo.discDiameter / kSplashLogoBox * geo.discScale(s) * SplashLogoAssets.contentScale;
    final inv = k <= 0 ? 1.0 : 1 / k;
    if (fill > 0) {
      _p
        ..style = PaintingStyle.fill
        ..maskFilter = null
        ..color = VelvetBrand.logoOn.withValues(alpha: fill);
      canvas.drawPath(SplashLogoAssets.v, _p);
    }
    if (draw > 0) {
      _p
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..strokeWidth = 6 * geo.unitScale * inv
        ..maskFilter = null
        ..color = VelvetBrand.logoOn.withValues(alpha: 1 - fill * 0.4);
      canvas.drawPath(SplashLogoAssets.vStroke.extract(draw), _p);
      final tip = SplashLogoAssets.vStroke.tip(draw);
      if (tip != null && draw < 1) {
        _p
          ..style = PaintingStyle.fill
          ..maskFilter = _tipGlow
          ..color = const Color(0xFFFF8DC2);
        canvas.drawCircle(tip, 11 * geo.unitScale * inv, _p);
        _p
          ..maskFilter = null
          ..color = VelvetBrand.logoOn;
        canvas.drawCircle(tip, 4.5 * geo.unitScale * inv, _p);
      }
    }
    canvas.restore();
  }
}

class StarPopPainter extends SplashPainterBase {
  StarPopPainter({required super.progress, required super.geo, required super.colors});

  final Paint _p = Paint();

  @override
  void paint(Canvas canvas, Size size) {
    final s = seconds;
    final p = splashSeg(s, 0.95, 1.35);
    if (p <= 0 || geo.discScale(s) <= 0) return;
    final scale = p < 0.6 ? Curves.easeOut.transform(p / 0.6) * 1.3 : 1.3 - 0.3 * Curves.easeInOut.transform((p - 0.6) / 0.4);
    final rot = (1 - Curves.easeOutCubic.transform(p)) * -math.pi / 2;
    canvas.save();
    geo.applyDiscTransform(canvas, s);
    geo.applyContentTransform(canvas);
    final c = SplashLogoAssets.starCenter;
    canvas.translate(c.dx, c.dy);
    canvas.rotate(rot);
    canvas.scale(scale);
    canvas.translate(-c.dx, -c.dy);
    _p
      ..style = PaintingStyle.fill
      ..color = VelvetBrand.star;
    canvas.drawPath(SplashLogoAssets.star, _p);
    canvas.restore();

    final flash = splashSeg(s, 1.1, 1.5);
    if (flash > 0 && flash < 1) {
      final k = geo.discDiameter / kSplashLogoBox * geo.discScale(s) * SplashLogoAssets.contentScale;
      final pos = _toScreen(c, s);
      final f = math.sin(flash * math.pi);
      _p.color = const Color(0xFFFFFDB8).withValues(alpha: f);
      OrnamentShapes.paint(canvas, OrnamentKind.sparkle, pos, 520 * k * f, flash * math.pi / 2, _p);
    }
  }

  Offset _toScreen(Offset local, double s) {
    final d = geo.discCenter(s);
    final k = geo.discDiameter / kSplashLogoBox * geo.discScale(s);
    const mid = SplashLogoAssets.center;
    final scaled = Offset(mid + (local.dx - mid) * SplashLogoAssets.contentScale, mid + (local.dy - mid) * SplashLogoAssets.contentScale);
    return d + (scaled - const Offset(mid, mid)) * k;
  }
}

class BurstPainter extends SplashPainterBase {
  final bool front;

  BurstPainter({required super.progress, required super.geo, required super.colors, required this.front});

  final Paint _p = Paint();

  @override
  bool shouldRepaint(covariant BurstPainter old) => super.shouldRepaint(old) || old.front != front;

  @override
  void paint(Canvas canvas, Size size) {
    final s = seconds;
    for (var i = 0; i < kSplashOrnaments.length; i++) {
      final isFront = i % 3 != 0;
      if (isFront != front) continue;
      final o = kSplashOrnaments[i];
      final t0 = 1.0 + i * 0.05;
      final p = splashSeg(s, t0, t0 + 0.6);
      if (p <= 0) continue;
      final move = Curves.easeOutBack.transform(p);
      final grow = Curves.easeOutBack.transform(splashSeg(s, t0, t0 + 0.5));
      final target = Offset(o.fx * size.width, o.fy * size.height);
      final settle = Curves.easeOut.transform(splashSeg(s, t0 + 0.4, t0 + 1.0));
      final float = Offset(math.cos(s * 1.6 + o.phase) * 2.5, math.sin(s * 1.9 + o.phase) * 3.5) * settle * geo.unitScale;
      final pos = Offset.lerp(geo.discStart, target, move)! + float;
      final twinkle = 0.82 + 0.18 * math.sin(s * 4.2 + o.phase);
      final scale = o.kind == OrnamentKind.sparkle ? (1 + 0.16 * math.sin(s * 4.2 + o.phase) * settle) : 1.0;
      final rot = (1 - Curves.easeOut.transform(p)) * o.spin * 1.6 + math.sin(s * 1.3 + o.phase) * 0.12 * settle;
      final alpha = (math.min(1.0, p * 4) * twinkle).clamp(0.0, 1.0);
      final base = colors.ornament(o.color);
      _p
        ..style = PaintingStyle.fill
        ..color = base.withValues(alpha: alpha);
      final highlight = o.kind == OrnamentKind.pearl ? const Color(0xFFFFFFFF).withValues(alpha: alpha) : null;
      OrnamentShapes.paint(canvas, o.kind, pos, o.size * geo.unitScale * grow * scale, rot, _p, highlight: highlight);
    }
  }
}

class WritingPainter extends SplashPainterBase {
  WritingPainter({required super.progress, required super.geo, required super.colors});

  static const MaskFilter _tipGlow = MaskFilter.blur(BlurStyle.normal, 3);
  final Paint _stroke = Paint()
    ..style = PaintingStyle.stroke
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round;
  final Paint _fill = Paint()..style = PaintingStyle.fill;
  final Paint _tip = Paint();

  @override
  void paint(Canvas canvas, Size size) {
    final s = seconds;
    if (s < 1.7) return;
    final sw = 2.2 * geo.unitScale;
    _stroke
      ..strokeWidth = sw
      ..color = colors.pen;
    _fill.shader = geo.titleShader;
    for (var i = 0; i < geo.glyphPaths.length; i++) {
      final a = geo.glyphStart(i);
      final draw = splashSeg(s, a, a + SplashGeometry.glyphDraw, Curves.easeInOut);
      if (draw <= 0) break;
      final fill = splashSeg(s, a + SplashGeometry.glyphDraw - 0.12, a + SplashGeometry.glyphDraw + 0.18, Curves.easeOut);
      if (fill > 0) {
        _fill.color = Color.fromRGBO(255, 255, 255, fill);
        canvas.drawPath(geo.glyphPaths[i], _fill);
      }
      _stroke.color = colors.pen.withValues(alpha: 1 - fill * 0.85);
      canvas.drawPath(geo.glyphStrokes[i].extract(draw), _stroke);
      if (draw < 1) {
        final tip = geo.glyphStrokes[i].tip(draw);
        if (tip != null) {
          _tip
            ..maskFilter = _tipGlow
            ..color = colors.pen.withValues(alpha: 0.9);
          canvas.drawCircle(tip, 5 * geo.unitScale, _tip);
          _tip
            ..maskFilter = null
            ..color = const Color(0xFFFFFFFF);
          canvas.drawCircle(tip, 2 * geo.unitScale, _tip);
        }
      }
    }

    final u = splashSeg(s, 2.95, 3.35, Curves.easeInOut);
    if (u > 0) {
      _stroke
        ..strokeWidth = 2.4 * geo.unitScale
        ..color = colors.dark ? const Color(0xFFFFC2DD) : const Color(0xFF8E1559);
      canvas.drawPath(geo.underlineStroke.extract(u), _stroke);
      final tip = geo.underlineStroke.tip(u);
      if (tip != null && u < 1) {
        _tip
          ..maskFilter = _tipGlow
          ..color = colors.pen.withValues(alpha: 0.9);
        canvas.drawCircle(tip, 5 * geo.unitScale, _tip);
      }
    }

    final tw = splashSeg(s, 3.3, 3.75);
    if (tw > 0 && tw < 1) {
      final f = math.sin(tw * math.pi);
      _tip
        ..maskFilter = null
        ..color = const Color(0xFFFFFFFF).withValues(alpha: f);
      OrnamentShapes.paint(canvas, OrnamentKind.sparkle, geo.sparklePoint, 34 * geo.unitScale * f, tw * math.pi / 2, _tip);
    }
  }
}
