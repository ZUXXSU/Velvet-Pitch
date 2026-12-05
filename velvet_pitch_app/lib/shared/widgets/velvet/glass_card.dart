import 'package:flutter/material.dart';

import '../../theme/velvet_glass.dart';
import '../../theme/velvet_tokens.dart';
import 'glass/motion.dart';
import 'glass/pressable.dart';

class GlassCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry? margin;
  final double radius;
  final VoidCallback? onTap;
  final Color? color;
  final bool blur;
  final bool shadow;

  const GlassCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(20),
    this.margin,
    this.radius = 28,
    this.onTap,
    this.color,
    this.blur = true,
    this.shadow = true,
  });

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final br = BorderRadius.circular(radius);
    final dark = Theme.of(context).brightness == Brightness.dark;
    Widget content = Container(
      decoration: BoxDecoration(
        color: color ?? VelvetGlass.cardSurface(context),
        borderRadius: br,
        border: Border.all(color: dark ? const Color(0x14FFFFFF) : const Color(0x0F2B0F20)),
        boxShadow: shadow ? b.shadow : null,
      ),
      child: Padding(padding: padding, child: child),
    );
    if (onTap != null) {
      content = Pressable(onTap: onTap, borderRadius: br, pressScale: 0.98, tilt: false, child: content);
    }
    content = AutoStagger(child: content);
    return margin == null ? content : Padding(padding: margin!, child: content);
  }
}
