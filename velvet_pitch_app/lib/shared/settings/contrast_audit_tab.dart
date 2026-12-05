import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'app_settings_scope.dart';
import 'contrast.dart';

class _Pair {
  final String label;
  final Color fg;
  final Color bg;
  const _Pair(this.label, this.fg, this.bg);
}

class ContrastAuditTab extends StatefulWidget {
  const ContrastAuditTab({super.key});
  @override
  State<ContrastAuditTab> createState() => _ContrastAuditTabState();
}

class _ContrastAuditTabState extends State<ContrastAuditTab> {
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
    final tokens = theme.extension<VelvetTokens>()!;

    final pairs = <_Pair>[
      _Pair('onSurface on surface', cs.onSurface, cs.surface),
      _Pair('onSurfaceVariant on surface', cs.onSurfaceVariant, cs.surface),
      _Pair('onSurface on surfaceContainerLow', cs.onSurface, cs.surfaceContainerLow),
      _Pair('onSurface on surfaceContainerHigh', cs.onSurface, cs.surfaceContainerHigh),
      _Pair('primary on surface', cs.primary, cs.surface),
      _Pair('onPrimary on primary', cs.onPrimary, cs.primary),
      _Pair('onPrimaryContainer on primaryContainer', cs.onPrimaryContainer, cs.primaryContainer),
      _Pair('onSecondary on secondary', cs.onSecondary, cs.secondary),
      _Pair('onSecondaryContainer on secondaryContainer', cs.onSecondaryContainer, cs.secondaryContainer),
      _Pair('onTertiaryContainer on tertiaryContainer', cs.onTertiaryContainer, cs.tertiaryContainer),
      _Pair('onError on error', cs.onError, cs.error),
      _Pair('onErrorContainer on errorContainer', cs.onErrorContainer, cs.errorContainer),
      _Pair('outline on surface (non-text, 3:1)', cs.outline, cs.surface),
      for (final e in {
        'success': tokens.success,
        'warning': tokens.warning,
        'danger': tokens.danger,
        'info': tokens.info,
        'barter': tokens.barter,
        'neutral': tokens.neutral,
      }.entries) ...[
        _Pair('on${_cap(e.key)} on ${e.key}', e.value.onColor, e.value.color),
        _Pair('on${_cap(e.key)}Container on ${e.key}Container', e.value.onContainer, e.value.container),
      ],
      _Pair('onHero on heroGradient (worst stop)', tokens.onHero, tokens.heroGradient.first),
    ];

    final results = pairs.map((p) => (p, contrastRatio(p.fg, p.bg))).toList();
    final passAa = results.where((r) => r.$2 >= wcagAa).length;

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
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Icon(
                  passAa == results.length ? Icons.check_circle : Icons.warning_amber_rounded,
                  color: passAa == results.length ? tokens.success.color : tokens.warning.color,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    '$passAa / ${results.length} pairs pass AA — ${settings.spec.label} · ${brightness.name}',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 8),
        for (final r in results) _ContrastRow(pair: r.$1, ratio: r.$2, tokens: tokens),
      ],
    );
  }

  String _cap(String s) => s[0].toUpperCase() + s.substring(1);
}

class _ContrastRow extends StatelessWidget {
  final _Pair pair;
  final double ratio;
  final VelvetTokens tokens;
  const _ContrastRow({required this.pair, required this.ratio, required this.tokens});

  @override
  Widget build(BuildContext context) {
    final level = wcagLevel(ratio);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          _Swatch(color: pair.fg),
          const SizedBox(width: 4),
          _Swatch(color: pair.bg),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(pair.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                Text(formatRatio(ratio), style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant)),
              ],
            ),
          ),
          _LevelChip(label: 'AA Lg', active: level.index >= WcagLevel.aaLarge.index, tokens: tokens),
          const SizedBox(width: 4),
          _LevelChip(label: 'AA', active: level.index >= WcagLevel.aa.index, tokens: tokens),
          const SizedBox(width: 4),
          _LevelChip(label: 'AAA', active: level.index >= WcagLevel.aaa.index, tokens: tokens),
        ],
      ),
    );
  }
}

class _Swatch extends StatelessWidget {
  final Color color;
  const _Swatch({required this.color});
  @override
  Widget build(BuildContext context) => Container(
    width: 20,
    height: 20,
    decoration: BoxDecoration(
      color: color,
      border: Border.all(color: Theme.of(context).colorScheme.outlineVariant),
      borderRadius: BorderRadius.circular(4),
    ),
  );
}

class _LevelChip extends StatelessWidget {
  final String label;
  final bool active;
  final VelvetTokens tokens;
  const _LevelChip({required this.label, required this.active, required this.tokens});

  @override
  Widget build(BuildContext context) {
    final c = active ? tokens.success : tokens.danger;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
      decoration: BoxDecoration(color: c.container, borderRadius: BorderRadius.circular(6)),
      child: Text(
        label,
        style: TextStyle(color: c.onContainer, fontSize: 9, fontWeight: FontWeight.w800),
      ),
    );
  }
}
