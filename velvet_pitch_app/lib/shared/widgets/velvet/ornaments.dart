import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../assets/app_images.dart';
import '../../theme/brand_font.dart';
import '../../theme/velvet_tokens.dart';

const String kSparkle = '✦';
const String kHeart = '♡';

BoxDecoration pearlDecoration(VelvetPalette b, {bool circle = false, Color? base}) {
  final fill = base ?? b.chip;
  return BoxDecoration(
    shape: circle ? BoxShape.circle : BoxShape.rectangle,
    borderRadius: circle ? null : BorderRadius.circular(999),
    gradient: LinearGradient(
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
      colors: [
        Color.alphaBlend(Colors.white.withValues(alpha: 0.55), fill),
        fill,
        Color.alphaBlend(b.accent.withValues(alpha: 0.10), fill),
      ],
      stops: const [0.0, 0.55, 1.0],
    ),
    border: Border.all(color: Colors.white.withValues(alpha: 0.55), width: 0.8),
  );
}

BoxDecoration primaryGradientDecoration(VelvetPalette b, {bool circle = false}) => BoxDecoration(
  shape: circle ? BoxShape.circle : BoxShape.rectangle,
  borderRadius: circle ? null : BorderRadius.circular(999),
  gradient: LinearGradient(colors: b.primaryGradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
);

class SparkleGlyph extends StatelessWidget {
  final double size;
  final Color? color;
  final bool gold;
  const SparkleGlyph({super.key, this.size = 14, this.color, this.gold = false});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return ExcludeSemantics(
      child: Text(
        kSparkle,
        style: TextStyle(fontSize: size, height: 1, color: color ?? (gold ? b.gold : b.accent)),
      ),
    );
  }
}

class HeartGlyph extends StatelessWidget {
  final double size;
  final Color? color;
  const HeartGlyph({super.key, this.size = 14, this.color});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return ExcludeSemantics(
      child: Text(
        kHeart,
        style: TextStyle(fontSize: size, height: 1, color: color ?? b.accent),
      ),
    );
  }
}

class SparkleDivider extends StatelessWidget {
  final EdgeInsetsGeometry padding;
  const SparkleDivider({super.key, this.padding = const EdgeInsets.symmetric(vertical: 12, horizontal: 20)});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    Widget line(bool left) => Expanded(
      child: Container(
        height: 1,
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: left ? Alignment.centerLeft : Alignment.centerRight,
            end: left ? Alignment.centerRight : Alignment.centerLeft,
            colors: [b.outline.withValues(alpha: 0), b.accent.withValues(alpha: 0.55)],
          ),
        ),
      ),
    );
    return Padding(
      padding: padding,
      child: Row(
        children: [
          line(true),
          const SizedBox(width: 10),
          SparkleGlyph(color: b.accent),
          const SizedBox(width: 6),
          HeartGlyph(size: 12, color: b.gold),
          const SizedBox(width: 6),
          SparkleGlyph(color: b.accent),
          const SizedBox(width: 10),
          line(false),
        ],
      ),
    );
  }
}

class GlitterDots extends StatelessWidget {
  final int count;
  final int seed;
  const GlitterDots({super.key, this.count = 28, this.seed = 7});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return IgnorePointer(
      child: ExcludeSemantics(
        child: CustomPaint(
          painter: GlitterPainter(count: count, seed: seed, colors: [Colors.white, b.gold, b.accent]),
          size: Size.infinite,
        ),
      ),
    );
  }
}

class GlitterPainter extends CustomPainter {
  final int count;
  final int seed;
  final List<Color> colors;
  const GlitterPainter({required this.count, required this.seed, required this.colors});

  @override
  void paint(Canvas canvas, Size size) {
    final rnd = math.Random(seed);
    for (var i = 0; i < count; i++) {
      final c = colors[rnd.nextInt(colors.length)];
      final p = Paint()..color = c.withValues(alpha: 0.25 + rnd.nextDouble() * 0.5);
      canvas.drawCircle(Offset(rnd.nextDouble() * size.width, rnd.nextDouble() * size.height), 0.8 + rnd.nextDouble() * 2.2, p);
    }
  }

  @override
  bool shouldRepaint(covariant GlitterPainter old) => old.count != count || old.seed != seed || old.colors != colors;
}

class AccentTitle extends StatelessWidget {
  final String lead;
  final String accent;
  final String trail;
  final TextStyle? style;
  final TextAlign textAlign;
  const AccentTitle({super.key, this.lead = '', required this.accent, this.trail = '', this.style, this.textAlign = TextAlign.start});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final base = style ?? Theme.of(context).textTheme.displaySmall;
    return Text.rich(
      TextSpan(
        style: base,
        children: [
          if (lead.isNotEmpty) TextSpan(text: lead),
          TextSpan(
            text: accent,
            style: TextStyle(fontStyle: FontStyle.italic, color: b.accent),
          ),
          if (trail.isNotEmpty) TextSpan(text: trail),
        ],
      ),
      textAlign: textAlign,
    );
  }
}

class GradientText extends StatelessWidget {
  final InlineSpan span;
  final List<Color> colors;
  final TextAlign textAlign;
  const GradientText({super.key, required this.span, required this.colors, this.textAlign = TextAlign.start});

  @override
  Widget build(BuildContext context) {
    return ShaderMask(
      blendMode: BlendMode.srcIn,
      shaderCallback: (r) => LinearGradient(colors: colors).createShader(Rect.fromLTWH(0, 0, r.width, r.height)),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        child: Text.rich(span, textAlign: textAlign, softWrap: false, overflow: TextOverflow.visible),
      ),
    );
  }
}

class VelvetMonogram extends StatelessWidget {
  final double size;
  const VelvetMonogram({super.key, this.size = 40});

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Semantics(
      label: 'Velvet Pitch',
      image: true,
      child: ExcludeSemantics(
        child: Image.asset(
          dark ? AppImages.logoMarkDark : AppImages.logoMark,
          width: size,
          height: size,
          fit: BoxFit.contain,
          gaplessPlayback: true,
          filterQuality: FilterQuality.high,
        ),
      ),
    );
  }
}

class VelvetWordmark extends StatelessWidget {
  final double size;
  const VelvetWordmark({super.key, this.size = 24});

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final colors = dark ? VelvetBrand.wordmarkDark : VelvetBrand.wordmarkLight;
    return Semantics(
      label: 'Velvet Pitch',
      child: ExcludeSemantics(
        child: GradientText(
          colors: colors,
          span: TextSpan(
            children: [
              TextSpan(
                text: 'Velvet ',
                style: BrandFont.style(size: size),
              ),
              TextSpan(
                text: 'Pitch',
                style: BrandFont.style(size: size * 1.12),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class PremiumRing extends StatelessWidget {
  final Widget child;
  final double size;
  final bool premium;
  const PremiumRing({super.key, required this.child, required this.size, this.premium = true});

  @override
  Widget build(BuildContext context) {
    if (!premium) return SizedBox(width: size, height: size, child: child);
    final b = context.velvet;
    final ring = size * 0.06;
    return Container(
      key: const ValueKey('premium-ring'),
      width: size + ring * 2,
      height: size + ring * 2,
      padding: EdgeInsets.all(ring),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: LinearGradient(colors: [b.accent, b.gold], begin: Alignment.topLeft, end: Alignment.bottomRight),
      ),
      child: DecoratedBox(
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: b.surfaceSolid, width: ring * 0.5),
        ),
        child: ClipOval(
          child: SizedBox(width: size - ring, height: size - ring, child: child),
        ),
      ),
    );
  }
}

enum OrnamentKind { heart, sparkle, bow, ribbon, pearl, glitter }

abstract final class OrnamentShapes {
  static final Path heart = Path()
    ..moveTo(0, 0.42)
    ..cubicTo(-0.78, -0.1, -0.46, -0.62, 0, -0.24)
    ..cubicTo(0.46, -0.62, 0.78, -0.1, 0, 0.42)
    ..close();

  static final Path sparkle = Path()
    ..moveTo(0, -0.5)
    ..quadraticBezierTo(0.07, -0.07, 0.5, 0)
    ..quadraticBezierTo(0.07, 0.07, 0, 0.5)
    ..quadraticBezierTo(-0.07, 0.07, -0.5, 0)
    ..quadraticBezierTo(-0.07, -0.07, 0, -0.5)
    ..close();

  static final Path bow = Path()
    ..moveTo(0, 0)
    ..cubicTo(-0.2, -0.5, -0.62, -0.46, -0.52, 0)
    ..cubicTo(-0.62, 0.46, -0.2, 0.5, 0, 0)
    ..moveTo(0, 0)
    ..cubicTo(0.2, -0.5, 0.62, -0.46, 0.52, 0)
    ..cubicTo(0.62, 0.46, 0.2, 0.5, 0, 0)
    ..addOval(Rect.fromCenter(center: Offset.zero, width: 0.2, height: 0.24))
    ..moveTo(-0.03, 0.08)
    ..lineTo(-0.3, 0.5)
    ..lineTo(-0.13, 0.46)
    ..lineTo(0.0, 0.14)
    ..close()
    ..moveTo(0.03, 0.08)
    ..lineTo(0.3, 0.5)
    ..lineTo(0.13, 0.46)
    ..lineTo(0.0, 0.14)
    ..close();

  static final Path ribbon = Path()
    ..moveTo(-0.5, 0.12)
    ..cubicTo(-0.25, -0.42, 0.0, 0.42, 0.5, -0.12)
    ..lineTo(0.5, 0.04)
    ..cubicTo(0.0, 0.52, -0.25, -0.3, -0.5, 0.26)
    ..close();

  static Path? pathFor(OrnamentKind kind) => switch (kind) {
    OrnamentKind.heart => heart,
    OrnamentKind.sparkle => sparkle,
    OrnamentKind.bow => bow,
    OrnamentKind.ribbon => ribbon,
    _ => null,
  };

  static void paint(Canvas canvas, OrnamentKind kind, Offset at, double size, double rotation, Paint paint, {Color? highlight}) {
    final path = pathFor(kind);
    if (path == null) {
      canvas.drawCircle(at, size * 0.5, paint);
      if (kind == OrnamentKind.pearl && highlight != null) {
        final hp = Paint()..color = highlight;
        canvas.drawCircle(at + Offset(-size * 0.16, -size * 0.16), size * 0.16, hp);
      }
      return;
    }
    canvas.save();
    canvas.translate(at.dx, at.dy);
    canvas.rotate(rotation);
    canvas.scale(size);
    canvas.drawPath(path, paint);
    canvas.restore();
  }
}
