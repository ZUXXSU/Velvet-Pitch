import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../../theme/velvet_glass.dart';
import 'glass/motion.dart';

class VelvetImage extends StatelessWidget {
  final String? url;
  final String fallback;
  final BoxFit fit;
  final double? width;
  final double? height;
  final BorderRadius? borderRadius;
  final Alignment alignment;
  final String? semanticLabel;

  const VelvetImage({
    super.key,
    required this.url,
    required this.fallback,
    this.fit = BoxFit.cover,
    this.width,
    this.height,
    this.borderRadius,
    this.alignment = Alignment.center,
    this.semanticLabel,
  });

  bool get _isAsset => url != null && url!.startsWith('assets/');

  @override
  Widget build(BuildContext context) {
    final dpr = MediaQuery.maybeDevicePixelRatioOf(context) ?? 2.0;
    final cacheW = width != null && width!.isFinite ? (width! * dpr).round() : null;
    final cacheH = cacheW == null && height != null && height!.isFinite ? (height! * dpr).round() : null;
    final raw = (url == null || url!.isEmpty)
        ? _asset(context, fallback)
        : _isAsset
        ? _asset(context, url!)
        : CachedNetworkImage(
            imageUrl: url!,
            fit: fit,
            width: width,
            height: height,
            alignment: alignment,
            memCacheWidth: cacheW,
            memCacheHeight: cacheH,
            fadeInDuration: VelvetMotion.reduce(context) ? VelvetMotion.reduced : VelvetMotion.enterLarge,
            fadeInCurve: VelvetMotion.enter,
            placeholder: (c, _) => _placeholder(c),
            errorWidget: (c, _, __) => _asset(c, fallback),
          );
    final img = semanticLabel == null ? ExcludeSemantics(child: raw) : Semantics(image: true, label: semanticLabel, child: raw);
    if (borderRadius == null) return img;
    return ClipRRect(borderRadius: borderRadius!, child: img);
  }

  Widget _asset(BuildContext context, String path) => Image.asset(
    path,
    fit: fit,
    width: width,
    height: height,
    alignment: alignment,
    frameBuilder: BlurUpImage.frameBuilder,
    errorBuilder: (c, _, __) => _placeholder(c),
  );

  Widget _placeholder(BuildContext context) {
    return ShimmerSkeleton(width: width, height: height ?? double.infinity, borderRadius: BorderRadius.zero);
  }
}
