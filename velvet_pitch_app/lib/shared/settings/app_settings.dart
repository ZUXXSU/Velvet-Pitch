import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../theme/app_theme.dart';
import '../theme/theme_catalog.dart';
import '../theme/theme_spec.dart';

class AppSettings extends ChangeNotifier {
  static const _kThemeId = 'settings.themeId';
  static const _kThemeMode = 'settings.themeMode';
  static const _kReduceMotion = 'settings.reduceMotion';
  static const _kTextScale = 'settings.textScale';
  static const _kTypo = 'settings.typo';
  static const _kLocale = 'settings.locale';
  static const supportedLocaleCodes = ['en', 'hi', 'mr', 'ta', 'te', 'bn'];

  AppThemeId _themeId;
  ThemeMode _themeMode;
  bool _reduceMotion;
  double _textScale;
  TypoVariant _typo;
  String? _localeCode;

  final SharedPreferencesWithCache _prefs;

  AppSettings._(
    this._prefs, {
    required AppThemeId themeId,
    required ThemeMode themeMode,
    required bool reduceMotion,
    required double textScale,
    required TypoVariant typo,
  }) : _themeId = themeId,
       _themeMode = themeMode,
       _reduceMotion = reduceMotion,
       _textScale = textScale,
       _typo = typo;

  static Future<AppSettings> load() async {
    final prefs = await SharedPreferencesWithCache.create(
      cacheOptions: const SharedPreferencesWithCacheOptions(allowList: {_kThemeId, _kThemeMode, _kReduceMotion, _kTextScale, _kTypo, _kLocale}),
    );
    AppThemeId themeId = ThemeCatalog.defaultId;
    final storedThemeId = prefs.getString(_kThemeId);
    if (storedThemeId != null) {
      themeId = AppThemeId.values.firstWhere((e) => e.name == storedThemeId, orElse: () => ThemeCatalog.defaultId);
    }
    ThemeMode themeMode = ThemeMode.system;
    final storedMode = prefs.getString(_kThemeMode);
    if (storedMode != null) {
      themeMode = ThemeMode.values.firstWhere((e) => e.name == storedMode, orElse: () => ThemeMode.system);
    }
    TypoVariant typo = TypoVariant.figtree;
    final storedTypo = prefs.getString(_kTypo);
    if (storedTypo != null) {
      typo = TypoVariant.values.firstWhere((e) => e.name == storedTypo, orElse: () => TypoVariant.figtree);
    }
    return AppSettings._(
      prefs,
      themeId: themeId,
      themeMode: themeMode,
      reduceMotion: prefs.getBool(_kReduceMotion) ?? false,
      textScale: (prefs.getDouble(_kTextScale) ?? 1.0).clamp(0.85, 1.4),
      typo: typo,
    ).._localeCode = supportedLocaleCodes.contains(prefs.getString(_kLocale)) ? prefs.getString(_kLocale) : null;
  }

  AppThemeId get themeId => _themeId;
  ThemeMode get themeMode => _themeMode;
  bool get reduceMotion => _reduceMotion;
  double get textScale => _textScale;
  TypoVariant get typo => _typo;
  String? get localeCode => _localeCode;
  Locale? get locale => _localeCode == null ? null : Locale(_localeCode!);

  set localeCode(String? v) {
    if (v == _localeCode || (v != null && !supportedLocaleCodes.contains(v))) return;
    _localeCode = v;
    notifyListeners();
    if (v == null) {
      _prefs.remove(_kLocale);
    } else {
      _prefs.setString(_kLocale, v);
    }
  }

  ThemeSpec get spec => ThemeCatalog.of(_themeId);

  ThemeData get lightTheme => AppTheme.build(_themeId, Brightness.light, typo: _typo, reduceMotion: _reduceMotion);
  ThemeData get darkTheme => AppTheme.build(_themeId, Brightness.dark, typo: _typo, reduceMotion: _reduceMotion);

  set themeId(AppThemeId v) {
    if (v == _themeId) return;
    _themeId = v;
    notifyListeners();
    _prefs.setString(_kThemeId, v.name);
  }

  set themeMode(ThemeMode v) {
    if (v == _themeMode) return;
    _themeMode = v;
    notifyListeners();
    _prefs.setString(_kThemeMode, v.name);
  }

  set reduceMotion(bool v) {
    if (v == _reduceMotion) return;
    _reduceMotion = v;
    notifyListeners();
    _prefs.setBool(_kReduceMotion, v);
  }

  void setTextScalePreview(double v) {
    final clamped = v.clamp(0.85, 1.4);
    if (clamped == _textScale) return;
    _textScale = clamped;
    notifyListeners();
  }

  Future<void> commitTextScale() => _prefs.setDouble(_kTextScale, _textScale);

  set typo(TypoVariant v) {
    if (v == _typo) return;
    _typo = v;
    notifyListeners();
    _prefs.setString(_kTypo, v.name);
  }

  Future<void> resetToDefaults() async {
    _themeId = ThemeCatalog.defaultId;
    _themeMode = ThemeMode.system;
    _reduceMotion = false;
    _textScale = 1.0;
    _typo = TypoVariant.figtree;
    notifyListeners();
    await Future.wait([
      _prefs.setString(_kThemeId, _themeId.name),
      _prefs.setString(_kThemeMode, _themeMode.name),
      _prefs.setBool(_kReduceMotion, _reduceMotion),
      _prefs.setDouble(_kTextScale, _textScale),
      _prefs.setString(_kTypo, _typo.name),
    ]);
  }
}
