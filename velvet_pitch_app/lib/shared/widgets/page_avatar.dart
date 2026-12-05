import 'package:flutter/material.dart';

import '../../core/models/models.dart';
import '../assets/app_images.dart';

String pageInitials(String name) {
  final words = name.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty && RegExp(r'[A-Za-z0-9]').hasMatch(w)).toList();
  if (words.isEmpty) return '✦';
  if (words.length == 1) {
    final w = words.first.replaceAll(RegExp(r'[^A-Za-z0-9]'), '');
    return (w.length >= 2 ? w.substring(0, 2) : w).toUpperCase();
  }
  return (words[0].replaceAll(RegExp(r'[^A-Za-z0-9]'), '').characters.take(1).toString() +
          words[1].replaceAll(RegExp(r'[^A-Za-z0-9]'), '').characters.take(1).toString())
      .toUpperCase();
}

int stableHash(String s) {
  var h = 0x811c9dc5;
  for (final c in s.codeUnits) {
    h ^= c;
    h = (h * 0x01000193) & 0xffffffff;
  }
  return h;
}

List<Color> monogramGradient(String seed, {int? hue360}) {
  final h = stableHash(seed);
  final hue = hue360 != null ? (330 + (hue360 % 60) - 30) % 360 : (330 + (h % 60) - 30) % 360;
  final base = HSLColor.fromAHSL(1, hue.toDouble(), 0.72, 0.48);
  final light = HSLColor.fromAHSL(1, ((hue + 28) % 360).toDouble(), 0.80, 0.68);
  return [light.toColor(), base.toColor()];
}

bool isPlaceholderLogo(String? url) => url == null || url.trim().isEmpty || url.contains('ui-avatars.com');

class PageAvatar extends StatelessWidget {
  final String? url;
  final String name;
  final String? seed;
  final double radius;
  final AvatarFallback? fallback;
  final bool verified;
  final String? category;
  const PageAvatar({
    super.key,
    this.url,
    required this.name,
    this.seed,
    this.radius = 22,
    this.fallback,
    this.verified = false,
    this.category,
  });

  @override
  Widget build(BuildContext context) {
    final Widget monogram = Monogram(name: name, seed: seed ?? name, radius: radius, initials: fallback?.initials, hue: fallback?.seed);
    final Widget mono = category == null
        ? monogram
        : ClipOval(
            child: Image.asset(
              AppImages.brandDefault(category),
              width: radius * 2,
              height: radius * 2,
              fit: BoxFit.cover,
              semanticLabel: name,
              errorBuilder: (_, __, ___) => monogram,
            ),
          );
    final Widget face = isPlaceholderLogo(url)
        ? mono
        : Container(
            width: radius * 2,
            height: radius * 2,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: Colors.white,
              border: Border.all(color: Colors.white.withValues(alpha: 0.85), width: radius > 24 ? 2 : 1.5),
            ),
            child: ClipOval(
              child: Image.network(
                url!,
                width: radius * 2,
                height: radius * 2,
                fit: BoxFit.contain,
                semanticLabel: name,
                errorBuilder: (_, __, ___) => mono,
                frameBuilder: (c, child, frame, sync) => sync || frame != null ? child : mono,
              ),
            ),
          );
    if (!verified) return face;
    final badge = (radius * 0.62).clamp(12.0, 22.0);
    return SizedBox(
      width: radius * 2,
      height: radius * 2,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          face,
          Positioned(
            right: -badge * 0.12,
            bottom: -badge * 0.12,
            child: Container(
              width: badge,
              height: badge,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: const Color(0xFF3B82F6),
                border: Border.all(color: Colors.white, width: 1.5),
              ),
              child: Icon(Icons.check_rounded, size: badge * 0.7, color: Colors.white, semanticLabel: 'Verified'),
            ),
          ),
        ],
      ),
    );
  }
}

class BrandedCoverPlaceholder extends StatelessWidget {
  final String seed;
  final String title;
  final BorderRadius borderRadius;
  const BrandedCoverPlaceholder({super.key, required this.seed, required this.title, this.borderRadius = BorderRadius.zero});

  @override
  Widget build(BuildContext context) {
    final colors = monogramGradient(seed);
    return ClipRRect(
      borderRadius: borderRadius,
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [colors.first, colors.last, const Color(0xFF7A2D8C)],
          ),
        ),
        child: Stack(
          fit: StackFit.expand,
          children: [
            Positioned(right: -30, top: -30, child: _Orb(size: 160, color: Colors.white.withValues(alpha: 0.14))),
            Positioned(left: -20, bottom: -40, child: _Orb(size: 140, color: Colors.white.withValues(alpha: 0.10))),
            Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  '✦ ${pageInitials(title)} ✦',
                  style: const TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w700, letterSpacing: 2),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Orb extends StatelessWidget {
  final double size;
  final Color color;
  const _Orb({required this.size, required this.color});

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(shape: BoxShape.circle, color: color),
  );
}

class Monogram extends StatelessWidget {
  final String name;
  final String seed;
  final double radius;
  final String? initials;
  final int? hue;
  const Monogram({super.key, required this.name, required this.seed, this.radius = 22, this.initials, this.hue});

  @override
  Widget build(BuildContext context) {
    final colors = monogramGradient(seed, hue360: hue);
    return Semantics(
      label: name,
      child: Container(
        width: radius * 2,
        height: radius * 2,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: colors),
          border: Border.all(color: Colors.white.withValues(alpha: 0.85), width: radius > 24 ? 2 : 1.5),
          boxShadow: [BoxShadow(color: colors.last.withValues(alpha: 0.3), blurRadius: radius * 0.5, offset: Offset(0, radius * 0.15))],
        ),
        child: ExcludeSemantics(
          child: Text(
            (initials?.isNotEmpty ?? false) ? initials!.toUpperCase() : pageInitials(name),
            style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: radius * 0.72, letterSpacing: 0.5, height: 1),
          ),
        ),
      ),
    );
  }
}
