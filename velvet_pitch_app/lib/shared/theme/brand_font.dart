import 'package:flutter/painting.dart';

abstract final class BrandFont {
  static const String family = 'GreatVibes';

  static TextStyle style({double size = 28, Color? color, FontWeight weight = FontWeight.w400}) =>
      TextStyle(fontFamily: family, fontSize: size, fontWeight: weight, color: color, height: 1.4, letterSpacing: 0);
}
