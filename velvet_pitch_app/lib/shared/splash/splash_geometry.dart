import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/animation.dart';
import 'package:flutter/rendering.dart';

import '../theme/velvet_tokens.dart';
import '../widgets/velvet/ornaments.dart';
import 'splash_paths.dart';

const double kSplashTotalSeconds = 4.0;

double splashSeg(double s, double a, double b, [Curve curve = Curves.linear]) {
  final x = ((s - a) / (b - a)).clamp(0.0, 1.0);
  return curve.transform(x);
}

Path splashPathFromOps(List<double> ops) {
  final p = Path();
  var i = 0;
  while (i < ops.length) {
    final op = ops[i].toInt();
    switch (op) {
      case 0:
        p.moveTo(ops[i + 1], ops[i + 2]);
        i += 3;
      case 1:
        p.lineTo(ops[i + 1], ops[i + 2]);
        i += 3;
      case 2:
        p.quadraticBezierTo(ops[i + 1], ops[i + 2], ops[i + 3], ops[i + 4]);
        i += 5;
      case 3:
        p.cubicTo(ops[i + 1], ops[i + 2], ops[i + 3], ops[i + 4], ops[i + 5], ops[i + 6]);
        i += 7;
      default:
        p.close();
        i += 1;
    }
  }
  return p;
}

class StrokeSource {
  final List<PathMetric> metrics;
  final double length;

  StrokeSource._(this.metrics, this.length);

  factory StrokeSource.of(Path path) {
    final m = path.computeMetrics().toList(growable: false);
    var total = 0.0;
    for (final c in m) {
      total += c.length;
    }
    return StrokeSource._(m, total);
  }

  Path extract(double fraction) {
    final out = Path();
    var left = fraction.clamp(0.0, 1.0) * length;
    for (final c in metrics) {
      if (left <= 0) break;
      final take = math.min(left, c.length);
      out.addPath(c.extractPath(0, take), Offset.zero);
      left -= take;
    }
    return out;
  }

  Offset? tip(double fraction) {
    var left = fraction.clamp(0.0, 1.0) * length;
    for (final c in metrics) {
      if (left <= c.length) return c.getTangentForOffset(left)?.position;
      left -= c.length;
    }
    return null;
  }
}

class SplashLogoAssets {
  SplashLogoAssets._();

  static final Path v = splashPathFromOps(kSplashLogoV);
  static final Path star = splashPathFromOps(kSplashLogoStar);
  static final StrokeSource vStroke = StrokeSource.of(v);
  static final Offset starCenter = star.getBounds().center;
  static const double contentScale = 0.8;
  static const double center = kSplashLogoBox / 2;
}

class SplashOrnament {
  final OrnamentKind kind;
  final double fx;
  final double fy;
  final double size;
  final int color;
  final double phase;
  final double spin;
  const SplashOrnament(this.kind, this.fx, this.fy, this.size, this.color, this.phase, this.spin);
}

const List<SplashOrnament> kSplashOrnaments = [
  SplashOrnament(OrnamentKind.heart, 0.14, 0.17, 26, 1, 0.3, 1),
  SplashOrnament(OrnamentKind.sparkle, 0.84, 0.12, 28, 2, 1.1, -1),
  SplashOrnament(OrnamentKind.bow, 0.87, 0.30, 36, 1, 2.0, 1),
  SplashOrnament(OrnamentKind.pearl, 0.10, 0.34, 17, 3, 0.7, 1),
  SplashOrnament(OrnamentKind.heart, 0.89, 0.43, 20, 0, 3.1, -1),
  SplashOrnament(OrnamentKind.sparkle, 0.13, 0.44, 20, 0, 4.2, 1),
  SplashOrnament(OrnamentKind.ribbon, 0.18, 0.76, 34, 1, 5.0, -1),
  SplashOrnament(OrnamentKind.heart, 0.82, 0.77, 28, 1, 0.9, 1),
  SplashOrnament(OrnamentKind.sparkle, 0.52, 0.89, 22, 2, 2.6, -1),
  SplashOrnament(OrnamentKind.pearl, 0.34, 0.87, 15, 3, 1.7, 1),
  SplashOrnament(OrnamentKind.bow, 0.70, 0.89, 34, 0, 3.6, -1),
  SplashOrnament(OrnamentKind.glitter, 0.31, 0.10, 7, 3, 0.2, 1),
  SplashOrnament(OrnamentKind.glitter, 0.68, 0.20, 6, 2, 1.4, 1),
  SplashOrnament(OrnamentKind.sparkle, 0.40, 0.05, 18, 0, 2.2, 1),
];

class SplashGeometry {
  final Size size;
  final bool dark;
  final double discDiameter;
  final Offset discStart;
  final Offset discEnd;
  final double endScale;
  final double unitScale;
  final Rect titleRect;
  final List<Path> glyphPaths;
  final List<StrokeSource> glyphStrokes;
  final Path underline;
  final StrokeSource underlineStroke;
  final Shader titleShader;
  final Offset taglineTop;
  final Offset sparklePoint;

  SplashGeometry._({
    required this.size,
    required this.dark,
    required this.discDiameter,
    required this.discStart,
    required this.discEnd,
    required this.endScale,
    required this.unitScale,
    required this.titleRect,
    required this.glyphPaths,
    required this.glyphStrokes,
    required this.underline,
    required this.underlineStroke,
    required this.titleShader,
    required this.taglineTop,
    required this.sparklePoint,
  });

  factory SplashGeometry.build(Size size, {required bool dark}) {
    final w = size.width;
    final h = size.height;
    final d0 = math.min(w * 0.52, h * 0.3);
    final discStart = Offset(w / 2, h * 0.44);
    const endScale = 0.62;
    final discEnd = Offset(w / 2, h * 0.3);

    var inkL = double.infinity;
    var inkR = -double.infinity;
    for (final g in kSplashGlyphs) {
      inkL = math.min(inkL, g.bounds[0]);
      inkR = math.max(inkR, g.bounds[2]);
    }
    final inkW = inkR - inkL;
    const inkH = kSplashWordmarkYMax - kSplashWordmarkYMin;
    final s = (w * 0.8) / inkW;
    final cy = h * 0.58;
    final top = cy - inkH * s / 2;
    final baseline = top + (-kSplashWordmarkYMin) * s;
    final ox = (w - inkW * s) / 2 - inkL * s;
    final titleRect = Rect.fromLTWH((w - inkW * s) / 2, top, inkW * s, inkH * s);

    final m = Matrix4.identity()
      ..translateByDouble(ox, baseline, 0, 1)
      ..scaleByDouble(s, s, 1, 1);
    final storage = m.storage;
    final glyphPaths = <Path>[];
    final glyphStrokes = <StrokeSource>[];
    for (final g in kSplashGlyphs) {
      final p = splashPathFromOps(g.ops).transform(storage);
      glyphPaths.add(p);
      glyphStrokes.add(StrokeSource.of(p));
    }

    final uy = baseline + 20;
    final uw = titleRect.width;
    final ul = titleRect.left + uw * 0.08;
    final underline = Path()
      ..moveTo(ul, uy + 4)
      ..cubicTo(ul + uw * 0.25, uy + 16, ul + uw * 0.55, uy - 8, ul + uw * 0.84, uy + 2)
      ..cubicTo(ul + uw * 0.88, uy + 3, ul + uw * 0.9, uy + 6, ul + uw * 0.86, uy + 9);

    final colors = dark ? VelvetBrand.wordmarkDark : VelvetBrand.wordmarkLight;
    final shader = LinearGradient(colors: colors).createShader(titleRect);

    return SplashGeometry._(
      size: size,
      dark: dark,
      discDiameter: d0,
      discStart: discStart,
      discEnd: discEnd,
      endScale: endScale,
      unitScale: w / 390,
      titleRect: titleRect,
      glyphPaths: glyphPaths,
      glyphStrokes: glyphStrokes,
      underline: underline,
      underlineStroke: StrokeSource.of(underline),
      titleShader: shader,
      taglineTop: Offset(w / 2, uy + 34),
      sparklePoint: Offset(titleRect.right - 4, titleRect.top + 2),
    );
  }

  double glyphStart(int i) => 1.7 + i * 0.085;
  static const double glyphDraw = 0.45;

  double discProgressGlide(double s) => splashSeg(s, 1.35, 1.9, Curves.easeInOutCubic);

  Offset discCenter(double s) => Offset.lerp(discStart, discEnd, discProgressGlide(s))!;

  double discScale(double s) {
    final pop = splashSeg(s, 0.0, 0.45, Curves.easeOutBack);
    final glide = discProgressGlide(s);
    return pop * (1 + (endScale - 1) * glide);
  }

  void applyDiscTransform(Canvas canvas, double s) {
    final c = discCenter(s);
    final k = discDiameter / kSplashLogoBox * discScale(s);
    canvas.translate(c.dx, c.dy);
    canvas.scale(k);
    canvas.translate(-SplashLogoAssets.center, -SplashLogoAssets.center);
  }

  void applyContentTransform(Canvas canvas) {
    const c = SplashLogoAssets.center;
    canvas.translate(c, c);
    canvas.scale(SplashLogoAssets.contentScale);
    canvas.translate(-c, -c);
  }
}
