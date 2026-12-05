import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/assets/app_images.dart';
import 'package:velvet_pitch_app/shared/theme/brand_font.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';

import 'support/harness.dart';

void main() {
  for (final w in [320.0, 360.0, 390.0]) {
    for (final brightness in [Brightness.light, Brightness.dark]) {
      testWidgets('logo widgets do not overflow at width $w $brightness', (tester) async {
        tester.view.physicalSize = Size(w, 700);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        await pumpVelvet(
          tester,
          const Padding(
            padding: EdgeInsets.all(16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                VelvetLogo(size: 36),
                FittedBox(fit: BoxFit.scaleDown, child: VelvetWordmark(size: 52)),
                VelvetMonogram(size: 112),
              ],
            ),
          ),
          brightness: brightness,
        );
        await tester.pump();
        expect(tester.takeException(), isNull);
        expect(find.byType(VelvetMonogram), findsNWidgets(2));
      });
    }
  }

  testWidgets('brand font leaves room for swashes', (tester) async {
    expect(BrandFont.style().height, greaterThanOrEqualTo(1.3));
    await pumpVelvet(tester, const VelvetWordmark(size: 40));
    final padding = tester.widget<Padding>(find.descendant(of: find.byType(GradientText), matching: find.byType(Padding)).first);
    expect((padding.padding as EdgeInsets).horizontal, greaterThan(0));
  });

  for (final brightness in [Brightness.light, Brightness.dark]) {
    testWidgets('monogram renders the supplied icon at exact size $brightness', (tester) async {
      await pumpVelvet(tester, const VelvetMonogram(size: 64), brightness: brightness);
      final img = tester.widget<Image>(find.descendant(of: find.byType(VelvetMonogram), matching: find.byType(Image)));
      expect((img.image as AssetImage).assetName, brightness == Brightness.dark ? AppImages.logoMarkDark : AppImages.logoMark);
      expect(img.width, 64);
      expect(img.height, 64);
      expect(img.gaplessPlayback, isTrue);
      expect(find.descendant(of: find.byType(VelvetMonogram), matching: find.byType(FittedBox)), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }

  for (final w in [320.0, 390.0]) {
    testWidgets('avatar falls back to default asset and tops faces at width $w', (tester) async {
      tester.view.physicalSize = Size(w, 700);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await pumpVelvet(
        tester,
        const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Avatar(url: null, radius: 28),
            Avatar(url: '', radius: 20, fallbackAsset: AppImages.avatarBrandDefault),
          ],
        ),
      );
      await tester.pump();
      expect(tester.takeException(), isNull);
      final images = tester.widgetList<Image>(find.byType(Image)).toList();
      expect(images, hasLength(2));
      expect(images.every((i) => i.alignment == Alignment.topCenter && i.fit == BoxFit.cover), isTrue);
      expect((images.first.image as AssetImage).assetName, AppImages.avatarCreatorDefault);
      expect((images.last.image as AssetImage).assetName, AppImages.avatarBrandDefault);
      expect(find.byType(ClipRRect), findsNWidgets(2));
    });
  }

  testWidgets('VelvetImage with asset url and missing url uses fallback and no overflow', (tester) async {
    await pumpVelvet(
      tester,
      const SizedBox(width: 300, height: 100, child: VelvetImage(url: null, fallback: AppImages.coverCreatorDefault)),
    );
    await tester.pump();
    expect(tester.takeException(), isNull);
    expect((tester.widget<Image>(find.byType(Image)).image as AssetImage).assetName, AppImages.coverCreatorDefault);
  });

  testWidgets('premium ring pads the avatar', (tester) async {
    await pumpVelvet(tester, const PremiumRing(size: 56, child: SizedBox.expand()));
    final ring = tester.widget<Container>(find.byKey(const ValueKey('premium-ring')));
    expect(ring.padding, isNotNull);
    expect(tester.takeException(), isNull);
  });
}
