import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show SystemUiOverlayStyle;
import 'package:google_fonts/google_fonts.dart';

import 'theme_catalog.dart';
import 'theme_spec.dart';
import 'velvet_glass.dart';
import '../widgets/velvet/glass/glass_controls.dart' show GlassSliderThumb;
import '../widgets/velvet/glass/motion.dart' show VelvetPageTransitionsBuilder;

enum TypoVariant { figtree, inter, jakarta, manrope, spaceGrotesk, dmSans, poppins }

extension TypoVariantX on TypoVariant {
  String get label => switch (this) {
    TypoVariant.figtree => 'Figtree',
    TypoVariant.inter => 'Inter',
    TypoVariant.jakarta => 'Plus Jakarta',
    TypoVariant.manrope => 'Manrope',
    TypoVariant.spaceGrotesk => 'Space Grotesk',
    TypoVariant.dmSans => 'DM Sans',
    TypoVariant.poppins => 'Poppins',
  };
  TypoVariant get next {
    const vs = TypoVariant.values;
    return vs[(index + 1) % vs.length];
  }
}

class _NoTransitionsBuilder extends PageTransitionsBuilder {
  const _NoTransitionsBuilder();
  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) => child;
}

class AppTheme {
  AppTheme._();

  static TextStyle _body(TypoVariant v, [TextStyle? base]) => switch (v) {
    TypoVariant.figtree => GoogleFonts.figtree(textStyle: base),
    TypoVariant.inter => GoogleFonts.inter(textStyle: base),
    TypoVariant.jakarta => GoogleFonts.plusJakartaSans(textStyle: base),
    TypoVariant.manrope => GoogleFonts.manrope(textStyle: base),
    TypoVariant.spaceGrotesk => GoogleFonts.spaceGrotesk(textStyle: base),
    TypoVariant.dmSans => GoogleFonts.dmSans(textStyle: base),
    TypoVariant.poppins => GoogleFonts.poppins(textStyle: base),
  };

  static TextTheme _bodyTextTheme(TypoVariant v, TextTheme base) => switch (v) {
    TypoVariant.figtree => GoogleFonts.figtreeTextTheme(base),
    TypoVariant.inter => GoogleFonts.interTextTheme(base),
    TypoVariant.jakarta => GoogleFonts.plusJakartaSansTextTheme(base),
    TypoVariant.manrope => GoogleFonts.manropeTextTheme(base),
    TypoVariant.spaceGrotesk => GoogleFonts.spaceGroteskTextTheme(base),
    TypoVariant.dmSans => GoogleFonts.dmSansTextTheme(base),
    TypoVariant.poppins => GoogleFonts.poppinsTextTheme(base),
  };

  static TextStyle _display(TypoVariant v, [TextStyle? base]) => switch (v) {
    TypoVariant.figtree => GoogleFonts.figtree(textStyle: base, fontWeight: FontWeight.w600),
    TypoVariant.inter => GoogleFonts.plusJakartaSans(textStyle: base, fontWeight: FontWeight.w800),
    TypoVariant.jakarta => GoogleFonts.plusJakartaSans(textStyle: base, fontWeight: FontWeight.w800),
    TypoVariant.manrope => GoogleFonts.manrope(textStyle: base, fontWeight: FontWeight.w800),
    TypoVariant.spaceGrotesk => GoogleFonts.spaceGrotesk(textStyle: base, fontWeight: FontWeight.w800),
    TypoVariant.dmSans => GoogleFonts.dmSans(textStyle: base, fontWeight: FontWeight.w800),
    TypoVariant.poppins => GoogleFonts.poppins(textStyle: base, fontWeight: FontWeight.w800),
  };

  static TextTheme _textTheme(TypoVariant v, TextTheme base) => _bodyTextTheme(v, base).copyWith(
    displayLarge: _display(v, base.displayLarge),
    displayMedium: _display(v, base.displayMedium),
    headlineLarge: _display(v, base.headlineLarge),
    headlineMedium: _display(v, base.headlineMedium),
    headlineSmall: _display(v, base.headlineSmall),
    titleLarge: _display(v, base.titleLarge),
  );

  static final Map<String, ThemeData> _cache = {};

  static String _key(AppThemeId id, Brightness b, TypoVariant typo, bool reduceMotion) => '${id.name}_${b.name}_${typo.name}_$reduceMotion';

  static ThemeData build(AppThemeId id, Brightness brightness, {TypoVariant typo = TypoVariant.figtree, bool reduceMotion = false}) {
    final key = _key(id, brightness, typo, reduceMotion);
    final cached = _cache[key];
    if (cached != null) return cached;
    final theme = _build(ThemeCatalog.of(id), brightness, typo, reduceMotion);
    _cache[key] = theme;
    return theme;
  }

  static TextTheme _velvetScale(TextTheme t) {
    const tab = [FontFeature.tabularFigures()];
    TextStyle? s(TextStyle? b, double size, double height, FontWeight w) =>
        b?.copyWith(fontSize: size, height: height / size, fontWeight: w, fontFeatures: tab, letterSpacing: 0);
    return t.copyWith(
      displayLarge: s(t.displayLarge, 48, 52, FontWeight.w600),
      displayMedium: s(t.displayMedium, 44, 48, FontWeight.w600),
      displaySmall: s(t.displaySmall, 40, 44, FontWeight.w600),
      headlineLarge: s(t.headlineLarge, 32, 38, FontWeight.w600),
      headlineMedium: s(t.headlineMedium, 28, 34, FontWeight.w600),
      headlineSmall: s(t.headlineSmall, 22, 28, FontWeight.w600),
      titleLarge: s(t.titleLarge, 18, 24, FontWeight.w600),
      titleMedium: s(t.titleMedium, 16, 22, FontWeight.w600),
      titleSmall: s(t.titleSmall, 15, 20, FontWeight.w500),
      bodyLarge: s(t.bodyLarge, 15, 22, FontWeight.w400),
      bodyMedium: s(t.bodyMedium, 15, 22, FontWeight.w400),
      bodySmall: s(t.bodySmall, 12, 16, FontWeight.w400),
      labelLarge: s(t.labelLarge, 13, 18, FontWeight.w500),
      labelMedium: s(t.labelMedium, 12, 16, FontWeight.w500),
      labelSmall: s(t.labelSmall, 11, 14, FontWeight.w500),
    );
  }

  static TextTheme _fraunces(TextTheme t) {
    TextStyle? f(TextStyle? b) => GoogleFonts.fraunces(textStyle: b, fontWeight: FontWeight.w600);
    return t.copyWith(
      displayLarge: f(t.displayLarge),
      displayMedium: f(t.displayMedium),
      displaySmall: f(t.displaySmall),
      headlineLarge: f(t.headlineLarge),
      headlineMedium: f(t.headlineMedium),
      headlineSmall: f(t.headlineSmall),
      titleLarge: f(t.titleLarge),
    );
  }

  static ThemeData _build(ThemeSpec spec, Brightness brightness, TypoVariant typo, bool reduceMotion) {
    final tokens0 = spec.tokens(brightness);
    if (tokens0.isVelvet) return _buildVelvet(spec, brightness, typo, reduceMotion);
    final scheme = spec.scheme(brightness);
    final tokens = spec.tokens(brightness);
    final isDark = brightness == Brightness.dark;
    final base = ThemeData(useMaterial3: true, colorScheme: scheme, brightness: brightness);

    final cardColor = tokens.glassSurface ?? scheme.surfaceContainerLow;
    final appBarColor = tokens.glassSurface ?? scheme.surface;
    final navBarColor = tokens.glassSurface ?? scheme.surfaceContainerLow;

    return base.copyWith(
      textTheme: _textTheme(typo, base.textTheme.apply(bodyColor: scheme.onSurface, displayColor: scheme.onSurface)),
      primaryTextTheme: _textTheme(typo, base.primaryTextTheme),
      scaffoldBackgroundColor: scheme.surface,
      extensions: [tokens],
      pageTransitionsTheme: reduceMotion
          ? const PageTransitionsTheme(
              builders: {
                TargetPlatform.android: _NoTransitionsBuilder(),
                TargetPlatform.iOS: _NoTransitionsBuilder(),
                TargetPlatform.macOS: _NoTransitionsBuilder(),
                TargetPlatform.windows: _NoTransitionsBuilder(),
                TargetPlatform.linux: _NoTransitionsBuilder(),
                TargetPlatform.fuchsia: _NoTransitionsBuilder(),
              },
            )
          : base.pageTransitionsTheme,
      splashFactory: reduceMotion ? NoSplash.splashFactory : base.splashFactory,
      cardTheme: CardThemeData(
        elevation: 0,
        color: cardColor,
        shape: RoundedRectangleBorder(
          borderRadius: tokens.rMd,
          side: tokens.isGlass
              ? BorderSide(color: tokens.glassBorder ?? scheme.outlineVariant, width: tokens.borderWidth)
              : tokens.borderWidth > 1
              ? BorderSide(color: scheme.outline, width: tokens.borderWidth)
              : BorderSide.none,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: scheme.surfaceContainerHigh,
        border: OutlineInputBorder(borderRadius: tokens.rSm, borderSide: BorderSide.none),
        labelStyle: _body(typo).copyWith(color: scheme.onSurfaceVariant),
        hintStyle: _body(typo).copyWith(color: scheme.onSurfaceVariant),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: scheme.surfaceContainerHigh,
        selectedColor: scheme.primaryContainer,
        labelStyle: _body(typo).copyWith(fontWeight: FontWeight.w600, color: scheme.onSurface),
        shape: StadiumBorder(side: BorderSide(color: scheme.outlineVariant)),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          shape: RoundedRectangleBorder(borderRadius: tokens.rMd),
          textStyle: _body(typo).copyWith(fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          shape: RoundedRectangleBorder(borderRadius: tokens.rMd),
          side: BorderSide(color: scheme.outline, width: tokens.borderWidth),
          textStyle: _body(typo).copyWith(fontWeight: FontWeight.w700),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: tokens.rSm),
          textStyle: _body(typo).copyWith(fontWeight: FontWeight.w700),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: navBarColor,
        indicatorColor: scheme.primaryContainer,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        labelTextStyle: WidgetStatePropertyAll(_body(typo).copyWith(fontSize: 11, fontWeight: FontWeight.w600)),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: appBarColor,
        surfaceTintColor: Colors.transparent,
        centerTitle: false,
        elevation: 0,
        foregroundColor: scheme.onSurface,
        titleTextStyle: _display(typo).copyWith(fontSize: 18, color: scheme.onSurface),
        systemOverlayStyle: isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      ),
      dividerTheme: DividerThemeData(color: scheme.outlineVariant, thickness: 1),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: scheme.inverseSurface,
        contentTextStyle: _body(typo).copyWith(color: scheme.onInverseSurface),
        shape: RoundedRectangleBorder(borderRadius: tokens.rSm),
        behavior: SnackBarBehavior.floating,
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? scheme.primary : scheme.outline),
        trackColor: WidgetStateProperty.resolveWith(
          (states) => states.contains(WidgetState.selected) ? scheme.primary.withValues(alpha: 0.5) : scheme.surfaceContainerHighest,
        ),
      ),
      sliderTheme: SliderThemeData(
        activeTrackColor: scheme.primary,
        inactiveTrackColor: scheme.surfaceContainerHighest,
        thumbColor: scheme.primary,
        overlayColor: scheme.primary.withValues(alpha: 0.12),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        dragHandleColor: scheme.outlineVariant,
        modalBarrierColor: Colors.black.withValues(alpha: 0.5),
      ),
    );
  }

  static const _noTransitions = PageTransitionsTheme(
    builders: {
      TargetPlatform.android: _NoTransitionsBuilder(),
      TargetPlatform.iOS: _NoTransitionsBuilder(),
      TargetPlatform.macOS: _NoTransitionsBuilder(),
      TargetPlatform.windows: _NoTransitionsBuilder(),
      TargetPlatform.linux: _NoTransitionsBuilder(),
      TargetPlatform.fuchsia: _NoTransitionsBuilder(),
    },
  );

  static const _velvetTransitions = PageTransitionsTheme(
    builders: {
      TargetPlatform.android: VelvetPageTransitionsBuilder(),
      TargetPlatform.iOS: VelvetPageTransitionsBuilder(),
      TargetPlatform.macOS: VelvetPageTransitionsBuilder(),
      TargetPlatform.windows: VelvetPageTransitionsBuilder(),
      TargetPlatform.linux: VelvetPageTransitionsBuilder(),
      TargetPlatform.fuchsia: VelvetPageTransitionsBuilder(),
    },
  );

  static ThemeData _buildVelvet(ThemeSpec spec, Brightness brightness, TypoVariant typo, bool reduceMotion) {
    final scheme = spec.scheme(brightness);
    final tokens = spec.tokens(brightness);
    final isDark = brightness == Brightness.dark;
    final base = ThemeData(useMaterial3: true, colorScheme: scheme, brightness: brightness);
    final solid = tokens.surfaceSolid ?? scheme.surfaceContainerLowest;
    final muted = tokens.surfaceMuted ?? scheme.surfaceContainerHigh;
    final textTheme = _fraunces(
      _velvetScale(_textTheme(typo, base.textTheme.apply(bodyColor: scheme.onSurface, displayColor: scheme.onSurface))),
    );
    final label = _body(typo).copyWith(fontSize: 15, fontWeight: FontWeight.w600);
    const pill = StadiumBorder();

    return base.copyWith(
      textTheme: textTheme,
      primaryTextTheme: _fraunces(_velvetScale(_textTheme(typo, base.primaryTextTheme))),
      scaffoldBackgroundColor: tokens.bgGradient![1],
      canvasColor: tokens.bgGradient![1],
      extensions: [tokens],
      pageTransitionsTheme: reduceMotion ? _noTransitions : _velvetTransitions,
      splashFactory: NoSplash.splashFactory,
      highlightColor: (tokens.accent ?? scheme.primary).withValues(alpha: 0.06),
      hoverColor: Colors.white.withValues(alpha: isDark ? 0.06 : 0.18),
      cardTheme: CardThemeData(
        elevation: 0,
        color: isDark ? const Color(0xFF2E1830) : Colors.white,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: tokens.rLg),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: solid,
        contentPadding: const EdgeInsets.symmetric(horizontal: 22, vertical: 20),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(28), borderSide: BorderSide.none),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(28), borderSide: BorderSide.none),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(28),
          borderSide: BorderSide(color: tokens.accent ?? scheme.primary, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(28),
          borderSide: BorderSide(color: scheme.error, width: 1.2),
        ),
        labelStyle: _body(typo).copyWith(color: scheme.onSurfaceVariant),
        hintStyle: _body(typo).copyWith(color: scheme.onSurfaceVariant),
        prefixIconColor: scheme.onSurfaceVariant,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: tokens.chip,
        selectedColor: scheme.primary,
        secondarySelectedColor: scheme.primary,
        checkmarkColor: scheme.onPrimary,
        labelStyle: _body(typo).copyWith(fontSize: 13, fontWeight: FontWeight.w500, color: scheme.onSurface),
        secondaryLabelStyle: _body(typo).copyWith(fontSize: 13, fontWeight: FontWeight.w600, color: scheme.onPrimary),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        side: BorderSide.none,
        shape: pill,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: isDark ? VelvetGlass.dark.roseFallbackFill : VelvetGlass.light.roseFallbackFill,
          foregroundColor: isDark ? VelvetGlass.dark.onRose : Colors.white,
          minimumSize: const Size(64, 56),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          shape: StadiumBorder(
            side: BorderSide(color: Colors.white.withValues(alpha: isDark ? 0.25 : 0.55)),
          ),
          elevation: 6,
          shadowColor: (isDark ? Colors.black : VelvetGlass.rose).withValues(alpha: 0.45),
          textStyle: label,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          backgroundColor: isDark ? VelvetGlass.dark.fallbackFill : VelvetGlass.light.fallbackFill,
          foregroundColor: isDark ? VelvetGlass.inkDark : VelvetGlass.inkLight,
          minimumSize: const Size(64, 56),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          shape: pill,
          side: BorderSide(color: Colors.white.withValues(alpha: isDark ? 0.18 : 0.85)),
          elevation: 3,
          shadowColor: (isDark ? Colors.black : VelvetGlass.rose).withValues(alpha: 0.3),
          textStyle: label,
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(foregroundColor: scheme.onSurface, shape: pill, textStyle: label),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          foregroundColor: isDark ? VelvetGlass.inkDark : VelvetGlass.inkLight,
          backgroundColor: Colors.white.withValues(alpha: isDark ? 0.10 : 0.55),
          shape: CircleBorder(
            side: BorderSide(color: Colors.white.withValues(alpha: isDark ? 0.16 : 0.85)),
          ),
        ),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(
          backgroundColor: muted,
          selectedBackgroundColor: solid,
          selectedForegroundColor: scheme.onSurface,
          foregroundColor: scheme.onSurfaceVariant,
          side: BorderSide.none,
          shape: pill,
          textStyle: _body(typo).copyWith(fontSize: 13, fontWeight: FontWeight.w600),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: tokens.navBg,
        indicatorColor: tokens.navActiveBg,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        labelTextStyle: WidgetStatePropertyAll(_body(typo).copyWith(fontSize: 11, fontWeight: FontWeight.w600)),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        centerTitle: true,
        elevation: 0,
        scrolledUnderElevation: 0,
        foregroundColor: scheme.onSurface,
        titleTextStyle: textTheme.headlineSmall?.copyWith(color: scheme.onSurface),
        systemOverlayStyle: isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      ),
      tabBarTheme: TabBarThemeData(
        indicator: BoxDecoration(color: solid, borderRadius: BorderRadius.circular(999)),
        indicatorSize: TabBarIndicatorSize.tab,
        dividerColor: Colors.transparent,
        labelColor: scheme.onSurface,
        unselectedLabelColor: scheme.onSurfaceVariant,
        labelStyle: _body(typo).copyWith(fontSize: 13, fontWeight: FontWeight.w600),
        unselectedLabelStyle: _body(typo).copyWith(fontSize: 13, fontWeight: FontWeight.w500),
      ),
      listTileTheme: ListTileThemeData(
        shape: RoundedRectangleBorder(borderRadius: tokens.rMd),
        iconColor: scheme.onSurfaceVariant,
      ),
      dividerTheme: DividerThemeData(color: scheme.outlineVariant, thickness: 1),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: isDark ? const Color(0xF2FFE9F3) : const Color(0xF23A0F2E),
        contentTextStyle: _body(typo).copyWith(color: isDark ? const Color(0xFF2B0A20) : Colors.white),
        shape: StadiumBorder(side: BorderSide(color: Colors.white.withValues(alpha: 0.35))),
        behavior: SnackBarBehavior.floating,
        elevation: 8,
      ),
      switchTheme: SwitchThemeData(
        thumbColor: const WidgetStatePropertyAll(Colors.white),
        trackColor: WidgetStateProperty.resolveWith(
          (states) => states.contains(WidgetState.selected)
              ? (isDark ? VelvetGlass.roseDark : VelvetGlass.rose)
              : (isDark ? VelvetGlass.inkDark : VelvetGlass.inkLight).withValues(alpha: 0.14),
        ),
        trackOutlineColor: WidgetStatePropertyAll(Colors.white.withValues(alpha: isDark ? 0.18 : 0.7)),
      ),
      sliderTheme: SliderThemeData(
        activeTrackColor: isDark ? VelvetGlass.roseDark : VelvetGlass.rose,
        inactiveTrackColor: tokens.chip,
        thumbColor: isDark ? VelvetGlass.roseDark : VelvetGlass.rose,
        trackHeight: 6,
        thumbShape: const GlassSliderThumb(),
        overlayColor: (tokens.accent ?? scheme.primary).withValues(alpha: 0.12),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(color: tokens.accent, linearTrackColor: tokens.chip),
      checkboxTheme: CheckboxThemeData(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
        fillColor: WidgetStateProperty.resolveWith(
          (states) => states.contains(WidgetState.selected) ? (isDark ? VelvetGlass.roseDark : VelvetGlass.rose) : Colors.transparent,
        ),
        checkColor: WidgetStatePropertyAll(isDark ? VelvetGlass.dark.onRose : Colors.white),
      ),
      radioTheme: RadioThemeData(fillColor: WidgetStatePropertyAll(isDark ? VelvetGlass.roseDark : VelvetGlass.rose)),
      dialogTheme: DialogThemeData(
        backgroundColor: isDark ? const Color(0xFF2E1830) : Colors.white,
        shape: RoundedRectangleBorder(borderRadius: tokens.rXl),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        dragHandleColor: (isDark ? VelvetGlass.inkDark : VelvetGlass.inkLight).withValues(alpha: 0.22),
        dragHandleSize: const Size(44, 6),
        backgroundColor: isDark ? const Color(0xFF2E1830) : Colors.white,
        modalBackgroundColor: isDark ? const Color(0xFF2E1830) : Colors.white,
        modalBarrierColor: Colors.black.withValues(alpha: 0.35),
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))),
      ),
      tooltipTheme: TooltipThemeData(
        decoration: ShapeDecoration(
          color: isDark ? const Color(0xF2FFE9F3) : const Color(0xF23A0F2E),
          shape: StadiumBorder(side: BorderSide(color: Colors.white.withValues(alpha: 0.35))),
        ),
        textStyle: _body(typo).copyWith(fontSize: 12, color: isDark ? const Color(0xFF2B0A20) : Colors.white),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: isDark ? const Color(0xF22E1830) : const Color(0xF7FFFFFF),
        elevation: 10,
        shadowColor: (isDark ? Colors.black : VelvetGlass.rose).withValues(alpha: 0.35),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: Colors.white.withValues(alpha: isDark ? 0.14 : 0.9)),
        ),
      ),
    );
  }
}
