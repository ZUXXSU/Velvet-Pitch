import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';

@immutable
class VelvetGlassStyle {
  final Color fill;
  final Color roseFill;
  final Color fallbackFill;
  final Color roseFallbackFill;
  final Color edgeStart;
  final Color edgeEnd;
  final Color hairline;
  final Color innerShadow;
  final Color ink;
  final Color onRose;
  final double sheen;
  final List<BoxShadow> shadow;
  final List<BoxShadow> shadowPressed;
  final List<BoxShadow> roseShadow;

  const VelvetGlassStyle({
    required this.fill,
    required this.roseFill,
    required this.fallbackFill,
    required this.roseFallbackFill,
    required this.edgeStart,
    required this.edgeEnd,
    required this.hairline,
    required this.innerShadow,
    required this.ink,
    required this.onRose,
    required this.sheen,
    required this.shadow,
    required this.shadowPressed,
    required this.roseShadow,
  });
}

abstract final class VelvetGlass {
  static const double blur = 24;
  static const double blurMin = 20;
  static const double blurMax = 28;
  static const int maxBlurLayersPerScreen = 6;

  static const Color rose = Color(0xFFD6277F);
  static const Color roseDark = Color(0xFFFF7DB8);
  static const Color inkLight = Color(0xFF2B0F20);
  static const Color inkDark = Color(0xFFFFF1F7);

  static const VelvetGlassStyle light = VelvetGlassStyle(
    fill: Color(0x47FFFFFF),
    roseFill: Color(0xD9C01A6E),
    fallbackFill: Color(0xDBFFFFFF),
    roseFallbackFill: Color(0xFFC01A6E),
    edgeStart: Color(0xD9FFFFFF),
    edgeEnd: Color(0x26FFFFFF),
    hairline: Color(0x142B0F20),
    innerShadow: Color(0x1FD6277F),
    ink: inkLight,
    onRose: Color(0xFFFFFFFF),
    sheen: 0.45,
    shadow: [
      BoxShadow(color: Color(0x142B0F20), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0x2ED6277F), blurRadius: 24, offset: Offset(0, 8)),
      BoxShadow(color: Color(0x1A2B0F20), blurRadius: 6, offset: Offset(0, 2)),
    ],
    shadowPressed: [
      BoxShadow(color: Color(0x1A2B0F20), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0x24D6277F), blurRadius: 12, offset: Offset(0, 4)),
    ],
    roseShadow: [
      BoxShadow(color: Color(0x142B0F20), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0x59D6277F), blurRadius: 24, offset: Offset(0, 10)),
      BoxShadow(color: Color(0x1A2B0F20), blurRadius: 6, offset: Offset(0, 2)),
    ],
  );

  static const VelvetGlassStyle dark = VelvetGlassStyle(
    fill: Color(0x1FFFFFFF),
    roseFill: Color(0xD9FF7DB8),
    fallbackFill: Color(0xFF3A2040),
    roseFallbackFill: Color(0xFFFF7DB8),
    edgeStart: Color(0x8CFFFFFF),
    edgeEnd: Color(0x14FFFFFF),
    hairline: Color(0x59000000),
    innerShadow: Color(0x33000000),
    ink: inkDark,
    onRose: Color(0xFF2B0A20),
    sheen: 0.22,
    shadow: [
      BoxShadow(color: Color(0x40000000), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0x66000000), blurRadius: 24, offset: Offset(0, 8)),
      BoxShadow(color: Color(0x33FF5FA2), blurRadius: 18, offset: Offset(0, 4)),
    ],
    shadowPressed: [
      BoxShadow(color: Color(0x4D000000), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0x4D000000), blurRadius: 10, offset: Offset(0, 3)),
    ],
    roseShadow: [
      BoxShadow(color: Color(0x40000000), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0x59FF5FA2), blurRadius: 24, offset: Offset(0, 10)),
    ],
  );

  static VelvetGlassStyle of(BuildContext context) => Theme.of(context).brightness == Brightness.dark ? dark : light;

  static Color cardSurface(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark ? const Color(0xFF2E1830) : const Color(0xFFFFFFFF);
}

abstract final class VelvetMotion {
  static const Duration tap = Duration(milliseconds: 110);
  static const Duration hover = Duration(milliseconds: 160);
  static const Duration enterSmall = Duration(milliseconds: 220);
  static const Duration enterLarge = Duration(milliseconds: 320);
  static const Duration page = Duration(milliseconds: 360);
  static const Duration reduced = Duration(milliseconds: 120);
  static const Duration staggerStep = Duration(milliseconds: 40);
  static const int staggerMax = 8;
  static const Duration shimmer = Duration(milliseconds: 1400);
  static const Duration countUp = Duration(milliseconds: 900);
  static const Duration draw = Duration(milliseconds: 520);

  static const Curve release = Cubic(0.2, 0.8, 0.2, 1);
  static const Curve enter = Cubic(0.16, 1, 0.3, 1);
  static const Curve exit = Cubic(0.4, 0, 1, 1);

  static const SpringDescription press = SpringDescription(mass: 1, stiffness: 520, damping: 30);
  static const SpringDescription bouncy = SpringDescription(mass: 1, stiffness: 420, damping: 18);

  static const double pressScale = 0.96;
  static const double pressSink = 1;
  static const double riseDistance = 8;
  static const double pageSlide = 12;

  static bool reduce(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;

  static Duration staggerDelay(int index) => staggerStep * (index.clamp(0, staggerMax));
}

class SpringCurve extends Curve {
  final SpringDescription spring;
  final double settle;
  const SpringCurve([this.spring = VelvetMotion.press, this.settle = 0.42]);

  @override
  double transformInternal(double t) => SpringSimulation(spring, 0, 1, 0).x(t * settle);
}

abstract final class VelvetCurves {
  static const Curve spring = SpringCurve();
  static const Curve springBouncy = SpringCurve(VelvetMotion.bouncy, 0.6);
}
