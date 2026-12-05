import 'package:flutter/painting.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/settings/contrast.dart';

void main() {
  test('black on white is 21:1', () {
    expect(contrastRatio(const Color(0xFF000000), const Color(0xFFFFFFFF)), closeTo(21.0, 0.01));
    expect(contrastRatio(const Color(0xFFFFFFFF), const Color(0xFF000000)), closeTo(21.0, 0.01));
  });

  test('#767676 on white is the classic 4.54:1 AA boundary', () {
    expect(contrastRatio(const Color(0xFF767676), const Color(0xFFFFFFFF)), closeTo(4.54, 0.02));
    expect(wcagLevel(4.54), WcagLevel.aa);
  });

  test('translucent foreground is composited before measuring', () {
    final r = contrastRatio(const Color(0x80000000), const Color(0xFFFFFFFF));
    expect(r, lessThan(5.0));
    expect(r, greaterThan(3.5));
  });

  test('levels map to thresholds', () {
    expect(wcagLevel(2.9), WcagLevel.fail);
    expect(wcagLevel(3.0), WcagLevel.aaLarge);
    expect(wcagLevel(4.5), WcagLevel.aa);
    expect(wcagLevel(7.0), WcagLevel.aaa);
  });

  test('gradient contrast reports the worst stop', () {
    final r = contrastRatioOnGradient(const Color(0xFFFFFFFF), const [Color(0xFF000000), Color(0xFFFFFFFF)]);
    expect(r, closeTo(1.0, 0.01));
  });

  test('hex formatting', () {
    expect(colorHex(const Color(0xFF7C3AED)), '#7C3AED');
    expect(colorHex(const Color(0x807C3AED)), '#7C3AED80');
  });
}
