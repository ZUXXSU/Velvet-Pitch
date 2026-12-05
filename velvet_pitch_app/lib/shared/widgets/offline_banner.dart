import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/offline.dart';
import '../../l10n/l10n.dart';

class OfflineBanner extends StatelessWidget {
  const OfflineBanner({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<bool>(
      valueListenable: OfflineState.online,
      builder: (context, online, _) {
        final reduce = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
        return Stack(
          children: [
            child,
            Positioned(
              left: 12,
              right: 12,
              top: 0,
              child: SafeArea(
                bottom: false,
                child: AnimatedSlide(
                  offset: online ? const Offset(0, -2) : Offset.zero,
                  duration: reduce ? Duration.zero : const Duration(milliseconds: 260),
                  curve: Curves.easeOutCubic,
                  child: online ? const SizedBox.shrink() : const _Pill(),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill();

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final text = context.l10n.offlineBanner;
    return Semantics(
      liveRegion: true,
      label: text,
      child: Material(
        color: scheme.inverseSurface,
        elevation: 4,
        borderRadius: BorderRadius.circular(999),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(LucideIcons.wifiOff, size: 16, color: scheme.onInverseSurface),
              const SizedBox(width: 8),
              Flexible(
                child: ExcludeSemantics(
                  child: Text(text, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: scheme.onInverseSurface, fontSize: 13, fontWeight: FontWeight.w600)),
                ),
              ),
              ValueListenableBuilder<int>(
                valueListenable: OfflineState.queued,
                builder: (context, n, _) => n == 0
                    ? const SizedBox.shrink()
                    : Padding(
                        padding: const EdgeInsets.only(left: 8),
                        child: Text('· $n', style: TextStyle(color: scheme.onInverseSurface, fontSize: 13)),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
