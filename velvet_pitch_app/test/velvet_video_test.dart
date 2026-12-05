import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/assets/app_images.dart';
import 'package:velvet_pitch_app/shared/assets/app_videos.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet_video.dart';

Widget _host(Widget child, {bool reduced = false, Size size = const Size(320, 480)}) {
  return MaterialApp(
    home: MediaQuery(
      data: MediaQueryData(size: size, disableAnimations: reduced),
      child: Scaffold(
        body: SizedBox(width: size.width, height: size.height, child: child),
      ),
    ),
  );
}

void main() {
  testWidgets('shows poster when the video asset is missing', (tester) async {
    await tester.pumpWidget(_host(const VelvetVideo(asset: 'assets/videos/missing.mp4', poster: AppImages.posterCreatorIntro)));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.byType(VelvetVideo), findsOneWidget);
    expect(find.byType(Image), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets('shows poster only under reduced motion', (tester) async {
    await tester.pumpWidget(_host(const VelvetVideo(asset: AppVideos.creatorIntro, poster: AppImages.posterCreatorIntro), reduced: true));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.byType(Image), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets('does not overflow in small and wide boxes and disposes cleanly', (tester) async {
    for (final size in const [Size(120, 80), Size(800, 200), Size(320, 480)]) {
      await tester.pumpWidget(
        _host(
          const VelvetVideo(asset: AppVideos.brandIntro, poster: AppImages.posterBrandIntro, loop: false),
          size: size,
        ),
      );
      await tester.pump(const Duration(milliseconds: 50));
      expect(tester.takeException(), isNull);
    }
    await tester.pumpWidget(const SizedBox.shrink());
    expect(tester.takeException(), isNull);
  });

  test('every AppVideos constant is unique and themed', () {
    expect(AppVideos.all.toSet().length, AppVideos.all.length);
    expect(AppVideos.themed(Brightness.dark, 'a', 'b'), 'b');
    expect(AppVideos.splash(Brightness.light), AppVideos.splashLogoReveal);
  });
}
