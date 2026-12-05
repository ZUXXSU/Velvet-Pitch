import 'package:flutter/material.dart';

import '../../assets/app_images.dart';
import '../../theme/velvet_tokens.dart';
import 'glass/pressable.dart';
import 'velvet_image.dart';
import 'ornaments.dart';
import 'pills.dart';

class AvatarListTile extends StatelessWidget {
  final String? avatarUrl;
  final String? fallbackAsset;
  final Widget? leading;
  final String title;
  final String? subtitle;
  final String? time;
  final int? count;
  final bool? online;
  final Widget? trailing;
  final Widget? titleTrailing;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final double avatarSize;
  final EdgeInsetsGeometry padding;
  final bool emphasize;
  final bool premium;

  const AvatarListTile({
    super.key,
    this.avatarUrl,
    this.fallbackAsset,
    this.leading,
    required this.title,
    this.subtitle,
    this.time,
    this.count,
    this.online,
    this.trailing,
    this.titleTrailing,
    this.onTap,
    this.onLongPress,
    this.avatarSize = 56,
    this.padding = const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    this.emphasize = false,
    this.premium = false,
  });

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final avatarCore =
        leading ??
        VelvetImage(
          url: avatarUrl,
          fallback: fallbackAsset ?? AppImages.avatarCreatorDefault,
          width: avatarSize,
          height: avatarSize,
          alignment: Alignment.topCenter,
          borderRadius: BorderRadius.circular(avatarSize),
        );
    final avatar = premium ? PremiumRing(size: avatarSize, child: avatarCore) : avatarCore;
    return Pressable(
      onTap: onTap,
      onLongPress: onLongPress,
      borderRadius: BorderRadius.circular(24),
      pressScale: 0.98,
      tilt: false,
      child: Padding(
        padding: padding,
        child: Row(
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                avatar,
                if (online != null)
                  Positioned(
                    right: 1,
                    bottom: 1,
                    child: Container(
                      width: 14,
                      height: 14,
                      decoration: BoxDecoration(
                        color: online! ? b.success : b.live,
                        shape: BoxShape.circle,
                        border: Border.all(color: b.surfaceSolid, width: 2),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: tt.titleLarge?.copyWith(fontSize: 16, fontWeight: emphasize ? FontWeight.w700 : FontWeight.w600),
                        ),
                      ),
                      if (titleTrailing != null) ...[const SizedBox(width: 6), titleTrailing!],
                    ],
                  ),
                  if (subtitle != null) ...[
                    const SizedBox(height: 2),
                    Text(
                      subtitle!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant, fontSize: 13),
                    ),
                  ],
                ],
              ),
            ),
            if (trailing != null)
              Flexible(
                child: Padding(padding: const EdgeInsets.only(left: 8), child: trailing!),
              )
            else if (time != null || count != null)
              Padding(
                padding: const EdgeInsets.only(left: 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (time != null) Text(time!, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    if (count != null && count! > 0) ...[const SizedBox(height: 6), CountBadge(count: count!)],
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
