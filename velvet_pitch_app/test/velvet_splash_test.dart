import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/splash/splash_geometry.dart';
import 'package:velvet_pitch_app/shared/splash/splash_paths.dart';
import 'package:velvet_pitch_app/shared/splash/velvet_splash.dart';
import 'package:velvet_pitch_app/shared/theme/app_theme.dart';
import 'package:velvet_pitch_app/shared/theme/theme_spec.dart';

Widget _host(Widget child, {Brightness brightness = Brightness.light, Size size = const Size(390, 844)}) {
  return MediaQuery(
    data: MediaQueryData(size: size),
    child: MaterialApp(
      theme: AppTheme.build(AppThemeId.velvet, Brightness.light),
      darkTheme: AppTheme.build(AppThemeId.velvet, Brightness.dark),
      themeMode: brightness == Brightness.dark ? ThemeMode.dark : ThemeMode.light,
      home: Scaffold(body: child),
    ),
  );
}

void main() {
  group('splash geometry', () {
    test('logo and glyph paths have positive length', () {
      expect(SplashLogoAssets.vStroke.length, greaterThan(0));
      expect(SplashLogoAssets.star.getBounds().isEmpty, isFalse);
      expect(kSplashGlyphs, hasLength(11));
      final geo = SplashGeometry.build(const Size(390, 844), dark: false);
      for (final g in geo.glyphStrokes) {
        expect(g.length, greaterThan(0));
      }
      expect(geo.underlineStroke.length, greaterThan(0));
    });

    test('extracted fractions grow monotonically', () {
      final src = SplashLogoAssets.vStroke;
      var last = -1.0;
      for (final f in [0.0, 0.1, 0.3, 0.5, 0.8, 1.0]) {
        final len = src.extract(f).computeMetrics().fold<double>(0, (a, m) => a + m.length);
        expect(len, greaterThanOrEqualTo(last));
        last = len;
      }
      expect(last, closeTo(src.length, 1.0));
    });

    test('title fits within 80 percent width with padding', () {
      final geo = SplashGeometry.build(const Size(390, 844), dark: true);
      expect(geo.titleRect.width, lessThanOrEqualTo(390 * 0.801));
      expect(geo.titleRect.left, greaterThanOrEqualTo(390 * 0.06));
      for (final p in geo.glyphPaths) {
        final b = p.getBounds();
        expect(b.left, greaterThanOrEqualTo(0));
        expect(b.right, lessThanOrEqualTo(390));
      }
    });

    test('segment helper clamps and is monotonic', () {
      expect(splashSeg(0, 1, 2), 0);
      expect(splashSeg(3, 1, 2), 1);
      expect(splashSeg(1.5, 1, 2), closeTo(0.5, 1e-9));
    });
  });

  group('VelvetSplashAnimation', () {
    for (final brightness in Brightness.values) {
      testWidgets('renders fixed progress values in ${brightness.name}', (tester) async {
        for (final p in [0.0, 0.15, 0.3, 0.5, 0.7, 0.9, 1.0]) {
          await tester.pumpWidget(_host(VelvetSplashAnimation(progress: p), brightness: brightness));
          await tester.pump();
          expect(tester.takeException(), isNull);
        }
        expect(find.byType(VelvetSplashAnimation), findsOneWidget);
      });
    }

    testWidgets('tagline is visible at the end', (tester) async {
      await tester.pumpWidget(_host(const VelvetSplashAnimation(progress: 1.0)));
      await tester.pump();
      expect(find.text(kSplashTagline), findsOneWidget);
    });

    testWidgets('onFinished fires exactly once at the end', (tester) async {
      var calls = 0;
      await tester.pumpWidget(_host(VelvetSplashAnimation(onFinished: () => calls++)));
      await tester.pump(const Duration(milliseconds: 1000));
      expect(calls, 0);
      await tester.pump(const Duration(milliseconds: 3100));
      expect(calls, 1);
      await tester.pump(const Duration(seconds: 2));
      expect(calls, 1);
    });

    testWidgets('tap skips and finishes once', (tester) async {
      var calls = 0;
      await tester.pumpWidget(_host(VelvetSplashAnimation(onFinished: () => calls++)));
      await tester.pump(const Duration(milliseconds: 500));
      await tester.tap(find.byType(VelvetSplashAnimation));
      await tester.pump();
      expect(calls, 1);
      await tester.pump(const Duration(seconds: 5));
      expect(calls, 1);
    });

    testWidgets('reduced motion finishes within 600 ms', (tester) async {
      var calls = 0;
      await tester.pumpWidget(_host(VelvetSplashAnimation(reduceMotion: true, onFinished: () => calls++)));
      await tester.pump(const Duration(milliseconds: 300));
      expect(calls, 0);
      await tester.pump(const Duration(milliseconds: 350));
      expect(calls, 1);
      expect(find.text(kSplashTagline), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('autoPlay false does not run', (tester) async {
      var calls = 0;
      await tester.pumpWidget(_host(VelvetSplashAnimation(autoPlay: false, onFinished: () => calls++)));
      await tester.pump(const Duration(seconds: 5));
      expect(calls, 0);
    });

    testWidgets('small screen has no overflow', (tester) async {
      await tester.pumpWidget(_host(const VelvetSplashAnimation(progress: 1.0), size: const Size(320, 480)));
      await tester.pump();
      expect(tester.takeException(), isNull);
    });
  });
}
