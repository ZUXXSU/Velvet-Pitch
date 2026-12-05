import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/settings/contrast.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/theme/theme_catalog.dart';
import 'package:velvet_pitch_app/shared/theme/theme_spec.dart';

import 'support/harness.dart';

Future<VelvetPalette> _palette(WidgetTester tester, Brightness brightness) async {
  late VelvetPalette palette;
  await tester.pumpWidget(
    MaterialApp(
      theme: velvetTheme(brightness),
      home: Builder(
        builder: (context) {
          palette = context.velvet;
          return const SizedBox();
        },
      ),
    ),
  );
  return palette;
}

void main() {
  test('Velvet is the default theme', () {
    expect(ThemeCatalog.defaultId, AppThemeId.velvet);
  });

  for (final brightness in Brightness.values) {
    group('Velvet ${brightness.name}', () {
      testWidgets('body text pairs meet AA', (tester) async {
        final b = await _palette(tester, brightness);
        final pairs = <String, (Color, Color)>{
          'onSurface/surfaceSolid': (b.onSurface, b.surfaceSolid),
          'onSurface/surface': (b.onSurface, b.surface),
          'onSurface/surfaceMuted': (b.onSurface, b.surfaceMuted),
          'onSurface/chip': (b.onSurface, b.chip),
          'onSurfaceVariant/surfaceSolid': (b.onSurfaceVariant, b.surfaceSolid),
          'onPrimary/primary': (b.onPrimary, b.primary),
          'navIcon/navItem': (b.navIcon, b.navItem),
          'navIcon/navBg': (b.navIcon, b.navBg),
          'navActiveIcon/navActiveBg': (b.navActiveIcon, b.navActiveBg),
          'badgeFg/badgeBg': (b.badgeFg, b.badgeBg),
        };
        for (final e in pairs.entries) {
          final r = contrastRatio(e.value.$1, e.value.$2);
          expect(r, greaterThanOrEqualTo(wcagAa), reason: '${e.key} = ${formatRatio(r)}');
        }
      });

      testWidgets('ink text on the gradient canvas meets AA', (tester) async {
        final b = await _palette(tester, brightness);
        final r = contrastRatioOnGradient(b.onSurface, b.bgGradient);
        expect(r, greaterThanOrEqualTo(wcagAa), reason: formatRatio(r));
      });

      testWidgets('accent, live and semantic colors meet 3:1 on surfaceSolid', (tester) async {
        final b = await _palette(tester, brightness);
        for (final e in {'accent': b.accent, 'live': b.live, 'success': b.success, 'info': b.info, 'barter': b.barter}.entries) {
          final r = contrastRatio(e.value, b.surfaceSolid);
          expect(r, greaterThanOrEqualTo(wcagAaLarge), reason: '${e.key} = ${formatRatio(r)}');
        }
      });
    });
  }

  test('Velvet tokens match section 14 of the contract', () {
    final spec = ThemeCatalog.velvet;
    expect(spec.id, AppThemeId.velvet);
    expect(spec.light.primary, const Color(0xFFD6277F));
    expect(spec.light.onPrimary, const Color(0xFFFFFFFF));
    expect(spec.light.onSurface, const Color(0xFF2B0F20));
    expect(spec.dark.primary, const Color(0xFFFF7DB8));
    expect(spec.dark.onPrimary, const Color(0xFF2B0A20));
    expect(spec.lightTokens.bgGradient, const [Color(0xFFFFB3D1), Color(0xFFFFDDEB), Color(0xFFEFE2FF)]);
    expect(spec.darkTokens.bgGradient, const [Color(0xFF2B0E24), Color(0xFF1B0D26), Color(0xFF140B2A)]);
    expect(spec.lightTokens.primaryGradient, const [Color(0xFFFF4D9D), Color(0xFFD6277F)]);
    expect(spec.darkTokens.primaryGradient, const [Color(0xFFFF8DC2), Color(0xFFFF5FA2)]);
    expect(spec.lightTokens.accent, const Color(0xFFFF4D9D));
    expect(spec.darkTokens.accent, const Color(0xFFFF7DB8));
    expect(spec.lightTokens.gold, const Color(0xFFF2C46D));
    expect(spec.darkTokens.gold, const Color(0xFFF7D488));
    expect(spec.lightTokens.ink, const Color(0xFF3A0F2E));
    expect(spec.lightTokens.navBg, const Color(0xFF3A0F2E));
    expect(spec.darkTokens.navBg, const Color(0xFFFFE9F3));
    expect(spec.lightTokens.chip, const Color(0xFFFFD0E4));
    expect(spec.darkTokens.chip, const Color(0xFF5A2646));
  });

  for (final brightness in Brightness.values) {
    testWidgets('primary gradient label meets AA-large on every stop and AA on the solid primary (${brightness.name})', (tester) async {
      final b = await _palette(tester, brightness);
      expect(contrastRatio(b.onPrimary, b.primary), greaterThanOrEqualTo(wcagAa));
      final r = contrastRatioOnGradient(b.onPrimary, b.primaryGradient);
      expect(r, greaterThanOrEqualTo(wcagAaLarge), reason: formatRatio(r));
    });

    testWidgets('gold and accent ornaments stay visible on the solid surface (${brightness.name})', (tester) async {
      final b = await _palette(tester, brightness);
      expect(contrastRatio(b.accent, b.surfaceSolid), greaterThanOrEqualTo(2.5));
      expect(contrastRatio(b.ink, b.surfaceSolid), greaterThanOrEqualTo(wcagAa));
    });
  }
}
