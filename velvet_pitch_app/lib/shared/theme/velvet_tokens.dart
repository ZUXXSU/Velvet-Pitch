import 'dart:ui' show lerpDouble;

import 'package:flutter/material.dart';

abstract final class VelvetBrand {
  static const Color logo = Color(0xFFD6277F);
  static const Color logoOn = Color(0xFFFFFFFF);
  static const Color star = Color(0xFFFFD76A);
  static const List<Color> wordmarkLight = [Color(0xFFD6277F), Color(0xFF8E1559)];
  static const List<Color> wordmarkDark = [Color(0xFFFF7DB8), Color(0xFFFFC2DD)];
}

@immutable
class SemanticColor {
  final Color color;
  final Color onColor;
  final Color container;
  final Color onContainer;

  const SemanticColor({required this.color, required this.onColor, required this.container, required this.onContainer});

  factory SemanticColor.from(Color base, Brightness brightness) {
    final hsl = HSLColor.fromColor(base);
    final isDark = brightness == Brightness.dark;
    final color = isDark
        ? hsl.withLightness((hsl.lightness + 0.12).clamp(0.0, 0.85)).toColor()
        : hsl.withLightness((hsl.lightness - 0.08).clamp(0.2, 1.0)).toColor();
    final container = isDark
        ? hsl.withLightness(0.18).withSaturation((hsl.saturation * 0.7).clamp(0.0, 1.0)).toColor()
        : hsl.withLightness(0.92).withSaturation((hsl.saturation * 0.8).clamp(0.0, 1.0)).toColor();
    final onContainer = isDark ? hsl.withLightness(0.85).toColor() : hsl.withLightness(0.22).toColor();
    final onColor = color.computeLuminance() > 0.45 ? const Color(0xFF111111) : Colors.white;
    return SemanticColor(color: color, onColor: onColor, container: container, onContainer: onContainer);
  }

  SemanticColor lerp(SemanticColor other, double t) => SemanticColor(
    color: Color.lerp(color, other.color, t)!,
    onColor: Color.lerp(onColor, other.onColor, t)!,
    container: Color.lerp(container, other.container, t)!,
    onContainer: Color.lerp(onContainer, other.onContainer, t)!,
  );

  @override
  bool operator ==(Object other) =>
      other is SemanticColor &&
      other.color == color &&
      other.onColor == onColor &&
      other.container == container &&
      other.onContainer == onContainer;

  @override
  int get hashCode => Object.hash(color, onColor, container, onContainer);
}

@immutable
class VelvetTokens extends ThemeExtension<VelvetTokens> {
  final SemanticColor success;
  final SemanticColor warning;
  final SemanticColor danger;
  final SemanticColor info;
  final SemanticColor barter;
  final SemanticColor neutral;

  final List<Color> heroGradient;

  final Color onHero;

  final List<Color>? backdropGradient;

  final Color? glassSurface;
  final Color? glassBorder;

  final double radiusSm;
  final double radiusMd;
  final double radiusLg;
  final double radiusXl;
  final double borderWidth;

  final bool hardShadow;
  final Color? hardShadowColor;

  final List<Color>? bgGradient;
  final List<double>? bgGradientStops;

  final Color? bgGlow;

  final Color? surfaceFrost;
  final Color? surfaceSolid;
  final Color? surfaceMuted;
  final Color? chip;
  final Color? accent;
  final Color? accentSoft;
  final Color? live;

  final Color? navBg;
  final Color? navItem;
  final Color? navIcon;
  final Color? navActiveBg;
  final Color? navActiveIcon;

  final Color? badgeBg;
  final Color? badgeFg;

  final Color? shadowSoft;

  final Color? ink;
  final Color? gold;
  final List<Color>? primaryGradient;

  final double glassBlur;

  const VelvetTokens({
    required this.success,
    required this.warning,
    required this.danger,
    required this.info,
    required this.barter,
    required this.neutral,
    required this.heroGradient,
    required this.onHero,
    this.backdropGradient,
    this.glassSurface,
    this.glassBorder,
    this.radiusSm = 12,
    this.radiusMd = 16,
    this.radiusLg = 20,
    this.radiusXl = 28,
    this.borderWidth = 1,
    this.hardShadow = false,
    this.hardShadowColor,
    this.bgGradient,
    this.bgGradientStops,
    this.bgGlow,
    this.surfaceFrost,
    this.surfaceSolid,
    this.surfaceMuted,
    this.chip,
    this.accent,
    this.accentSoft,
    this.live,
    this.navBg,
    this.navItem,
    this.navIcon,
    this.navActiveBg,
    this.navActiveIcon,
    this.badgeBg,
    this.badgeFg,
    this.shadowSoft,
    this.ink,
    this.gold,
    this.primaryGradient,
    this.glassBlur = 0,
  });

  SemanticColor get paid => success;

  SemanticColor trust(int score) => score >= 90
      ? success
      : score >= 75
      ? warning
      : danger;

  List<BoxShadow> get cardShadow => hardShadow
      ? [BoxShadow(color: hardShadowColor ?? const Color(0xFF000000), offset: const Offset(4, 4))]
      : shadowSoft != null
      ? [BoxShadow(color: shadowSoft!, offset: const Offset(0, 12), blurRadius: 32)]
      : const [];

  bool get isVelvet => bgGradient != null;

  BorderRadius get rSm => BorderRadius.circular(radiusSm);
  BorderRadius get rMd => BorderRadius.circular(radiusMd);
  BorderRadius get rLg => BorderRadius.circular(radiusLg);
  BorderRadius get rXl => BorderRadius.circular(radiusXl);

  bool get isGlass => glassSurface != null;

  @override
  VelvetTokens copyWith({
    SemanticColor? success,
    SemanticColor? warning,
    SemanticColor? danger,
    SemanticColor? info,
    SemanticColor? barter,
    SemanticColor? neutral,
    List<Color>? heroGradient,
    Color? onHero,
    List<Color>? backdropGradient,
    Color? glassSurface,
    Color? glassBorder,
    double? radiusSm,
    double? radiusMd,
    double? radiusLg,
    double? radiusXl,
    double? borderWidth,
    bool? hardShadow,
    Color? hardShadowColor,
    List<Color>? bgGradient,
    List<double>? bgGradientStops,
    Color? bgGlow,
    Color? surfaceFrost,
    Color? surfaceSolid,
    Color? surfaceMuted,
    Color? chip,
    Color? accent,
    Color? accentSoft,
    Color? live,
    Color? navBg,
    Color? navItem,
    Color? navIcon,
    Color? navActiveBg,
    Color? navActiveIcon,
    Color? badgeBg,
    Color? badgeFg,
    Color? shadowSoft,
    Color? ink,
    Color? gold,
    List<Color>? primaryGradient,
    double? glassBlur,
  }) => VelvetTokens(
    success: success ?? this.success,
    warning: warning ?? this.warning,
    danger: danger ?? this.danger,
    info: info ?? this.info,
    barter: barter ?? this.barter,
    neutral: neutral ?? this.neutral,
    heroGradient: heroGradient ?? this.heroGradient,
    onHero: onHero ?? this.onHero,
    backdropGradient: backdropGradient ?? this.backdropGradient,
    glassSurface: glassSurface ?? this.glassSurface,
    glassBorder: glassBorder ?? this.glassBorder,
    radiusSm: radiusSm ?? this.radiusSm,
    radiusMd: radiusMd ?? this.radiusMd,
    radiusLg: radiusLg ?? this.radiusLg,
    radiusXl: radiusXl ?? this.radiusXl,
    borderWidth: borderWidth ?? this.borderWidth,
    hardShadow: hardShadow ?? this.hardShadow,
    hardShadowColor: hardShadowColor ?? this.hardShadowColor,
    bgGradient: bgGradient ?? this.bgGradient,
    bgGradientStops: bgGradientStops ?? this.bgGradientStops,
    bgGlow: bgGlow ?? this.bgGlow,
    surfaceFrost: surfaceFrost ?? this.surfaceFrost,
    surfaceSolid: surfaceSolid ?? this.surfaceSolid,
    surfaceMuted: surfaceMuted ?? this.surfaceMuted,
    chip: chip ?? this.chip,
    accent: accent ?? this.accent,
    accentSoft: accentSoft ?? this.accentSoft,
    live: live ?? this.live,
    navBg: navBg ?? this.navBg,
    navItem: navItem ?? this.navItem,
    navIcon: navIcon ?? this.navIcon,
    navActiveBg: navActiveBg ?? this.navActiveBg,
    navActiveIcon: navActiveIcon ?? this.navActiveIcon,
    badgeBg: badgeBg ?? this.badgeBg,
    badgeFg: badgeFg ?? this.badgeFg,
    shadowSoft: shadowSoft ?? this.shadowSoft,
    ink: ink ?? this.ink,
    gold: gold ?? this.gold,
    primaryGradient: primaryGradient ?? this.primaryGradient,
    glassBlur: glassBlur ?? this.glassBlur,
  );

  @override
  VelvetTokens lerp(covariant ThemeExtension<VelvetTokens>? other, double t) {
    if (other is! VelvetTokens) return this;
    return VelvetTokens(
      success: success.lerp(other.success, t),
      warning: warning.lerp(other.warning, t),
      danger: danger.lerp(other.danger, t),
      info: info.lerp(other.info, t),
      barter: barter.lerp(other.barter, t),
      neutral: neutral.lerp(other.neutral, t),
      heroGradient: _lerpColors(heroGradient, other.heroGradient, t),
      onHero: Color.lerp(onHero, other.onHero, t)!,
      backdropGradient: backdropGradient == null || other.backdropGradient == null
          ? (t < 0.5 ? backdropGradient : other.backdropGradient)
          : _lerpColors(backdropGradient!, other.backdropGradient!, t),
      glassSurface: Color.lerp(glassSurface, other.glassSurface, t),
      glassBorder: Color.lerp(glassBorder, other.glassBorder, t),
      radiusSm: lerpDouble(radiusSm, other.radiusSm, t)!,
      radiusMd: lerpDouble(radiusMd, other.radiusMd, t)!,
      radiusLg: lerpDouble(radiusLg, other.radiusLg, t)!,
      radiusXl: lerpDouble(radiusXl, other.radiusXl, t)!,
      borderWidth: lerpDouble(borderWidth, other.borderWidth, t)!,
      hardShadow: t < 0.5 ? hardShadow : other.hardShadow,
      hardShadowColor: Color.lerp(hardShadowColor, other.hardShadowColor, t),
      bgGradient: bgGradient == null || other.bgGradient == null
          ? (t < 0.5 ? bgGradient : other.bgGradient)
          : _lerpColors(bgGradient!, other.bgGradient!, t),
      bgGradientStops: t < 0.5 ? bgGradientStops : other.bgGradientStops,
      bgGlow: Color.lerp(bgGlow, other.bgGlow, t),
      surfaceFrost: Color.lerp(surfaceFrost, other.surfaceFrost, t),
      surfaceSolid: Color.lerp(surfaceSolid, other.surfaceSolid, t),
      surfaceMuted: Color.lerp(surfaceMuted, other.surfaceMuted, t),
      chip: Color.lerp(chip, other.chip, t),
      accent: Color.lerp(accent, other.accent, t),
      accentSoft: Color.lerp(accentSoft, other.accentSoft, t),
      live: Color.lerp(live, other.live, t),
      navBg: Color.lerp(navBg, other.navBg, t),
      navItem: Color.lerp(navItem, other.navItem, t),
      navIcon: Color.lerp(navIcon, other.navIcon, t),
      navActiveBg: Color.lerp(navActiveBg, other.navActiveBg, t),
      navActiveIcon: Color.lerp(navActiveIcon, other.navActiveIcon, t),
      badgeBg: Color.lerp(badgeBg, other.badgeBg, t),
      badgeFg: Color.lerp(badgeFg, other.badgeFg, t),
      shadowSoft: Color.lerp(shadowSoft, other.shadowSoft, t),
      ink: Color.lerp(ink, other.ink, t),
      gold: Color.lerp(gold, other.gold, t),
      primaryGradient: primaryGradient == null || other.primaryGradient == null
          ? (t < 0.5 ? primaryGradient : other.primaryGradient)
          : _lerpColors(primaryGradient!, other.primaryGradient!, t),
      glassBlur: lerpDouble(glassBlur, other.glassBlur, t)!,
    );
  }

  static List<Color> _lerpColors(List<Color> a, List<Color> b, double t) {
    if (a.length != b.length) return t < 0.5 ? a : b;
    return [for (var i = 0; i < a.length; i++) Color.lerp(a[i], b[i], t)!];
  }
}

extension VelvetTokensContext on BuildContext {
  VelvetTokens get tokens => Theme.of(this).extension<VelvetTokens>()!;
  VelvetPalette get velvet => VelvetPalette.of(this);
}

@immutable
class VelvetPalette {
  final List<Color> bgGradient;
  final List<double>? bgGradientStops;
  final Color? bgGlow;
  final Color surface;
  final Color surfaceSolid;
  final Color surfaceMuted;
  final Color chip;
  final Color onSurface;
  final Color onSurfaceVariant;
  final Color outline;
  final Color primary;
  final Color onPrimary;
  final Color accent;
  final Color accentSoft;
  final Color secondary;
  final Color live;
  final Color success;
  final Color warning;
  final Color info;
  final Color barter;
  final Color navBg;
  final Color navItem;
  final Color navIcon;
  final Color navActiveBg;
  final Color navActiveIcon;
  final Color badgeBg;
  final Color badgeFg;
  final Color ink;
  final Color gold;
  final List<Color> primaryGradient;
  final Color berry;
  final List<BoxShadow> shadow;
  final double blur;

  const VelvetPalette({
    required this.bgGradient,
    required this.bgGradientStops,
    required this.bgGlow,
    required this.surface,
    required this.surfaceSolid,
    required this.surfaceMuted,
    required this.chip,
    required this.onSurface,
    required this.onSurfaceVariant,
    required this.outline,
    required this.primary,
    required this.onPrimary,
    required this.accent,
    required this.accentSoft,
    required this.secondary,
    required this.live,
    required this.success,
    required this.warning,
    required this.info,
    required this.barter,
    required this.navBg,
    required this.navItem,
    required this.navIcon,
    required this.navActiveBg,
    required this.navActiveIcon,
    required this.badgeBg,
    required this.badgeFg,
    required this.ink,
    required this.gold,
    required this.primaryGradient,
    required this.berry,
    required this.shadow,
    required this.blur,
  });

  factory VelvetPalette.of(BuildContext context) {
    final theme = Theme.of(context);
    final cs = theme.colorScheme;
    final t = theme.extension<VelvetTokens>()!;
    return VelvetPalette(
      bgGradient: t.bgGradient ?? t.backdropGradient ?? [cs.surface, cs.surface],
      bgGradientStops: t.bgGradient != null ? t.bgGradientStops : null,
      bgGlow: t.bgGlow,
      surface: t.surfaceFrost ?? t.glassSurface ?? cs.surfaceContainerLow,
      surfaceSolid: t.surfaceSolid ?? cs.surfaceContainerLowest,
      surfaceMuted: t.surfaceMuted ?? cs.surfaceContainerHigh,
      chip: t.chip ?? cs.secondaryContainer,
      onSurface: cs.onSurface,
      onSurfaceVariant: cs.onSurfaceVariant,
      outline: cs.outlineVariant,
      primary: cs.primary,
      onPrimary: cs.onPrimary,
      accent: t.accent ?? cs.tertiary,
      accentSoft: t.accentSoft ?? cs.tertiaryContainer,
      secondary: cs.secondary,
      live: t.live ?? t.danger.color,
      success: t.success.color,
      warning: t.warning.color,
      info: t.info.color,
      barter: t.barter.color,
      navBg: t.navBg ?? cs.inverseSurface,
      navItem: t.navItem ?? Color.lerp(cs.inverseSurface, cs.onInverseSurface, 0.12)!,
      navIcon: t.navIcon ?? cs.onInverseSurface,
      navActiveBg: t.navActiveBg ?? cs.surface,
      navActiveIcon: t.navActiveIcon ?? cs.onSurface,
      badgeBg: t.badgeBg ?? cs.primary,
      badgeFg: t.badgeFg ?? cs.onPrimary,
      ink: t.ink ?? cs.onSurface,
      gold: t.gold ?? cs.tertiary,
      primaryGradient: t.primaryGradient ?? [cs.primary, cs.primary],
      berry: t.primaryGradient?.last ?? cs.primary,
      shadow: t.cardShadow,
      blur: t.glassBlur,
    );
  }
}
