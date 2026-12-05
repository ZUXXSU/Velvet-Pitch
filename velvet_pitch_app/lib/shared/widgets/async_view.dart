import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_exception.dart';
import '../assets/app_images.dart';
import 'common.dart';
import 'velvet/glass/motion.dart';
import '../../l10n/l10n.dart';

class AsyncView<T> extends StatelessWidget {
  final AsyncValue<T> value;
  final Widget Function(T data) builder;
  final VoidCallback? onRetry;
  final Widget? loading;

  const AsyncView({super.key, required this.value, required this.builder, this.onRetry, this.loading});

  @override
  Widget build(BuildContext context) {
    if (value.hasValue) return builder(value.requireValue);
    if (value.hasError) return ErrorView(error: value.error!, onRetry: onRetry);
    return loading ?? const LoadingView();
  }
}

class LoadingView extends StatelessWidget {
  final int count;
  const LoadingView({super.key, this.count = 3});
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
    child: Column(mainAxisSize: MainAxisSize.min, children: [for (var i = 0; i < count; i++) ShimmerSkeleton.card(height: 96)]),
  );
}

class ErrorView extends StatelessWidget {
  final Object error;
  final VoidCallback? onRetry;
  const ErrorView({super.key, required this.error, this.onRetry});

  @override
  Widget build(BuildContext context) {
    final e = ApiException.from(error);
    return EmptyState(
      icon: e.isNetwork ? LucideIcons.wifiOff : LucideIcons.alertTriangle,
      image: e.isNetwork ? AppImages.offline : AppImages.errorGeneric,
      title: e.isNetwork ? "You're offline" : 'Something went wrong',
      subtitle: e.message,
      action: onRetry == null ? null : PrimaryButton(label: context.l10n.retry, icon: LucideIcons.refreshCw, expand: false, onPressed: onRetry),
    );
  }
}
