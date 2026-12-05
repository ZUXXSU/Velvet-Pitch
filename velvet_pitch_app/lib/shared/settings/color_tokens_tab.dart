import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/app_theme.dart';
import 'app_settings_scope.dart';
import 'contrast.dart';

class _Token {
  final String name;
  final Color color;
  const _Token(this.name, this.color);
}

class _NumToken {
  final String name;
  final String value;
  const _NumToken(this.name, this.value);
}

class ColorTokensTab extends StatefulWidget {
  const ColorTokensTab({super.key});
  @override
  State<ColorTokensTab> createState() => _ColorTokensTabState();
}

class _ColorTokensTabState extends State<ColorTokensTab> {
  Brightness? _override;

  @override
  Widget build(BuildContext context) {
    final settings = context.settings;
    final resolved = settings.themeMode == ThemeMode.system
        ? MediaQuery.platformBrightnessOf(context)
        : (settings.themeMode == ThemeMode.dark ? Brightness.dark : Brightness.light);
    final brightness = _override ?? resolved;
    final theme = AppTheme.build(settings.themeId, brightness, typo: settings.typo);
    final cs = theme.colorScheme;
    final tokens = theme.extension<dynamic>();

    final groups = <String, List<_Token>>{
      'Primary': [
        _Token('primary', cs.primary),
        _Token('onPrimary', cs.onPrimary),
        _Token('primaryContainer', cs.primaryContainer),
        _Token('onPrimaryContainer', cs.onPrimaryContainer),
        _Token('inversePrimary', cs.inversePrimary),
      ],
      'Secondary': [
        _Token('secondary', cs.secondary),
        _Token('onSecondary', cs.onSecondary),
        _Token('secondaryContainer', cs.secondaryContainer),
        _Token('onSecondaryContainer', cs.onSecondaryContainer),
      ],
      'Tertiary': [
        _Token('tertiary', cs.tertiary),
        _Token('onTertiary', cs.onTertiary),
        _Token('tertiaryContainer', cs.tertiaryContainer),
        _Token('onTertiaryContainer', cs.onTertiaryContainer),
      ],
      'Surface': [
        _Token('surface', cs.surface),
        _Token('onSurface', cs.onSurface),
        _Token('surfaceContainerLowest', cs.surfaceContainerLowest),
        _Token('surfaceContainerLow', cs.surfaceContainerLow),
        _Token('surfaceContainer', cs.surfaceContainer),
        _Token('surfaceContainerHigh', cs.surfaceContainerHigh),
        _Token('surfaceContainerHighest', cs.surfaceContainerHighest),
        _Token('surfaceDim', cs.surfaceDim),
        _Token('surfaceBright', cs.surfaceBright),
        _Token('inverseSurface', cs.inverseSurface),
        _Token('onInverseSurface', cs.onInverseSurface),
      ],
      'Outline': [
        _Token('outline', cs.outline),
        _Token('outlineVariant', cs.outlineVariant),
        _Token('shadow', cs.shadow),
        _Token('scrim', cs.scrim),
      ],
      'Error': [
        _Token('error', cs.error),
        _Token('onError', cs.onError),
        _Token('errorContainer', cs.errorContainer),
        _Token('onErrorContainer', cs.onErrorContainer),
      ],
      'Semantic': [
        for (final e in {
          'success': tokens.success,
          'warning': tokens.warning,
          'danger': tokens.danger,
          'info': tokens.info,
          'barter': tokens.barter,
          'neutral': tokens.neutral,
        }.entries) ...[
          _Token('${e.key}.color', e.value.color),
          _Token('${e.key}.onColor', e.value.onColor),
          _Token('${e.key}.container', e.value.container),
          _Token('${e.key}.onContainer', e.value.onContainer),
        ],
      ],
      'Hero / backdrop': [
        for (var i = 0; i < (tokens.heroGradient as List).length; i++) _Token('heroGradient[$i]', tokens.heroGradient[i]),
        _Token('onHero', tokens.onHero),
        if (tokens.backdropGradient != null)
          for (var i = 0; i < (tokens.backdropGradient as List).length; i++) _Token('backdropGradient[$i]', tokens.backdropGradient[i]),
      ],
    };

    final shape = <_NumToken>[
      _NumToken('radiusSm', tokens.radiusSm.toStringAsFixed(0)),
      _NumToken('radiusMd', tokens.radiusMd.toStringAsFixed(0)),
      _NumToken('radiusLg', tokens.radiusLg.toStringAsFixed(0)),
      _NumToken('radiusXl', tokens.radiusXl.toStringAsFixed(0)),
      _NumToken('borderWidth', tokens.borderWidth.toStringAsFixed(1)),
      _NumToken('hardShadow', tokens.hardShadow.toString()),
    ];

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        SegmentedButton<Brightness>(
          segments: const [
            ButtonSegment(value: Brightness.light, label: Text('Light')),
            ButtonSegment(value: Brightness.dark, label: Text('Dark')),
          ],
          selected: {brightness},
          onSelectionChanged: (s) => setState(() => _override = s.first),
        ),
        const SizedBox(height: 16),
        for (final g in groups.entries) ...[
          Padding(
            padding: const EdgeInsets.only(top: 16, bottom: 4),
            child: Text(
              g.key.toUpperCase(),
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1, color: cs.onSurfaceVariant),
            ),
          ),
          for (final t in g.value) _TokenRow(name: t.name, color: t.color),
        ],
        Padding(
          padding: const EdgeInsets.only(top: 16, bottom: 4),
          child: Text(
            'SHAPE',
            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1, color: cs.onSurfaceVariant),
          ),
        ),
        for (final s in shape)
          ListTile(
            contentPadding: EdgeInsets.zero,
            dense: true,
            title: Text(s.name, style: const TextStyle(fontFamily: 'monospace', fontSize: 13)),
            trailing: Text(s.value, style: const TextStyle(fontFamily: 'monospace', fontSize: 13)),
          ),
      ],
    );
  }
}

class _TokenRow extends StatelessWidget {
  final String name;
  final Color color;
  const _TokenRow({required this.name, required this.color});

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      dense: true,
      leading: Container(
        width: 28,
        height: 28,
        decoration: BoxDecoration(
          color: color,
          border: Border.all(color: Theme.of(context).colorScheme.outlineVariant),
          borderRadius: BorderRadius.circular(6),
        ),
      ),
      title: Text(name, style: const TextStyle(fontSize: 13)),
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(colorHex(color), style: const TextStyle(fontFamily: 'monospace', fontSize: 12)),
          IconButton(
            tooltip: 'Copy',
            icon: const Icon(LucideIcons.copy, size: 16),
            onPressed: () {
              Clipboard.setData(ClipboardData(text: colorHex(color)));
              ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${colorHex(color)} copied')));
            },
          ),
        ],
      ),
    );
  }
}
