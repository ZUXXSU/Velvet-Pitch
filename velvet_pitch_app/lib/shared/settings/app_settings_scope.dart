import 'package:flutter/material.dart';

import 'app_settings.dart';

export '../theme/velvet_tokens.dart' show VelvetTokensContext, VelvetTokens, SemanticColor;

class AppSettingsScope extends InheritedNotifier<AppSettings> {
  const AppSettingsScope({super.key, required AppSettings settings, required super.child}) : super(notifier: settings);

  static AppSettings of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppSettingsScope>();
    assert(scope != null, 'No AppSettingsScope found in context');
    return scope!.notifier!;
  }
}

extension AppSettingsContext on BuildContext {
  AppSettings get settings => AppSettingsScope.of(this);
}
