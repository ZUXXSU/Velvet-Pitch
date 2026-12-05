import 'package:flutter/material.dart';

import 'velvet_tokens.dart';

enum AppThemeId { velvet, signature, aurora, glass, cyber, pastel, mono, forest, sunset, brutal, ocean }

extension AppThemeIdX on AppThemeId {
  String get label => switch (this) {
    AppThemeId.velvet => 'Velvet Pitch',
    AppThemeId.signature => 'Signature',
    AppThemeId.aurora => 'Aurora',
    AppThemeId.glass => 'Glass',
    AppThemeId.cyber => 'Cyber',
    AppThemeId.pastel => 'Pastel',
    AppThemeId.mono => 'Mono',
    AppThemeId.forest => 'Forest',
    AppThemeId.sunset => 'Sunset',
    AppThemeId.brutal => 'Brutal',
    AppThemeId.ocean => 'Ocean',
  };
}

@immutable
class ThemeSpec {
  final AppThemeId id;
  final String tagline;
  final ColorScheme light;
  final ColorScheme dark;
  final VelvetTokens lightTokens;
  final VelvetTokens darkTokens;

  const ThemeSpec({
    required this.id,
    required this.tagline,
    required this.light,
    required this.dark,
    required this.lightTokens,
    required this.darkTokens,
  });

  String get label => id.label;

  ColorScheme scheme(Brightness b) => b == Brightness.dark ? dark : light;
  VelvetTokens tokens(Brightness b) => b == Brightness.dark ? darkTokens : lightTokens;
}
