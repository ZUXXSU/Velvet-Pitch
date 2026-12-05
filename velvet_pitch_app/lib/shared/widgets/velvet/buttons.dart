import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'glass/glass_buttons.dart';
import 'pills.dart';

class CircleIconButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback? onPressed;
  final bool ink;
  final double size;
  final double iconSize;
  final String? tooltip;
  final int? badgeCount;
  final Color? background;
  final Color? foreground;

  const CircleIconButton({
    super.key,
    required this.icon,
    this.onPressed,
    this.ink = false,
    this.size = 52,
    this.iconSize = 22,
    this.tooltip,
    this.badgeCount,
    this.background,
    this.foreground,
  });

  @override
  Widget build(BuildContext context) {
    Widget btn = GlassIconButton(
      icon: icon,
      onPressed: onPressed,
      rose: ink,
      size: size,
      iconSize: iconSize,
      tooltip: tooltip,
      background: background,
      foreground: foreground,
    );
    if (badgeCount != null && badgeCount! > 0) {
      btn = Stack(
        clipBehavior: Clip.none,
        children: [
          btn,
          Positioned(top: -2, right: -2, child: CountBadge(count: badgeCount!)),
        ],
      );
    }
    return btn;
  }
}

class PillButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final IconData trailingIcon;

  final Widget? trailing;
  final bool secondary;
  final bool loading;
  final bool expand;
  final Color? background;
  final Color? foreground;

  const PillButton({
    super.key,
    required this.label,
    this.onPressed,
    this.trailingIcon = LucideIcons.arrowUpRight,
    this.trailing,
    this.secondary = false,
    this.loading = false,
    this.expand = true,
    this.background,
    this.foreground,
  });

  @override
  Widget build(BuildContext context) => GlassButton(
    label: label,
    onPressed: onPressed,
    trailingIcon: trailingIcon,
    trailing: trailing,
    secondary: secondary,
    loading: loading,
    expand: expand,
    background: background,
    foreground: foreground,
  );
}
