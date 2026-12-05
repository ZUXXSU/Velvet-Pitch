import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../theme/velvet_glass.dart';
import 'glass_surface.dart';
import 'motion.dart';
import 'pressable.dart';

class GlassButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final IconData? trailingIcon;
  final Widget? trailing;
  final IconData? leadingIcon;
  final bool secondary;
  final bool loading;
  final bool expand;
  final bool compact;
  final Color? background;
  final Color? foreground;
  final bool blur;

  const GlassButton({
    super.key,
    required this.label,
    this.onPressed,
    this.trailingIcon = LucideIcons.arrowUpRight,
    this.trailing,
    this.leadingIcon,
    this.secondary = false,
    this.loading = false,
    this.expand = true,
    this.compact = false,
    this.background,
    this.foreground,
    this.blur = true,
  });

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    final enabled = onPressed != null && !loading;
    final rose = !secondary && background == null;
    final fg = foreground ?? (secondary || !rose ? g.ink : g.onRose);
    final height = compact ? 48.0 : 60.0;
    final chip = compact ? 36.0 : 48.0;
    final text = Theme.of(context).textTheme.titleSmall?.copyWith(color: fg, fontWeight: FontWeight.w600);
    final chipIconColor = rose ? VelvetGlass.of(context).roseFallbackFill : g.onRose;
    final wantsChip = trailing != null || trailingIcon != null || loading;
    final face = LayoutBuilder(
      builder: (context, constraints) {
        final narrow = constraints.maxWidth < (compact ? 132 : 156);
        final hasChip = wantsChip && !narrow;
        final edge = narrow ? 12.0 : (compact ? 18.0 : 24.0);
        final Widget labelW = narrow && loading
            ? SizedBox(width: 28, height: 20, child: LoadingDots(size: 5, color: fg))
            : Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: text);
        return GlassSurface(
          key: rose ? const ValueKey('velvet-gradient-button') : null,
          tint: rose ? GlassTint.rose : GlassTint.clear,
          blur: blur,
          fill: background,
          child: SizedBox(
            height: height,
            child: Padding(
              padding: EdgeInsets.only(left: leadingIcon != null && !narrow ? 18 : edge, right: hasChip ? 6 : edge),
              child: Row(
                mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: hasChip ? MainAxisAlignment.start : MainAxisAlignment.center,
                children: [
                  if (leadingIcon != null) ...[EmbossedIcon(leadingIcon!, size: 18, color: fg), SizedBox(width: narrow ? 6 : 8)],
                  if (expand && hasChip) Expanded(child: labelW) else Flexible(child: labelW),
                  if (hasChip) ...[
                    const SizedBox(width: 12),
                    SizedBox(
                      width: chip,
                      height: chip,
                      child: GlassSurface(
                        circle: true,
                        tint: rose ? GlassTint.frost : GlassTint.rose,
                        fill: rose ? Colors.white.withValues(alpha: 0.94) : null,
                        blur: false,
                        shadow: false,
                        child: Center(
                          child: AnimatedSwitcher(
                            duration: VelvetMotion.enterSmall,
                            transitionBuilder: (c, a) => ScaleTransition(
                              scale: a,
                              child: FadeTransition(opacity: a, child: c),
                            ),
                            child: loading
                                ? SizedBox(
                                    key: const ValueKey('loading'),
                                    width: 20,
                                    height: 20,
                                    child: LoadingDots(size: 5, color: chipIconColor),
                                  )
                                : KeyedSubtree(
                                    key: const ValueKey('icon'),
                                    child: trailing ?? EmbossedIcon(trailingIcon!, size: compact ? 18 : 22, color: chipIconColor),
                                  ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    );
    return AnimatedOpacity(
      duration: VelvetMotion.hover,
      opacity: enabled || loading ? 1 : 0.45,
      child: Pressable(onTap: enabled ? onPressed : null, semanticLabel: label, excludeSemantics: true, child: face),
    );
  }
}

class GlassIconButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback? onPressed;
  final bool rose;
  final double size;
  final double iconSize;
  final String? tooltip;
  final Color? background;
  final Color? foreground;
  final bool blur;

  const GlassIconButton({
    super.key,
    required this.icon,
    this.onPressed,
    this.rose = false,
    this.size = 52,
    this.iconSize = 22,
    this.tooltip,
    this.background,
    this.foreground,
    this.blur = true,
  });

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    final fg = foreground ?? (rose ? g.onRose : g.ink);
    Widget btn = Pressable(
      onTap: onPressed,
      circle: true,
      semanticLabel: tooltip,
      excludeSemantics: true,
      child: SizedBox(
        width: size,
        height: size,
        child: GlassSurface(
          circle: true,
          tint: rose ? GlassTint.rose : GlassTint.clear,
          fill: background,
          blur: blur,
          child: Center(
            child: EmbossedIcon(icon, size: iconSize, color: fg),
          ),
        ),
      ),
    );
    if (tooltip != null) btn = Tooltip(message: tooltip!, child: btn);
    return AnimatedOpacity(duration: VelvetMotion.hover, opacity: onPressed == null ? 0.5 : 1, child: btn);
  }
}

class PopOnSelect extends StatefulWidget {
  final bool selected;
  final Widget child;
  const PopOnSelect({super.key, required this.selected, required this.child});

  @override
  State<PopOnSelect> createState() => _PopOnSelectState();
}

class _PopOnSelectState extends State<PopOnSelect> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 320));
  static final _seq = TweenSequence<double>([
    TweenSequenceItem(tween: Tween<double>(begin: 1, end: 0.9).chain(CurveTween(curve: Curves.easeOut)), weight: 25),
    TweenSequenceItem(tween: Tween<double>(begin: 0.9, end: 1.04).chain(CurveTween(curve: Curves.easeOut)), weight: 40),
    TweenSequenceItem(tween: Tween<double>(begin: 1.04, end: 1).chain(CurveTween(curve: VelvetMotion.release)), weight: 35),
  ]);

  @override
  void didUpdateWidget(PopOnSelect old) {
    super.didUpdateWidget(old);
    if (widget.selected && !old.selected && !VelvetMotion.reduce(context)) _c.forward(from: 0);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ScaleTransition(scale: _seq.animate(_c), child: widget.child);
}

class GlassChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;
  final double height;

  const GlassChip({super.key, required this.label, this.selected = false, this.onTap, this.icon, this.height = 44});

  @override
  Widget build(BuildContext context) {
    final g = VelvetGlass.of(context);
    final fg = selected ? g.onRose : g.ink;
    final style = Theme.of(context).textTheme.labelLarge?.copyWith(color: fg, fontWeight: selected ? FontWeight.w600 : FontWeight.w500);
    return PopOnSelect(
      selected: selected,
      child: Pressable(
        onTap: onTap,
        selected: selected,
        semanticLabel: label,
        excludeSemantics: true,
        child: AnimatedSwitcher(
          duration: VelvetMotion.enterSmall,
          child: GlassSurface(
            key: ValueKey(selected),
            tint: selected ? GlassTint.rose : GlassTint.frost,
            blur: false,
            child: SizedBox(
              height: height,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 18),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (icon != null) ...[EmbossedIcon(icon!, size: 16, color: fg), const SizedBox(width: 6)],
                    Flexible(
                      child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: style),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class GlassSegmented<T> extends StatefulWidget {
  final List<(T, String)> segments;
  final T value;
  final ValueChanged<T> onChanged;
  final Widget Function(T value, bool active)? trailingBuilder;
  final bool expand;

  const GlassSegmented({
    super.key,
    required this.segments,
    required this.value,
    required this.onChanged,
    this.trailingBuilder,
    this.expand = true,
  });

  @override
  State<GlassSegmented<T>> createState() => _GlassSegmentedState<T>();
}

class _GlassSegmentedState<T> extends State<GlassSegmented<T>> {
  final _rowKey = GlobalKey();
  final Map<T, GlobalKey> _keys = {};
  Rect? _thumb;

  GlobalKey _keyFor(T v) => _keys.putIfAbsent(v, GlobalKey.new);

  void _measure() {
    final row = _rowKey.currentContext?.findRenderObject() as RenderBox?;
    final seg = _keyFor(widget.value).currentContext?.findRenderObject() as RenderBox?;
    if (row == null || seg == null || !row.hasSize || !seg.hasSize) return;
    final o = seg.localToGlobal(Offset.zero, ancestor: row);
    final r = o & seg.size;
    if (r != _thumb && mounted) setState(() => _thumb = r);
  }

  @override
  Widget build(BuildContext context) {
    WidgetsBinding.instance.addPostFrameCallback((_) => _measure());
    final g = VelvetGlass.of(context);
    final tt = Theme.of(context).textTheme;
    Widget seg((T, String) s) {
      final active = s.$1 == widget.value;
      final trailing = widget.trailingBuilder?.call(s.$1, active);
      return Pressable(
        key: _keyFor(s.$1),
        onTap: () => widget.onChanged(s.$1),
        selected: active,
        semanticLabel: s.$2,
        glint: false,
        pressScale: 0.94,
        excludeSemantics: true,
        child: SizedBox(
          height: 44,
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: widget.segments.length > 3 ? 8 : 16),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: AnimatedDefaultTextStyle(
                    duration: VelvetMotion.hover,
                    style: (tt.labelLarge ?? const TextStyle()).copyWith(
                      color: active ? g.ink : g.ink.withValues(alpha: 0.78),
                      fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                    ),
                    child: Text(s.$2, maxLines: 1, softWrap: false),
                  ),
                ),
                ?trailing,
              ],
            ),
          ),
        ),
      );
    }

    final pad = widget.segments.length > 3 ? 8.0 : 16.0;
    final scaler = MediaQuery.textScalerOf(context);
    double need = 8;
    for (final s in widget.segments) {
      final tp = TextPainter(
        text: TextSpan(text: s.$2, style: (tt.labelLarge ?? const TextStyle()).copyWith(fontWeight: FontWeight.w700)),
        textDirection: TextDirection.ltr,
        textScaler: scaler,
        maxLines: 1,
      )..layout();
      need += tp.width + pad * 2 + (widget.trailingBuilder == null ? 0 : 24);
      tp.dispose();
    }
    return LayoutBuilder(
      builder: (context, box) {
        final expand = widget.expand && (!box.hasBoundedWidth || need <= box.maxWidth);
        return _build(context, seg, expand);
      },
    );
  }

  Widget _build(BuildContext context, Widget Function((T, String)) seg, bool expand) {
    final reduce = VelvetMotion.reduce(context);
    final row = Row(
      key: _rowKey,
      mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
      children: [for (final s in widget.segments) expand ? Expanded(child: seg(s)) : seg(s)],
    );
    final stack = Stack(
      children: [
        if (_thumb != null)
          AnimatedPositioned(
            duration: reduce ? Duration.zero : VelvetMotion.enterLarge,
            curve: VelvetCurves.spring,
            left: _thumb!.left,
            top: _thumb!.top,
            width: _thumb!.width,
            height: _thumb!.height,
            child: GlassSurface(
              tint: GlassTint.frost,
              blur: false,
              fill: Theme.of(context).brightness == Brightness.dark ? const Color(0xFF5A2646) : Colors.white,
              child: const SizedBox.expand(),
            ),
          ),
        row,
      ],
    );
    return GlassSurface(
      padding: const EdgeInsets.all(4),
      child: expand
          ? stack
          : SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              clipBehavior: widget.expand ? Clip.hardEdge : Clip.none,
              child: stack,
            ),
    );
  }
}
