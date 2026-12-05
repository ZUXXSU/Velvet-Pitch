import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/assets/app_images.dart';
import 'package:velvet_pitch_app/shared/theme/brand_font.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

import 'support/harness.dart';

void main() {
  test('logo colours are flat magenta, white V and yellow star', () {
    expect(VelvetBrand.logo, const Color(0xFFD6277F));
    expect(VelvetBrand.logoOn, const Color(0xFFFFFFFF));
    expect(VelvetBrand.star, const Color(0xFFFFD76A));
  });

  test('splash star pop paints with VelvetBrand.star', () {
    final src = File('lib/shared/splash/splash_painters.dart').readAsStringSync();
    expect(src, contains('..color = VelvetBrand.star;'));
  });

  test('brand font is Great Vibes, declared in pubspec and present on disk', () {
    expect(BrandFont.family, 'GreatVibes');
    final pubspec = File('pubspec.yaml').readAsStringSync();
    expect(pubspec, contains('family: GreatVibes'));
    expect(pubspec, contains('assets/fonts/GreatVibes-Regular.ttf'));
    expect(File('assets/fonts/GreatVibes-Regular.ttf').existsSync(), isTrue);
  });

  test('cursive brand font is referenced only by the logo and the brand switch', () {
    final users =
        Directory('lib')
            .listSync(recursive: true)
            .whereType<File>()
            .where((f) => f.path.endsWith('.dart'))
            .where((f) => RegExp('BrandFont|GreatVibes').hasMatch(f.readAsStringSync()))
            .map((f) => f.path)
            .toList()
          ..sort();
    expect(users, ['lib/shared/theme/brand_font.dart', 'lib/shared/widgets/velvet/ornaments.dart']);
  });

  test('app display name is Velvet Pitch on every platform', () {
    expect(File('android/app/src/main/AndroidManifest.xml').readAsStringSync(), contains('android:label="Velvet Pitch"'));
    expect(File('ios/Runner/Info.plist').readAsStringSync(), contains('<string>Velvet Pitch</string>'));
    expect(File('macos/Runner/Configs/AppInfo.xcconfig').readAsStringSync(), contains('PRODUCT_NAME = Velvet Pitch'));
    final manifest = jsonDecode(File('web/manifest.json').readAsStringSync()) as Map<String, dynamic>;
    expect(manifest['name'], 'Velvet Pitch');
    expect(manifest['short_name'], 'Velvet Pitch');
    expect(File('web/index.html').readAsStringSync(), contains('<title>Velvet Pitch</title>'));
    expect(File('android/app/build.gradle.kts').readAsStringSync(), contains('com.velvetpitch.app'));
    expect(File('ios/Runner.xcodeproj/project.pbxproj').readAsStringSync(), contains('PRODUCT_BUNDLE_IDENTIFIER = com.velvetpitch.app;'));
  });

  group('VelvetLogo', () {
    testWidgets('monogram is the icon image, wordmark spells Velvet Pitch', (tester) async {
      await pumpVelvet(tester, const VelvetLogo(size: 40));
      expect(find.text('V'), findsNothing);
      expect(find.byType(Image), findsOneWidget);
      final rich = tester.widget<Text>(find.byWidgetPredicate((w) => w is Text && w.textSpan != null));
      expect(rich.textSpan!.toPlainText(), 'Velvet Pitch');
      final spans = (rich.textSpan! as TextSpan).children!.cast<TextSpan>();
      expect(spans.every((s) => s.style!.fontFamily == BrandFont.family), isTrue);
      expect(spans[1].style!.fontSize!, greaterThan(spans[0].style!.fontSize!));
    });

    testWidgets('monogram is the supplied icon image', (tester) async {
      await pumpVelvet(tester, const VelvetMonogram(size: 64));
      final img = tester.widget<Image>(find.descendant(of: find.byType(VelvetMonogram), matching: find.byType(Image)));
      expect((img.image as AssetImage).assetName, AppImages.logoMark);
    });

    testWidgets('logo without text shows only the monogram', (tester) async {
      await pumpVelvet(tester, const VelvetLogo(showText: false));
      expect(find.byType(VelvetWordmark), findsNothing);
      expect(find.byType(VelvetMonogram), findsOneWidget);
    });

    testWidgets('wordmark is exposed to accessibility as Velvet Pitch', (tester) async {
      await pumpVelvet(tester, const VelvetWordmark());
      expect(find.bySemanticsLabel('Velvet Pitch'), findsOneWidget);
    });
  });

  group('ornaments', () {
    testWidgets('AccentTitle sets the accent word in italic accent pink', (tester) async {
      await pumpVelvet(tester, const AccentTitle(lead: 'Where creators ', accent: 'collab'));
      final text = tester.widget<Text>(find.byWidgetPredicate((w) => w is Text && w.textSpan != null));
      final spans = (text.textSpan! as TextSpan).children!.cast<TextSpan>();
      expect(spans.last.text, 'collab');
      expect(spans.last.style!.fontStyle, FontStyle.italic);
      expect(spans.last.style!.color, const Color(0xFFFF4D9D));
      expect(spans.first.style, isNull);
    });

    testWidgets('SparkleDivider shows sparkles around a heart', (tester) async {
      await pumpVelvet(tester, const SizedBox(width: 300, child: SparkleDivider()));
      expect(find.text(kSparkle), findsNWidgets(2));
      expect(find.text(kHeart), findsOneWidget);
    });

    testWidgets('PremiumRing wraps the avatar only for premium creators', (tester) async {
      await pumpVelvet(tester, const PremiumRing(size: 56, child: SizedBox(key: ValueKey('avatar'))));
      expect(find.byKey(const ValueKey('premium-ring')), findsOneWidget);
      final ring = tester.widget<Container>(find.byKey(const ValueKey('premium-ring')));
      final colors = ((ring.decoration! as BoxDecoration).gradient! as LinearGradient).colors;
      expect(colors, const [Color(0xFFFF4D9D), Color(0xFFF2C46D)]);
      await pumpVelvet(tester, const PremiumRing(size: 56, premium: false, child: SizedBox(key: ValueKey('avatar'))));
      expect(find.byKey(const ValueKey('premium-ring')), findsNothing);
      expect(find.byKey(const ValueKey('avatar')), findsOneWidget);
    });

    testWidgets('GradientScaffold paints glitter dots over the gradient canvas', (tester) async {
      await pumpVelvet(tester, const SizedBox(width: 300, height: 300, child: GradientScaffold(body: SizedBox())));
      expect(find.byType(GlitterDots), findsOneWidget);
      expect(find.byWidgetPredicate((w) => w is CustomPaint && w.painter is GlitterPainter), findsOneWidget);
    });

    test('glitter painter only repaints when its inputs change', () {
      const a = GlitterPainter(count: 10, seed: 1, colors: [Colors.white]);
      expect(a.shouldRepaint(const GlitterPainter(count: 10, seed: 1, colors: [Colors.white])), isFalse);
      expect(a.shouldRepaint(const GlitterPainter(count: 11, seed: 1, colors: [Colors.white])), isTrue);
    });

    testWidgets('filter chips are glass: rose when selected, frosted pearl otherwise', (tester) async {
      await pumpVelvet(
        tester,
        SizedBox(
          height: 52,
          width: 300,
          child: FilterPills<String>(options: const [('a', 'Alpha'), ('b', 'Beta')], isSelected: (v) => v == 'a', onTap: (_) {}),
        ),
      );
      final chips = tester.widgetList<GlassChip>(find.byType(GlassChip)).toList();
      expect(chips, hasLength(2));
      GlassSurface surf(String label) =>
          tester.widget<GlassSurface>(find.ancestor(of: find.text(label), matching: find.byType(GlassSurface)).first);
      expect(surf('Alpha').tint, GlassTint.rose);
      expect(surf('Beta').tint, GlassTint.frost);
      expect(surf('Beta').blur, isFalse);
    });
  });
}
