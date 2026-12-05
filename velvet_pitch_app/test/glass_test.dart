import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/settings/contrast.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

import 'support/harness.dart';

Future<void> _pump(
  WidgetTester tester,
  Widget child, {
  bool reduce = false,
  Brightness brightness = Brightness.light,
  bool lowEnd = false,
}) {
  return tester.pumpWidget(
    MaterialApp(
      theme: velvetTheme(brightness),
      home: MediaQuery(
        data: MediaQueryData(disableAnimations: reduce, size: const Size(390, 844)),
        child: GlassScope(
          lowEndGlass: lowEnd,
          child: Scaffold(body: Center(child: child)),
        ),
      ),
    ),
  );
}

double _scaleOf(WidgetTester tester, Finder f) {
  final t = tester.widget<Transform>(find.descendant(of: f, matching: find.byType(Transform)).first);
  return t.transform.storage[0];
}

Color _over(Color fg, Color bg) => Color.alphaBlend(fg, bg);

void main() {
  group('Pressable', () {
    testWidgets('press sinks to 0.96, release springs back, tap fires once with a haptic', (tester) async {
      final haptics = <String>[];
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'HapticFeedback.vibrate') haptics.add(call.arguments as String);
        return null;
      });
      var taps = 0;
      await _pump(tester, Pressable(onTap: () => taps++, semanticLabel: 'Go', child: const SizedBox(width: 120, height: 48)));
      final f = find.byType(Pressable);
      expect(_scaleOf(tester, f), closeTo(1, 0.001));
      final g = await tester.startGesture(tester.getCenter(f));
      await tester.pump(const Duration(milliseconds: 120));
      await tester.pump(const Duration(milliseconds: 200));
      expect(_scaleOf(tester, f), closeTo(VelvetMotion.pressScale, 0.01));
      await g.up();
      await tester.pumpAndSettle();
      expect(_scaleOf(tester, f), closeTo(1, 0.001));
      expect(taps, 1);
      expect(haptics, contains('HapticFeedbackType.selectionClick'));
    });

    testWidgets('exposes button semantics with label, enabled and tap action', (tester) async {
      final handle = tester.ensureSemantics();
      var taps = 0;
      await _pump(
        tester,
        Pressable(onTap: () => taps++, semanticLabel: 'Apply now', selected: true, child: const SizedBox(width: 120, height: 48)),
      );
      final node = tester.getSemantics(find.bySemanticsLabel('Apply now'));
      expect(node.flagsCollection.isButton, isTrue);
      expect(node.flagsCollection.isEnabled, ui.Tristate.isTrue);
      expect(node.flagsCollection.isSelected, ui.Tristate.isTrue);
      tester.semantics.tap(find.semantics.byLabel('Apply now'));
      await tester.pumpAndSettle();
      expect(taps, 1);
      handle.dispose();
    });

    testWidgets('keyboard Enter activates when focused and shows a focus ring', (tester) async {
      var taps = 0;
      final node = FocusNode();
      addTearDown(node.dispose);
      await _pump(tester, Pressable(onTap: () => taps++, focusNode: node, child: const SizedBox(width: 120, height: 48)));
      FocusManager.instance.highlightStrategy = FocusHighlightStrategy.alwaysTraditional;
      node.requestFocus();
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      expect(taps, 1);
      expect(
        find.descendant(
          of: find.byType(Pressable),
          matching: find.byWidgetPredicate((w) => w is DecoratedBox && w.decoration is ShapeDecoration),
        ),
        findsWidgets,
      );
      FocusManager.instance.highlightStrategy = FocusHighlightStrategy.automatic;
    });

    testWidgets('disabled pressable ignores taps and reports disabled', (tester) async {
      final handle = tester.ensureSemantics();
      await _pump(tester, const Pressable(semanticLabel: 'Off', child: SizedBox(width: 120, height: 48)));
      await tester.tap(find.byType(Pressable), warnIfMissed: false);
      expect(tester.getSemantics(find.bySemanticsLabel('Off')).flagsCollection.isEnabled, ui.Tristate.isFalse);
      handle.dispose();
    });

    testWidgets('no Material ripple: glass buttons contain no InkWell', (tester) async {
      await _pump(
        tester,
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            GlassButton(label: 'A', onPressed: () {}),
            GlassIconButton(icon: Icons.add, onPressed: () {}),
            GlassChip(label: 'C', onTap: () {}),
          ],
        ),
      );
      expect(find.byType(InkWell), findsNothing);
    });
  });

  group('reduced motion', () {
    testWidgets('pressable uses opacity only, no scale', (tester) async {
      await _pump(tester, Pressable(onTap: () {}, child: const SizedBox(width: 120, height: 48)), reduce: true);
      final g = await tester.startGesture(tester.getCenter(find.byType(Pressable)));
      await tester.pump(const Duration(milliseconds: 20));
      await tester.pump(const Duration(milliseconds: 200));
      expect(find.descendant(of: find.byType(Pressable), matching: find.byType(Transform)), findsNothing);
      final o = tester.widget<Opacity>(find.descendant(of: find.byType(Pressable), matching: find.byType(Opacity)).first);
      expect(o.opacity, lessThan(1));
      await g.up();
      await tester.pumpAndSettle();
    });

    testWidgets('stagger has no translation and finishes within 120 ms', (tester) async {
      await _pump(tester, const StaggerIn(index: 6, child: Text('row')), reduce: true);
      await tester.pump(const Duration(milliseconds: 121));
      expect(find.descendant(of: find.byType(StaggerIn), matching: find.byType(Transform)), findsNothing);
      final o = tester.widget<Opacity>(find.descendant(of: find.byType(StaggerIn), matching: find.byType(Opacity)));
      expect(o.opacity, 1);
    });

    testWidgets('glass falls back to a solid fill with no BackdropFilter', (tester) async {
      await _pump(tester, const GlassSurface(child: SizedBox(width: 80, height: 40)), reduce: true);
      expect(find.byType(BackdropFilter), findsNothing);
    });

    testWidgets('sparkle burst does not animate', (tester) async {
      await _pump(tester, const SparkleBurst(active: false, child: Icon(Icons.favorite)), reduce: true);
      await _pump(tester, const SparkleBurst(active: true, child: Icon(Icons.favorite)), reduce: true);
      expect(tester.binding.hasScheduledFrame, isFalse);
    });
  });

  group('StaggerIn', () {
    testWidgets('fades and rises 8 px, later items start later', (tester) async {
      await _pump(tester, Column(mainAxisSize: MainAxisSize.min, children: StaggerIn.list(const [Text('a'), Text('b'), Text('c')])));
      double opacityOf(String s) => tester.widget<Opacity>(find.ancestor(of: find.text(s), matching: find.byType(Opacity)).first).opacity;
      expect(opacityOf('a'), 0);
      await tester.pump(const Duration(milliseconds: 60));
      expect(opacityOf('a'), greaterThan(opacityOf('c')));
      final dy = tester
          .widget<Transform>(find.ancestor(of: find.text('c'), matching: find.byType(Transform)).first)
          .transform
          .getTranslation()
          .y;
      expect(dy, closeTo(VelvetMotion.riseDistance, 0.5));
      await tester.pumpAndSettle();
      expect(opacityOf('c'), 1);
    });

    test('delay caps at 8 items × 40 ms', () {
      expect(VelvetMotion.staggerDelay(3), const Duration(milliseconds: 120));
      expect(VelvetMotion.staggerDelay(40), const Duration(milliseconds: 320));
    });
  });

  group('GlassSurface', () {
    testWidgets('clear glass blurs; rose and frost do not', (tester) async {
      await _pump(
        tester,
        const Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            GlassSurface(child: SizedBox(width: 80, height: 40)),
            GlassSurface(tint: GlassTint.rose, child: SizedBox(width: 80, height: 40)),
            GlassSurface(tint: GlassTint.frost, child: SizedBox(width: 80, height: 40)),
          ],
        ),
      );
      expect(find.byType(BackdropFilter), findsOneWidget);
    });

    testWidgets('lowEndGlass flag forces the solid fallback fill', (tester) async {
      await _pump(tester, const GlassSurface(child: SizedBox(width: 80, height: 40)), lowEnd: true);
      expect(find.byType(BackdropFilter), findsNothing);
      final box = tester.widget<DecoratedBox>(
        find.descendant(
          of: find.byType(GlassSurface),
          matching: find.byWidgetPredicate((w) => w is DecoratedBox && (w.decoration as ShapeDecoration).color != null),
        ),
      );
      expect((box.decoration as ShapeDecoration).color, VelvetGlass.light.fallbackFill);
    });

    testWidgets('blur sigma stays within the 20–28 token range', (tester) async {
      expect(VelvetGlass.blur, inInclusiveRange(VelvetGlass.blurMin, VelvetGlass.blurMax));
    });
  });

  group('glass contrast (AA against worst-case backdrops)', () {
    const lightBacks = [Color(0xFFFFFFFF), Color(0xFFFFB3D1), Color(0xFFFFDDEB), Color(0xFFEFE2FF)];
    const darkBacks = [Color(0xFF2B0E24), Color(0xFF1B0D26), Color(0xFF140B2A), Color(0xFF3A2040)];

    test('white label on rose glass (light)', () {
      for (final bg in lightBacks) {
        expect(
          contrastRatio(VelvetGlass.light.onRose, _over(VelvetGlass.light.roseFill, bg)),
          greaterThanOrEqualTo(4.5),
          reason: colorHex(bg),
        );
      }
      expect(contrastRatio(VelvetGlass.light.onRose, VelvetGlass.light.roseFallbackFill), greaterThanOrEqualTo(4.5));
    });

    test('plum label on rose glass (dark)', () {
      for (final bg in darkBacks) {
        expect(
          contrastRatio(VelvetGlass.dark.onRose, _over(VelvetGlass.dark.roseFill, bg)),
          greaterThanOrEqualTo(4.5),
          reason: colorHex(bg),
        );
      }
    });

    test('ink label on clear and fallback glass (light)', () {
      for (final bg in lightBacks) {
        expect(contrastRatio(VelvetGlass.light.ink, _over(VelvetGlass.light.fill, bg)), greaterThanOrEqualTo(4.5));
        expect(contrastRatio(VelvetGlass.light.ink, _over(VelvetGlass.light.fallbackFill, bg)), greaterThanOrEqualTo(4.5));
      }
    });

    test('light label on clear and fallback glass (dark)', () {
      for (final bg in darkBacks) {
        expect(contrastRatio(VelvetGlass.dark.ink, _over(VelvetGlass.dark.fill, bg)), greaterThanOrEqualTo(4.5));
        expect(contrastRatio(VelvetGlass.dark.ink, _over(VelvetGlass.dark.fallbackFill, bg)), greaterThanOrEqualTo(4.5));
      }
    });

    test('inactive segment label (ink 78%) on clear glass stays AA', () {
      for (final bg in lightBacks) {
        final fg = _over(VelvetGlass.inkLight.withValues(alpha: 0.78), _over(VelvetGlass.light.fill, bg));
        expect(contrastRatio(fg, _over(VelvetGlass.light.fill, bg)), greaterThanOrEqualTo(4.5));
      }
    });
  });

  group('performance budget', () {
    testWidgets('a long list of GlassChips uses no blur and goes idle', (tester) async {
      var builds = 0;
      await _pump(
        tester,
        SizedBox(
          height: 600,
          child: ListView.builder(
            itemCount: 300,
            itemBuilder: (_, i) => Builder(
              builder: (c) {
                builds++;
                return Align(
                  alignment: Alignment.centerLeft,
                  child: GlassChip(label: 'Chip $i', selected: i.isEven, onTap: () {}),
                );
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byType(BackdropFilter), findsNothing);
      final afterLoad = builds;
      expect(afterLoad, lessThan(40));
      for (var i = 0; i < 10; i++) {
        await tester.pump(const Duration(milliseconds: 16));
      }
      expect(builds, afterLoad);
      expect(tester.binding.hasScheduledFrame, isFalse);
      await tester.drag(find.byType(ListView), const Offset(0, -2000));
      await tester.pumpAndSettle();
      expect(builds - afterLoad, lessThan(80));
    });
  });
}
