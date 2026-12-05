import 'package:flutter/painting.dart';

double contrastRatio(Color fg, Color bg) {
  final solidBg = bg.a < 1 ? Color.alphaBlend(bg, const Color(0xFFFFFFFF)) : bg;
  final solidFg = fg.a < 1 ? Color.alphaBlend(fg, solidBg) : fg;
  final l1 = solidFg.computeLuminance();
  final l2 = solidBg.computeLuminance();
  final lighter = l1 > l2 ? l1 : l2;
  final darker = l1 > l2 ? l2 : l1;
  return (lighter + 0.05) / (darker + 0.05);
}

double contrastRatioOnBackdrop(Color fg, Color surface, Color backdrop) {
  final solidSurface = Color.alphaBlend(surface, backdrop);
  return contrastRatio(fg, solidSurface);
}

double contrastRatioOnGradient(Color fg, List<Color> stops) {
  var worst = double.infinity;
  for (final s in stops) {
    final r = contrastRatio(fg, s);
    if (r < worst) worst = r;
  }
  return worst;
}

enum WcagLevel { fail, aaLarge, aa, aaa }

const double wcagAaLarge = 3.0;
const double wcagAa = 4.5;
const double wcagAaa = 7.0;

WcagLevel wcagLevel(double ratio) {
  if (ratio >= wcagAaa) return WcagLevel.aaa;
  if (ratio >= wcagAa) return WcagLevel.aa;
  if (ratio >= wcagAaLarge) return WcagLevel.aaLarge;
  return WcagLevel.fail;
}

String formatRatio(double ratio) => '${ratio.toStringAsFixed(2)}:1';

String colorHex(Color c) {
  String h(double v) => (v * 255).round().clamp(0, 255).toRadixString(16).padLeft(2, '0').toUpperCase();
  final rgb = '#${h(c.r)}${h(c.g)}${h(c.b)}';
  return c.a < 1 ? '$rgb${h(c.a)}' : rgb;
}
