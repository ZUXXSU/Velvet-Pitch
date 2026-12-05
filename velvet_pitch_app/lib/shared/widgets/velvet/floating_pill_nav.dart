import 'package:flutter/material.dart';

import '../../theme/velvet_glass.dart';
import '../../theme/velvet_tokens.dart';
import 'glass/glass.dart';
import 'pills.dart';

class FloatingNavItem {
  final IconData icon;
  final String label;
  final int? badgeCount;
  const FloatingNavItem({required this.icon, required this.label, this.badgeCount});
}

class FloatingPillNav extends StatelessWidget {
  final List<FloatingNavItem> items;
  final int index;
  final ValueChanged<int> onTap;

  const FloatingPillNav({super.key, required this.items, required this.index, required this.onTap});

  static const double reservedHeight = 76 + 16 + 8;
  static const double _item = 56;
  static const double _gap = 8;
  static const double _pad = 10;

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final reduce = VelvetMotion.reduce(context);
    final width = _pad * 2 + items.length * _item + (items.length - 1) * _gap;
    final pill = SizedBox(
      height: 76,
      width: width,
      child: GlassSurface(
        fill: GlassScope.solidOf(context) ? b.navBg : b.navBg.withValues(alpha: dark ? 0.72 : 0.78),
        child: Stack(
          children: [
            AnimatedPositioned(
              duration: reduce ? Duration.zero : VelvetMotion.enterLarge,
              curve: VelvetCurves.springBouncy,
              left: _pad + index * (_item + _gap),
              top: 10,
              width: _item,
              height: _item,
              child: GlassSurface(circle: true, tint: GlassTint.frost, fill: b.navActiveBg, blur: false, child: const SizedBox.expand()),
            ),
            Positioned.fill(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: _pad),
                child: Row(
                  children: [
                    for (var i = 0; i < items.length; i++) ...[
                      if (i > 0) const SizedBox(width: _gap),
                      _NavCircle(item: items[i], active: i == index, onTap: () => onTap(i)),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 16, top: 8),
        child: Center(
          heightFactor: 1,
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: RepaintBoundary(child: pill),
          ),
        ),
      ),
    );
  }
}

class _NavCircle extends StatelessWidget {
  final FloatingNavItem item;
  final bool active;
  final VoidCallback onTap;
  const _NavCircle({required this.item, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return Tooltip(
      message: item.label,
      child: Pressable(
        onTap: onTap,
        circle: true,
        selected: active,
        semanticLabel: item.label,
        excludeSemantics: true,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            AnimatedContainer(
              duration: VelvetMotion.hover,
              width: 56,
              height: 56,
              decoration: BoxDecoration(shape: BoxShape.circle, color: active ? Colors.transparent : b.navItem.withValues(alpha: 0.55)),
              child: Center(
                child: AnimatedScale(
                  scale: active ? 1.1 : 1,
                  duration: VelvetMotion.enterLarge,
                  curve: VelvetCurves.springBouncy,
                  child: TweenAnimationBuilder<Color?>(
                    tween: ColorTween(end: active ? b.navActiveIcon : b.navIcon),
                    duration: VelvetMotion.hover,
                    builder: (context, c, _) => EmbossedIcon(item.icon, size: 22, color: c ?? b.navIcon),
                  ),
                ),
              ),
            ),
            if ((item.badgeCount ?? 0) > 0) Positioned(top: -2, right: -2, child: CountBadge(count: item.badgeCount!, size: 18)),
          ],
        ),
      ),
    );
  }
}
