import 'package:flutter/material.dart';

import 'glass_card.dart';
import 'velvet_image.dart';

class MediaCard extends StatelessWidget {
  final String? imageUrl;
  final String fallbackAsset;
  final double aspectRatio;
  final Widget? header;
  final Widget? footer;
  final List<Widget> topLeft;
  final List<Widget> topRight;
  final List<Widget> bottomStats;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry? margin;
  final bool blur;
  final Alignment imageAlignment;

  const MediaCard({
    super.key,
    required this.imageUrl,
    required this.fallbackAsset,
    this.aspectRatio = 16 / 10,
    this.header,
    this.footer,
    this.topLeft = const [],
    this.topRight = const [],
    this.bottomStats = const [],
    this.onTap,
    this.margin,
    this.blur = false,
    this.imageAlignment = const Alignment(0, -0.3),
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      margin: margin,
      padding: const EdgeInsets.all(10),
      onTap: onTap,
      blur: blur,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          if (header != null) Padding(padding: const EdgeInsets.fromLTRB(8, 6, 8, 12), child: header!),
          ClipRRect(
            borderRadius: BorderRadius.circular(24),
            child: AspectRatio(
              aspectRatio: aspectRatio,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  VelvetImage(url: imageUrl, fallback: fallbackAsset, alignment: imageAlignment),
                  if (topLeft.isNotEmpty)
                    Positioned(
                      top: 12,
                      left: 12,
                      child: Row(mainAxisSize: MainAxisSize.min, children: _gap(topLeft)),
                    ),
                  if (topRight.isNotEmpty)
                    Positioned(
                      top: 12,
                      right: 12,
                      child: Row(mainAxisSize: MainAxisSize.min, children: _gap(topRight)),
                    ),
                  if (bottomStats.isNotEmpty)
                    Positioned(left: 12, right: 12, bottom: 12, child: Wrap(spacing: 6, runSpacing: 6, children: bottomStats)),
                ],
              ),
            ),
          ),
          if (footer != null) Padding(padding: const EdgeInsets.fromLTRB(10, 14, 10, 8), child: footer!),
        ],
      ),
    );
  }

  static List<Widget> _gap(List<Widget> ws) => [
    for (var i = 0; i < ws.length; i++) ...[if (i > 0) const SizedBox(width: 6), ws[i]],
  ];
}
