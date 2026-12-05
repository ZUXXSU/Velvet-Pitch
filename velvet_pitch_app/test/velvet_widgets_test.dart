import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'support/harness.dart';

void main() {
  group('PillButton', () {
    testWidgets('renders label and trailing icon, fires onPressed', (tester) async {
      var taps = 0;
      await pumpVelvet(
        tester,
        SizedBox(
          width: 320,
          child: PillButton(label: 'Continue', onPressed: () => taps++),
        ),
      );
      expect(find.text('Continue'), findsOneWidget);
      expect(find.byIcon(LucideIcons.arrowUpRight), findsOneWidget);
      await tester.tap(find.byType(PillButton));
      expect(taps, 1);
    });

    testWidgets('has the 60 dp pill height and a 48 dp icon chip', (tester) async {
      await pumpVelvet(
        tester,
        SizedBox(
          width: 320,
          child: PillButton(label: 'Go', onPressed: () {}),
        ),
      );
      expect(tester.getSize(find.byKey(const ValueKey('velvet-gradient-button'))).height, 60);
      final chip = tester.getSize(find.byWidgetPredicate((w) => w is GlassSurface && w.circle).first);
      expect(chip, const Size(48, 48));
    });

    testWidgets('primary is rose-tinted glass with a white label and a glow in light mode', (tester) async {
      await pumpVelvet(
        tester,
        SizedBox(
          width: 320,
          child: PillButton(label: 'Pink', onPressed: () {}),
        ),
      );
      final glass = tester.widget<GlassSurface>(find.byKey(const ValueKey('velvet-gradient-button')));
      expect(glass.tint, GlassTint.rose);
      expect(glass.shadow, isTrue);
      expect(tester.widget<Text>(find.text('Pink')).style!.color, Colors.white);
      expect(find.byType(InkWell), findsNothing);
    });

    testWidgets('primary label flips to plum ink in dark mode', (tester) async {
      await pumpVelvet(
        tester,
        SizedBox(
          width: 320,
          child: PillButton(label: 'Pink', onPressed: () {}),
        ),
        brightness: Brightness.dark,
      );
      expect(tester.widget<Text>(find.text('Pink')).style!.color, const Color(0xFF2B0A20));
    });

    testWidgets('disabled button fades out', (tester) async {
      await pumpVelvet(tester, const SizedBox(width: 320, child: PillButton(label: 'Off')));
      final op = tester.widget<AnimatedOpacity>(find.ancestor(of: find.text('Off'), matching: find.byType(AnimatedOpacity)).first);
      expect(op.opacity, lessThan(0.5));
    });

    testWidgets('disabled and loading states do not fire', (tester) async {
      var taps = 0;
      await pumpVelvet(tester, const SizedBox(width: 320, child: PillButton(label: 'Off')));
      await tester.tap(find.byType(PillButton), warnIfMissed: false);
      expect(taps, 0);

      await pumpVelvet(
        tester,
        SizedBox(
          width: 320,
          child: PillButton(label: 'Busy', loading: true, onPressed: () => taps++),
        ),
      );
      expect(find.byType(LoadingDots), findsOneWidget);
      await tester.tap(find.byType(PillButton), warnIfMissed: false);
      expect(taps, 0);
    });

    testWidgets('secondary variant is clear glass with an ink label', (tester) async {
      await pumpVelvet(
        tester,
        SizedBox(
          width: 320,
          child: PillButton(label: 'Later', secondary: true, onPressed: () {}),
        ),
      );
      final glass = tester.widget<GlassSurface>(find.ancestor(of: find.text('Later'), matching: find.byType(GlassSurface)).first);
      expect(glass.tint, GlassTint.clear);
      expect(tester.widget<Text>(find.text('Later')).style!.color, VelvetGlass.inkLight);
    });
  });

  group('FloatingPillNav', () {
    const items = [
      FloatingNavItem(icon: LucideIcons.house, label: 'Home'),
      FloatingNavItem(icon: LucideIcons.search, label: 'Discover'),
      FloatingNavItem(icon: LucideIcons.bell, label: 'Alerts', badgeCount: 3),
      FloatingNavItem(icon: LucideIcons.user, label: 'Me'),
    ];

    testWidgets('renders every item with 56 dp circles and a badge', (tester) async {
      await pumpVelvet(tester, FloatingPillNav(items: items, index: 0, onTap: (_) {}));
      for (final i in items) {
        expect(find.byIcon(i.icon), findsOneWidget);
      }
      expect(find.text('3'), findsOneWidget);
      final circle = tester.getSize(find.ancestor(of: find.byIcon(LucideIcons.house), matching: find.byType(AnimatedContainer)).first);
      expect(circle, const Size(56, 56));
    });

    testWidgets('reports taps with the item index', (tester) async {
      final tapped = <int>[];
      await pumpVelvet(tester, FloatingPillNav(items: items, index: 0, onTap: tapped.add));
      await tester.tap(find.byIcon(LucideIcons.search));
      await tester.tap(find.byIcon(LucideIcons.user));
      expect(tapped, [1, 3]);
    });

    testWidgets('active item is marked selected and uses the active circle colors', (tester) async {
      await pumpVelvet(tester, FloatingPillNav(items: items, index: 1, onTap: (_) {}));
      final node = tester.getSemantics(find.bySemanticsLabel('Discover'));
      expect(node.flagsCollection.isSelected, isNot(ui.Tristate.none));
      expect(node.flagsCollection.isSelected, ui.Tristate.isTrue);
      expect(node.flagsCollection.isButton, isTrue);
      final other = tester.getSemantics(find.bySemanticsLabel('Home'));
      expect(other.flagsCollection.isSelected, ui.Tristate.isFalse);
      final activeIcon = tester.widget<Icon>(find.byIcon(LucideIcons.search));
      final inactiveIcon = tester.widget<Icon>(find.byIcon(LucideIcons.house));
      expect(activeIcon.color, const Color(0xFFD6277F));
      expect(inactiveIcon.color, const Color(0xFFFFE9F3));
    });

    testWidgets('nav pill is 76 dp tall glass tinted with the Velvet ink', (tester) async {
      await pumpVelvet(tester, FloatingPillNav(items: items, index: 0, onTap: (_) {}));
      final pill = find.byWidgetPredicate((w) => w is GlassSurface && !w.circle).first;
      expect(tester.getSize(pill).height, 76);
      expect(tester.widget<GlassSurface>(pill).fill!.toARGB32() & 0x00FFFFFF, 0x3A0F2E);
    });
  });

  group('StatusChip', () {
    Future<void> pumpChip(WidgetTester tester, String status, {Brightness brightness = Brightness.light}) =>
        pumpVelvet(tester, StatusChip(status: status), brightness: brightness);

    SemanticColor tokenFor(WidgetTester tester, String key) {
      final t = tester.element(find.byType(StatusChip)).tokens;
      return {
        'success': t.success,
        'warning': t.warning,
        'danger': t.danger,
        'info': t.info,
        'neutral': t.neutral,
        'barter': t.barter,
      }[key]!;
    }

    testWidgets('maps known statuses to labels and semantic colors', (tester) async {
      final cases = {
        'live': ('Live', 'success'),
        'rejected': ('Rejected', 'danger'),
        'shortlisted': ('Shortlisted', 'warning'),
        'under_review': ('Under review', 'info'),
        'draft': ('Draft', 'neutral'),
        'content_submitted': ('Content submitted', 'barter'),
      };
      for (final e in cases.entries) {
        await pumpChip(tester, e.key);
        expect(find.text(e.value.$1), findsOneWidget, reason: e.key);
        final sc = tokenFor(tester, e.value.$2);
        final box = tester.widget<Container>(find.descendant(of: find.byType(StatusChip), matching: find.byType(Container)).first);
        expect((box.decoration! as BoxDecoration).color, sc.container, reason: e.key);
        final text = tester.widget<Text>(find.text(e.value.$1));
        expect(text.style!.color, sc.onContainer, reason: e.key);
      }
    });

    testWidgets('is case-insensitive and falls back to the raw label', (tester) async {
      await pumpChip(tester, 'PAID');
      expect(find.text('Paid'), findsOneWidget);
      await pumpChip(tester, 'mystery_state');
      expect(find.text('mystery_state'), findsOneWidget);
    });

    testWidgets('renders in dark mode', (tester) async {
      await pumpChip(tester, 'completed', brightness: Brightness.dark);
      expect(find.text('Completed'), findsOneWidget);
    });
  });

  group('misc Velvet pills', () {
    testWidgets('CountBadge caps at 99+', (tester) async {
      await pumpVelvet(tester, const Column(mainAxisSize: MainAxisSize.min, children: [CountBadge(count: 7), CountBadge(count: 250)]));
      expect(find.text('7'), findsOneWidget);
      expect(find.text('99+'), findsOneWidget);
    });

    testWidgets('LivePill shows its label', (tester) async {
      await pumpVelvet(tester, const LivePill());
      expect(find.text('Live'), findsOneWidget);
    });

    testWidgets('SegmentedPills switch value on tap', (tester) async {
      var value = 'a';
      await pumpVelvet(
        tester,
        StatefulBuilder(
          builder: (context, setState) {
            return SegmentedPills<String>(
              segments: const [('a', 'Alpha'), ('b', 'Beta')],
              value: value,
              onChanged: (v) => setState(() => value = v),
            );
          },
        ),
      );
      await tester.tap(find.text('Beta'));
      await tester.pump();
      expect(value, 'b');
    });
  });
}
