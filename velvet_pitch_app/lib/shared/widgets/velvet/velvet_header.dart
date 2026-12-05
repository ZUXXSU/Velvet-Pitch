import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../theme/velvet_glass.dart';
import 'buttons.dart';
import 'glass/glass_controls.dart';
import 'glass/pressable.dart';
import 'header_scroll.dart';

class VelvetAction extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  final int? badgeCount;
  final bool primary;

  const VelvetAction({super.key, required this.icon, required this.label, this.onPressed, this.badgeCount, this.primary = false});

  @override
  Widget build(BuildContext context) => CircleIconButton(
    icon: icon,
    tooltip: label,
    onPressed: onPressed,
    ink: primary,
    badgeCount: badgeCount,
    size: VelvetAppBar.tap,
    iconSize: 20,
  );
}

class VelvetAppBar extends StatefulWidget implements PreferredSizeWidget {
  final String? title;
  final Widget? titleWidget;
  final Widget? leading;
  final bool? showBack;
  final VoidCallback? onBack;
  final List<Widget> actions;
  final List<VelvetAction> more;
  final PreferredSizeWidget? bottom;
  final bool centerTitle;

  const VelvetAppBar({
    super.key,
    this.title,
    this.titleWidget,
    this.leading,
    this.showBack,
    this.onBack,
    this.actions = const [],
    this.more = const [],
    this.bottom,
    this.centerTitle = false,
  });

  static const double height = 56;
  static const double tap = 44;
  static const double gap = 8;
  static const int maxVisible = 2;

  @override
  Size get preferredSize => Size.fromHeight(height + (bottom?.preferredSize.height ?? 0));

  @override
  State<VelvetAppBar> createState() => _VelvetAppBarState();
}

class _VelvetAppBarState extends State<VelvetAppBar> with SingleTickerProviderStateMixin {
  late final AnimationController _shown = AnimationController(
    vsync: this,
    value: 1,
    duration: const Duration(milliseconds: 160),
    reverseDuration: const Duration(milliseconds: 220),
  );

  @override
  void initState() {
    super.initState();
    HeaderScrollBus.latest.addListener(_onScroll);
  }

  @override
  void dispose() {
    HeaderScrollBus.latest.removeListener(_onScroll);
    _shown.dispose();
    super.dispose();
  }

  void _onScroll() {
    final n = HeaderScrollBus.latest.value;
    if (n == null || !mounted) return;
    final ctx = n.context;
    if (ctx == null || !ctx.mounted) return;
    final route = ModalRoute.of(context);
    if (route == null || ModalRoute.of(ctx) != route || !route.isCurrent) return;
    final m = n.metrics;
    if (m.pixels <= m.minScrollExtent + 4 || m.maxScrollExtent - m.minScrollExtent < 120) {
      _show();
      return;
    }
    if (n is ScrollUpdateNotification) {
      final d = n.scrollDelta ?? 0;
      if (d > 2) {
        _hide();
      } else if (d < -2) {
        _show();
      }
    } else if (n is OverscrollNotification && n.overscroll < 0) {
      _show();
    }
  }

  void _show() {
    if (_shown.status != AnimationStatus.forward && _shown.value < 1) _shown.forward();
  }

  void _hide() {
    if (_shown.status != AnimationStatus.reverse && _shown.value > 0) _shown.reverse();
  }

  void _openMore(List<VelvetAction> items) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => _MoreSheet(items: items),
    );
  }

  Widget _fit(Widget w) => SizedBox(
    height: VelvetAppBar.tap,
    child: FittedBox(fit: BoxFit.scaleDown, child: w),
  );

  @override
  Widget build(BuildContext context) {
    final title = widget.title;
    final titleWidget = widget.titleWidget;
    final leading = widget.leading;
    final showBack = widget.showBack;
    final onBack = widget.onBack;
    final bottom = widget.bottom;
    final centerTitle = widget.centerTitle;
    final tt = Theme.of(context).textTheme;
    final canPop = Navigator.of(context).canPop();
    final back = showBack ?? canPop;
    final lead =
        leading ??
        (back
            ? CircleIconButton(
                icon: LucideIcons.chevronLeft,
                tooltip: 'Back',
                size: VelvetAppBar.tap,
                iconSize: 20,
                onPressed: onBack ?? () => Navigator.of(context).maybePop(),
              )
            : null);
    final titleW =
        titleWidget ??
        (title == null
            ? const SizedBox.shrink()
            : Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: tt.titleLarge?.copyWith(fontWeight: FontWeight.w700, height: 1.2),
              ));
    final all = widget.actions.where((w) => !(w is SizedBox && w.child == null)).toList();
    final overflow = <VelvetAction>[...widget.more];
    var visible = all;
    if (all.length + (overflow.isEmpty ? 0 : 1) > VelvetAppBar.maxVisible) {
      visible = [];
      for (final w in all) {
        if (w is VelvetAction && visible.length >= VelvetAppBar.maxVisible - 1) {
          overflow.add(w);
        } else {
          visible.add(w);
        }
      }
    }
    final trailing = <Widget>[
      for (final w in visible) w is VelvetAction ? w : _fit(w),
      if (overflow.isNotEmpty)
        CircleIconButton(
          icon: LucideIcons.ellipsis,
          tooltip: 'More',
          size: VelvetAppBar.tap,
          iconSize: 20,
          badgeCount: overflow.fold<int>(0, (a, e) => a + (e.badgeCount ?? 0)),
          onPressed: () => _openMore(overflow),
        ),
    ];
    final side = trailing.length * VelvetAppBar.tap + (trailing.length - 1).clamp(0, 9) * VelvetAppBar.gap;
    return SafeArea(
      bottom: false,
      child: SizeTransition(
        sizeFactor: CurvedAnimation(parent: _shown, curve: Curves.easeOutCubic, reverseCurve: Curves.easeInCubic),
        axisAlignment: 1,
        child: FadeTransition(
          opacity: _shown,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                height: VelvetAppBar.height,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: Row(
                    children: [
                      if (lead != null) ...[
                        lead,
                        const SizedBox(width: VelvetAppBar.gap),
                      ] else if (centerTitle && trailing.isNotEmpty)
                        SizedBox(width: side),
                      Expanded(
                        child: Align(alignment: centerTitle ? Alignment.center : Alignment.centerLeft, child: titleW),
                      ),
                      if (trailing.isNotEmpty) ...[
                        const SizedBox(width: VelvetAppBar.gap),
                        for (var i = 0; i < trailing.length; i++) ...[if (i > 0) const SizedBox(width: VelvetAppBar.gap), trailing[i]],
                      ] else if (centerTitle && lead != null)
                        const SizedBox(width: VelvetAppBar.tap + VelvetAppBar.gap),
                    ],
                  ),
                ),
              ),
              if (bottom != null) bottom,
            ],
          ),
        ),
      ),
    );
  }
}

class _MoreSheet extends StatelessWidget {
  final List<VelvetAction> items;
  const _MoreSheet({required this.items});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final cs = Theme.of(context).colorScheme;
    return Container(
      decoration: BoxDecoration(
        color: VelvetGlass.cardSurface(context),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
      ),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const GlassSheetHandle(),
            const SizedBox(height: 8),
            for (final a in items)
              Pressable(
                key: ValueKey('appbar-more-${a.label}'),
                borderRadius: BorderRadius.circular(16),
                semanticLabel: a.label,
                onTap: () {
                  Navigator.of(context).pop();
                  a.onPressed?.call();
                },
                child: SizedBox(
                  height: 52,
                  child: Row(
                    children: [
                      Icon(a.icon, size: 20, color: cs.onSurface),
                      const SizedBox(width: 16),
                      Expanded(
                        child: Text(a.label, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium),
                      ),
                      if ((a.badgeCount ?? 0) > 0)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(color: cs.primary, borderRadius: BorderRadius.circular(999)),
                          child: Text('${a.badgeCount}', style: tt.labelSmall?.copyWith(color: cs.onPrimary)),
                        ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
