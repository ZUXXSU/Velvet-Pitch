import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../theme/velvet_tokens.dart';
import 'glass/glass.dart';
import '../../theme/velvet_glass.dart';

class SegmentedPills<T> extends StatelessWidget {
  final List<(T, String)> segments;
  final T value;
  final ValueChanged<T> onChanged;
  final Map<T, int>? counts;
  final bool expand;

  const SegmentedPills({super.key, required this.segments, required this.value, required this.onChanged, this.counts, this.expand = true});

  @override
  Widget build(BuildContext context) => GlassSegmented<T>(
    segments: segments,
    value: value,
    onChanged: onChanged,
    expand: expand,
    trailingBuilder: counts == null
        ? null
        : (v, active) {
            final c = counts![v];
            if (c == null || c <= 0) return const SizedBox.shrink();
            return Padding(
              padding: const EdgeInsets.only(left: 6),
              child: CountBadge(count: c, size: 18),
            );
          },
  );
}

class FilterPills<T> extends StatelessWidget {
  final List<(T, String)> options;
  final bool Function(T) isSelected;
  final ValueChanged<T> onTap;
  final VoidCallback? onAdd;
  final IconData addIcon;
  final EdgeInsetsGeometry padding;

  const FilterPills({
    super.key,
    required this.options,
    required this.isSelected,
    required this.onTap,
    this.onAdd,
    this.addIcon = LucideIcons.plus,
    this.padding = const EdgeInsets.symmetric(horizontal: 20),
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 52,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: padding.add(const EdgeInsets.symmetric(vertical: 4)),
        clipBehavior: Clip.none,
        children: [
          for (var i = 0; i < options.length; i++)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: StaggerIn(
                index: i,
                child: GlassChip(label: options[i].$2, selected: isSelected(options[i].$1), onTap: () => onTap(options[i].$1)),
              ),
            ),
          if (onAdd != null) GlassIconButton(icon: addIcon, onPressed: onAdd, size: 44, iconSize: 18, blur: false, tooltip: 'Add'),
        ],
      ),
    );
  }
}

class CountBadge extends StatelessWidget {
  final int count;
  final double size;
  const CountBadge({super.key, required this.count, this.size = 20});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final text = count > 99 ? '99+' : '$count';
    return TweenAnimationBuilder<double>(
      key: ValueKey(count),
      tween: Tween(begin: VelvetMotion.reduce(context) ? 1 : 0.6, end: 1),
      duration: VelvetMotion.enterLarge,
      curve: VelvetCurves.springBouncy,
      builder: (context, t, child) => Transform.scale(scale: t, child: child),
      child: Container(
        constraints: BoxConstraints(minWidth: size, minHeight: size),
        padding: EdgeInsets.symmetric(horizontal: text.length > 1 ? 5 : 0),
        decoration: BoxDecoration(
          color: b.badgeBg,
          borderRadius: BorderRadius.circular(size),
          border: Border.all(color: Colors.white.withValues(alpha: 0.7), width: 1),
          boxShadow: [BoxShadow(color: b.badgeBg.withValues(alpha: 0.35), blurRadius: 6, offset: const Offset(0, 2))],
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color.alphaBlend(Colors.white.withValues(alpha: 0.25), b.badgeBg), b.badgeBg],
          ),
        ),
        alignment: Alignment.center,
        child: Text(
          text,
          style: TextStyle(color: b.badgeFg, fontSize: size * 0.55, fontWeight: FontWeight.w700, height: 1),
        ),
      ),
    );
  }
}

class LivePill extends StatelessWidget {
  final String label;
  const LivePill({super.key, this.label = 'Live'});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return GlassSurface(
      tint: GlassTint.frost,
      fill: b.live,
      blur: false,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const _LiveDot(),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

class StatPill extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool onMedia;
  final Color? color;
  const StatPill({super.key, required this.icon, required this.label, this.onMedia = false, this.color});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final dark = Theme.of(context).brightness == Brightness.dark;
    return GlassSurface(
      tint: GlassTint.frost,
      fill: onMedia
          ? (dark ? const Color(0xE62E1830) : const Color(0xE6FFFFFF))
          : (dark ? const Color(0xFF4A2848) : const Color(0xFFFFEAF3)),
      blur: false,
      shadow: onMedia,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          EmbossedIcon(icon, size: 14, color: color ?? b.onSurface),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: b.onSurface,
                fontSize: 12,
                fontWeight: FontWeight.w600,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _LiveDot extends StatefulWidget {
  const _LiveDot();

  @override
  State<_LiveDot> createState() => _LiveDotState();
}

class _LiveDotState extends State<_LiveDot> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (VelvetMotion.reduce(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    width: 10,
    height: 10,
    child: RepaintBoundary(
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, _) => Stack(
          alignment: Alignment.center,
          children: [
            Container(
              width: 6 + 4 * _c.value,
              height: 6 + 4 * _c.value,
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.5 * (1 - _c.value)),
                shape: BoxShape.circle,
              ),
            ),
            Container(
              width: 6,
              height: 6,
              decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
            ),
          ],
        ),
      ),
    ),
  );
}
