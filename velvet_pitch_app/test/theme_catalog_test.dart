import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/settings/contrast.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/theme/theme_catalog.dart';

void main() {
  for (final spec in ThemeCatalog.all) {
    group('${spec.label} theme', () {
      for (final brightness in Brightness.values) {
        test('onSurface/surface passes AA (${brightness.name})', () {
          final scheme = spec.scheme(brightness);
          final ratio = contrastRatio(scheme.onSurface, scheme.surface);
          expect(ratio, greaterThanOrEqualTo(wcagAa), reason: 'onSurface/surface = ${formatRatio(ratio)} in ${brightness.name} — below AA');
        });

        test('every SemanticColor onContainer/container passes AA (${brightness.name})', () {
          final tokens = spec.tokens(brightness);
          final roles = <String, SemanticColor>{
            'success': tokens.success,
            'warning': tokens.warning,
            'danger': tokens.danger,
            'info': tokens.info,
            'barter': tokens.barter,
            'neutral': tokens.neutral,
          };
          for (final e in roles.entries) {
            final ratio = contrastRatio(e.value.onContainer, e.value.container);
            expect(
              ratio,
              greaterThanOrEqualTo(wcagAa),
              reason: '${e.key}.onContainer/container = ${formatRatio(ratio)} in ${brightness.name} — below AA',
            );
          }
        });

        test('onHero passes AA-large against every heroGradient stop (${brightness.name})', () {
          final tokens = spec.tokens(brightness);
          final ratio = contrastRatioOnGradient(tokens.onHero, tokens.heroGradient);
          expect(
            ratio,
            greaterThanOrEqualTo(wcagAaLarge),
            reason: 'onHero/heroGradient = ${formatRatio(ratio)} in ${brightness.name} — below AA-large',
          );
        });

        test('lerp against itself is a no-op and lerp(null) returns unchanged (${brightness.name})', () {
          final tokens = spec.tokens(brightness);
          final selfLerp = tokens.lerp(tokens, 0.5);
          expect(selfLerp.success.color, tokens.success.color);
          expect(tokens.lerp(null, 0.5), same(tokens));
        });
      }
    });
  }
}
