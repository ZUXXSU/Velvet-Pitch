import 'package:flutter/material.dart';

import '../theme/velvet_glass.dart';
import '../theme/velvet_tokens.dart';

class MiniBarChart extends StatelessWidget {
  final List<(String, num)> data;
  final double height;
  final Color? color;
  const MiniBarChart({super.key, required this.data, this.height = 140, this.color});
  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tk = Theme.of(context).extension<VelvetTokens>();
    final top = color ?? tk?.accent ?? cs.primary;
    final bottom = color ?? tk?.primaryGradient?.last ?? cs.primary;
    final lavender = color == null && tk?.isVelvet == true ? cs.secondary : null;
    final maxVal = data.map((e) => e.$2).reduce((a, b) => a > b ? a : b).toDouble();
    return SizedBox(
      height: height,
      child: LayoutBuilder(
        builder: (ctx, c) {
          final barW = (c.maxWidth - (data.length - 1) * 10) / data.length;
          return Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              for (int i = 0; i < data.length; i++) ...[
                SizedBox(
                  width: barW,
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      Flexible(
                        child: _GrowBar(
                          index: i,
                          height: maxVal <= 0 ? 0 : (data[i].$2 / maxVal) * (height - MediaQuery.textScalerOf(context).scale(24)),
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: lavender == null
                                  ? [top.withValues(alpha: 0.9), bottom.withValues(alpha: 0.35)]
                                  : [top, lavender.withValues(alpha: 0.7)],
                            ),
                            borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
                          ),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        data[i].$1,
                        maxLines: 1,
                        overflow: TextOverflow.clip,
                        softWrap: false,
                        style: TextStyle(fontSize: 10, color: cs.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
                if (i != data.length - 1) const SizedBox(width: 10),
              ],
            ],
          );
        },
      ),
    );
  }
}

class _GrowBar extends StatelessWidget {
  final int index;
  final double height;
  final Decoration decoration;
  const _GrowBar({required this.index, required this.height, required this.decoration});

  @override
  Widget build(BuildContext context) {
    if (VelvetMotion.reduce(context)) return Container(height: height, decoration: decoration);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: VelvetMotion.enterLarge + VelvetMotion.staggerDelay(index) * 1.5,
      curve: Interval(
        (VelvetMotion.staggerDelay(index) * 1.5).inMilliseconds /
            (VelvetMotion.enterLarge + VelvetMotion.staggerDelay(index) * 1.5).inMilliseconds,
        1,
        curve: VelvetMotion.enter,
      ),
      builder: (context, t, _) => Container(height: height * t, decoration: decoration),
    );
  }
}
