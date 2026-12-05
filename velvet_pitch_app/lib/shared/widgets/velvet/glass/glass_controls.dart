import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../theme/velvet_glass.dart';
import 'glass_surface.dart';
import 'pressable.dart';

class GlassSwitch extends StatelessWidget {
  final bool value;
  final ValueChanged<bool>? onChanged;
  final String? semanticLabel;
  const GlassSwitch({super.key, required this.value, this.onChanged, this.semanticLabel});

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    final reduce = VelvetMotion.reduce(context);
    final enabled = onChanged != null;
    return Semantics(
      toggled: value,
      enabled: enabled,
      label: semanticLabel,
      child: Pressable(
        onTap: enabled ? () => onChanged!(!value) : null,
        glint: false,
        pressScale: 0.94,
        excludeSemantics: true,
        child: Opacity(
          opacity: enabled ? 1 : 0.5,
          child: SizedBox(
            width: 56,
            height: 34,
            child: Stack(
              children: [
                Positioned.fill(
                  child: AnimatedSwitcher(
                    duration: reduce ? VelvetMotion.reduced : VelvetMotion.hover,
                    child: GlassSurface(
                      key: ValueKey(value),
                      tint: value ? GlassTint.rose : GlassTint.frost,
                      fill: value ? null : g.ink.withValues(alpha: 0.14),
                      blur: false,
                      shadow: false,
                      child: const SizedBox.expand(),
                    ),
                  ),
                ),
                AnimatedAlign(
                  duration: reduce ? Duration.zero : VelvetMotion.enterLarge,
                  curve: VelvetCurves.springBouncy,
                  alignment: value ? Alignment.centerRight : Alignment.centerLeft,
                  child: const Padding(
                    padding: EdgeInsets.all(3),
                    child: SizedBox(
                      width: 28,
                      height: 28,
                      child: GlassSurface(circle: true, tint: GlassTint.frost, fill: Colors.white, blur: false, child: SizedBox.expand()),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class GlassSwitchTile extends StatelessWidget {
  final bool value;
  final ValueChanged<bool>? onChanged;
  final Widget? title;
  final Widget? subtitle;
  final Widget? secondary;
  final EdgeInsetsGeometry? contentPadding;

  const GlassSwitchTile({super.key, required this.value, this.onChanged, this.title, this.subtitle, this.secondary, this.contentPadding});

  @override
  Widget build(BuildContext context) => ListTile(
    contentPadding: contentPadding,
    leading: secondary,
    title: title,
    subtitle: subtitle,
    onTap: onChanged == null ? null : () => onChanged!(!value),
    trailing: GlassSwitch(value: value, onChanged: onChanged),
  );
}

class GlassCheckbox extends StatelessWidget {
  final bool value;
  final ValueChanged<bool?>? onChanged;
  final double size;
  final String? semanticLabel;
  const GlassCheckbox({super.key, required this.value, this.onChanged, this.size = 24, this.semanticLabel});

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    return Semantics(
      checked: value,
      label: semanticLabel,
      child: Pressable(
        onTap: onChanged == null ? null : () => onChanged!(!value),
        borderRadius: BorderRadius.circular(8),
        glint: false,
        pressScale: 0.9,
        excludeSemantics: true,
        child: SizedBox(
          width: size,
          height: size,
          child: GlassSurface(
            borderRadius: BorderRadius.circular(8),
            tint: value ? GlassTint.rose : GlassTint.frost,
            fill: value ? null : Colors.white.withValues(alpha: Theme.of(context).brightness == Brightness.dark ? 0.12 : 0.9),
            blur: false,
            shadow: value,
            child: TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: value ? 1 : 0),
              duration: VelvetMotion.reduce(context) ? Duration.zero : const Duration(milliseconds: 260),
              curve: VelvetMotion.enter,
              builder: (context, t, _) => CustomPaint(painter: _TickPainter(t, g.onRose)),
            ),
          ),
        ),
      ),
    );
  }
}

class _TickPainter extends CustomPainter {
  final double t;
  final Color color;
  _TickPainter(this.t, this.color);

  @override
  void paint(Canvas canvas, Size size) {
    if (t <= 0) return;
    final w = size.width;
    final path = Path()
      ..moveTo(w * 0.26, w * 0.52)
      ..lineTo(w * 0.43, w * 0.68)
      ..lineTo(w * 0.75, w * 0.34);
    final m = path.computeMetrics().first;
    canvas.drawPath(
      m.extractPath(0, m.length * t),
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.4
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_TickPainter old) => old.t != t || old.color != color;
}

class GlassRadio extends StatelessWidget {
  final bool selected;
  final VoidCallback? onTap;
  final String? semanticLabel;
  const GlassRadio({super.key, required this.selected, this.onTap, this.semanticLabel});

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    return Semantics(
      inMutuallyExclusiveGroup: true,
      checked: selected,
      label: semanticLabel,
      child: Pressable(
        onTap: onTap,
        circle: true,
        glint: false,
        pressScale: 0.9,
        excludeSemantics: true,
        child: SizedBox(
          width: 24,
          height: 24,
          child: GlassSurface(
            circle: true,
            tint: GlassTint.frost,
            fill: selected ? g.roseFallbackFill : Colors.white.withValues(alpha: 0.9),
            blur: false,
            shadow: false,
            child: Center(
              child: AnimatedScale(
                scale: selected ? 1 : 0,
                duration: VelvetMotion.enterLarge,
                curve: VelvetCurves.springBouncy,
                child: Container(
                  width: 9,
                  height: 9,
                  decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class GlassSliderThumb extends SliderComponentShape {
  final double radius;
  const GlassSliderThumb({this.radius = 13});

  @override
  Size getPreferredSize(bool isEnabled, bool isDiscrete) => Size.fromRadius(radius);

  @override
  void paint(
    PaintingContext context,
    Offset center, {
    required Animation<double> activationAnimation,
    required Animation<double> enableAnimation,
    required bool isDiscrete,
    required TextPainter labelPainter,
    required RenderBox parentBox,
    required SliderThemeData sliderTheme,
    required TextDirection textDirection,
    required double value,
    required double textScaleFactor,
    required Size sizeWithOverflow,
  }) {
    final canvas = context.canvas;
    final r = radius * (1 + 0.12 * activationAnimation.value);
    final rose = sliderTheme.thumbColor ?? VelvetGlass.rose;
    canvas.drawShadow(Path()..addOval(Rect.fromCircle(center: center + const Offset(0, 1), radius: r)), rose, 4, false);
    canvas.drawCircle(center, r, Paint()..color = Colors.white);
    final rect = Rect.fromCircle(center: center, radius: r);
    canvas.drawCircle(
      center,
      r,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Colors.white, rose.withValues(alpha: 0.16)],
        ).createShader(rect),
    );
    canvas.drawCircle(
      center,
      r - 0.5,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..color = rose.withValues(alpha: 0.35),
    );
    canvas.drawCircle(center, r * 0.32, Paint()..color = rose);
  }
}

class GlassBadge extends StatelessWidget {
  final String label;
  final IconData? icon;
  final Color? color;
  final bool rose;
  const GlassBadge({super.key, required this.label, this.icon, this.color, this.rose = false});

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    final fg = rose ? g.onRose : (color ?? g.ink);
    return GlassSurface(
      tint: rose ? GlassTint.rose : GlassTint.frost,
      blur: false,
      shadow: false,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[EmbossedIcon(icon!, size: 13, color: fg), const SizedBox(width: 5)],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: rose ? g.onRose : g.ink, fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

void showGlassToast(BuildContext context, String message, {IconData? icon, bool error = false, SnackBarAction? action}) {
  final m = ScaffoldMessenger.maybeOf(context);
  if (m == null) return;
  m.hideCurrentSnackBar();
  m.showSnackBar(
    SnackBar(
      backgroundColor: Colors.transparent,
      elevation: 0,
      padding: EdgeInsets.zero,
      behavior: SnackBarBehavior.floating,
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 110),
      action: action,
      content: _GlassToast(message: message, icon: icon ?? (error ? LucideIcons.circleAlert : LucideIcons.sparkles), error: error),
    ),
  );
}

class _GlassToast extends StatelessWidget {
  final String message;
  final IconData icon;
  final bool error;
  const _GlassToast({required this.message, required this.icon, required this.error});

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final fill = dark ? const Color(0xF2FFE9F3) : const Color(0xF23A0F2E);
    final fg = dark ? const Color(0xFF2B0A20) : Colors.white;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: VelvetMotion.reduce(context) ? VelvetMotion.reduced : VelvetMotion.enterLarge,
      curve: VelvetMotion.enter,
      builder: (context, t, child) => Opacity(
        opacity: t,
        child: Transform.translate(offset: Offset(0, VelvetMotion.reduce(context) ? 0 : 16 * (1 - t)), child: child),
      ),
      child: GlassSurface(
        tint: GlassTint.frost,
        fill: fill,
        blur: false,
        borderRadius: BorderRadius.circular(24),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            EmbossedIcon(icon, size: 18, color: error ? const Color(0xFFFF6B86) : (dark ? VelvetGlass.rose : const Color(0xFFFF8DC2))),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                message,
                style: TextStyle(color: fg, fontSize: 14, fontWeight: FontWeight.w500),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class GlassSheetHandle extends StatelessWidget {
  const GlassSheetHandle({super.key});

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.only(top: 10, bottom: 6),
      child: SizedBox(
        width: 44,
        height: 6,
        child: GlassSurface(
          tint: GlassTint.frost,
          fill: VelvetGlass.of(context).ink.withValues(alpha: 0.22),
          blur: false,
          shadow: false,
          child: const SizedBox.expand(),
        ),
      ),
    ),
  );
}

Future<T?> showGlassSheet<T>(BuildContext context, {required WidgetBuilder builder, bool isScrollControlled = true}) {
  final dark = Theme.of(context).brightness == Brightness.dark;
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: isScrollControlled,
    useSafeArea: true,
    backgroundColor: dark ? const Color(0xFF2E1830) : Colors.white,
    barrierColor: Colors.black.withValues(alpha: 0.35),
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))),
    sheetAnimationStyle: AnimationStyle(
      duration: VelvetMotion.reduce(context) ? VelvetMotion.reduced : VelvetMotion.page,
      curve: VelvetMotion.reduce(context) ? Curves.linear : VelvetCurves.spring,
      reverseDuration: VelvetMotion.enterSmall,
    ),
    builder: (c) => Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const GlassSheetHandle(),
        Flexible(child: builder(c)),
      ],
    ),
  );
}

class GlassRefresh extends StatefulWidget {
  final Future<void> Function() onRefresh;
  final Widget child;
  final double edgeOffset;
  final double displacement;
  const GlassRefresh({super.key, required this.onRefresh, required this.child, this.edgeOffset = 0, this.displacement = 40});

  @override
  State<GlassRefresh> createState() => _GlassRefreshState();
}

class _GlassRefreshState extends State<GlassRefresh> with SingleTickerProviderStateMixin {
  late final AnimationController _twinkle = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));

  @override
  void dispose() {
    _twinkle.dispose();
    super.dispose();
  }

  Future<void> _run() async {
    HapticFeedback.lightImpact();
    if (!VelvetMotion.reduce(context)) _twinkle.repeat();
    try {
      await widget.onRefresh();
    } finally {
      if (mounted) {
        _twinkle.stop();
        _twinkle.value = 0;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        RefreshIndicator(
          onRefresh: _run,
          edgeOffset: widget.edgeOffset,
          displacement: widget.displacement,
          color: Colors.transparent,
          backgroundColor: Colors.transparent,
          elevation: 0,
          strokeWidth: 0.01,
          child: widget.child,
        ),
        Positioned(
          top: widget.edgeOffset + 12,
          left: 0,
          right: 0,
          child: IgnorePointer(
            child: AnimatedBuilder(
              animation: _twinkle,
              builder: (context, _) {
                if (!_twinkle.isAnimating) return const SizedBox.shrink();
                final t = _twinkle.value;
                final s = 0.75 + 0.35 * math.sin(t * math.pi);
                return Center(
                  child: SizedBox(
                    width: 44,
                    height: 44,
                    child: GlassSurface(
                      circle: true,
                      tint: GlassTint.frost,
                      blur: false,
                      child: Center(
                        child: Transform.rotate(
                          angle: t * math.pi / 2,
                          child: Transform.scale(
                            scale: s,
                            child: const Text('✦', style: TextStyle(fontSize: 22, color: Color(0xFFF2C46D), height: 1)),
                          ),
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class GlassFab extends StatefulWidget {
  final IconData icon;
  final VoidCallback onPressed;
  final String tooltip;
  final bool open;
  const GlassFab({super.key, required this.icon, required this.onPressed, required this.tooltip, this.open = false});

  @override
  State<GlassFab> createState() => _GlassFabState();
}

class _GlassFabState extends State<GlassFab> {
  bool _spun = false;

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    final turned = widget.open || _spun;
    return Tooltip(
      message: widget.tooltip,
      child: Pressable(
        circle: true,
        semanticLabel: widget.tooltip,
        excludeSemantics: true,
        onTap: () async {
          setState(() => _spun = true);
          await Future<void>.delayed(VelvetMotion.enterSmall);
          widget.onPressed();
          if (mounted) setState(() => _spun = false);
        },
        child: SizedBox(
          width: 60,
          height: 60,
          child: GlassSurface(
            circle: true,
            tint: GlassTint.rose,
            child: Center(
              child: AnimatedRotation(
                turns: turned ? 0.125 : 0,
                duration: VelvetMotion.reduce(context) ? Duration.zero : VelvetMotion.enterLarge,
                curve: VelvetCurves.springBouncy,
                child: EmbossedIcon(widget.icon, size: 26, color: g.onRose),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class GlassAppBar extends StatelessWidget {
  final ScrollController? controller;
  final Widget child;
  final double expandedHeight;
  final double collapsedHeight;
  const GlassAppBar({super.key, required this.child, this.controller, this.expandedHeight = 76, this.collapsedHeight = 60});

  @override
  Widget build(BuildContext context) {
    final c = controller;
    if (c == null) return child;
    return AnimatedBuilder(
      animation: c,
      child: child,
      builder: (context, child) {
        final off = c.hasClients ? c.offset.clamp(0.0, 40.0) : 0.0;
        final t = off / 40;
        return Transform.scale(scale: 1 - 0.06 * t, alignment: Alignment.topCenter, child: child);
      },
    );
  }
}
