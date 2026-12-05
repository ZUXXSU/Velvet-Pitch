import 'package:flutter/material.dart';

import '../../core/router/splash_gate.dart';
import '../settings/app_settings_scope.dart';
import '../splash/velvet_splash.dart';

class SplashScreen extends StatelessWidget {
  final bool reduceMotion;
  const SplashScreen({super.key, this.reduceMotion = false});

  @override
  Widget build(BuildContext context) {
    final settings = context.dependOnInheritedWidgetOfExactType<AppSettingsScope>()?.notifier;
    final reduce = reduceMotion || (settings?.reduceMotion ?? false);
    return Scaffold(
      body: VelvetSplashAnimation(reduceMotion: reduce ? true : null, onFinished: splashGate.finish),
    );
  }
}
