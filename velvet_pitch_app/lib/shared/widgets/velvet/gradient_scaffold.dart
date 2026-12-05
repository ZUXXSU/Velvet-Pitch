import 'package:flutter/material.dart';

import '../../theme/velvet_tokens.dart';
import 'ornaments.dart';

class VelvetBackground extends StatelessWidget {
  final Widget? child;
  const VelvetBackground({super.key, this.child});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: b.bgGradient, stops: b.bgGradientStops),
      ),
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: b.bgGlow == null
              ? null
              : RadialGradient(center: const Alignment(-0.9, -0.95), radius: 1.1, colors: [b.bgGlow!, b.bgGlow!.withValues(alpha: 0)]),
        ),
        child: Stack(fit: StackFit.expand, children: [const GlitterDots(), if (child != null) child!]),
      ),
    );
  }
}

class GradientScaffold extends StatelessWidget {
  final PreferredSizeWidget? appBar;
  final Widget? body;
  final Widget? bottomNavigationBar;
  final Widget? floatingActionButton;
  final Widget? bottomSheet;
  final bool extendBody;
  final bool extendBodyBehindAppBar;
  final bool? resizeToAvoidBottomInset;

  const GradientScaffold({
    super.key,
    this.appBar,
    this.body,
    this.bottomNavigationBar,
    this.floatingActionButton,
    this.bottomSheet,
    this.extendBody = false,
    this.extendBodyBehindAppBar = false,
    this.resizeToAvoidBottomInset,
  });

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        const Positioned.fill(child: VelvetBackground()),
        Scaffold(
          backgroundColor: Colors.transparent,
          appBar: appBar,
          body: body,
          bottomNavigationBar: bottomNavigationBar,
          floatingActionButton: floatingActionButton,
          bottomSheet: bottomSheet,
          extendBody: extendBody,
          extendBodyBehindAppBar: extendBodyBehindAppBar,
          resizeToAvoidBottomInset: resizeToAvoidBottomInset,
        ),
      ],
    );
  }
}
