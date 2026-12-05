import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/app_theme.dart';
import '../theme/theme_catalog.dart';
import '../theme/theme_spec.dart';
import '../widgets/common.dart';
import '../widgets/velvet/glass/glass_controls.dart';
import 'app_settings_scope.dart';

class ThemeStudioTab extends StatelessWidget {
  const ThemeStudioTab({super.key});

  @override
  Widget build(BuildContext context) {
    final settings = context.settings;
    final resolvedBrightness = settings.themeMode == ThemeMode.system
        ? MediaQuery.platformBrightnessOf(context)
        : (settings.themeMode == ThemeMode.dark ? Brightness.dark : Brightness.light);

    return ListView(
      padding: const EdgeInsets.only(bottom: 32),
      children: [
        const SectionHeader(title: 'Themes'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: LayoutBuilder(
            builder: (ctx, c) {
              final ratioExtent = (c.maxWidth - 12) / 2 / 1.35;
              final minExtent = 96 + MediaQuery.textScalerOf(ctx).scale(13) * 1.4;
              return GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: 12,
                  crossAxisSpacing: 12,
                  mainAxisExtent: ratioExtent > minExtent ? ratioExtent : minExtent,
                ),
                itemCount: ThemeCatalog.all.length,
                itemBuilder: (ctx, i) {
                  final spec = ThemeCatalog.all[i];
                  return _ThemeCard(spec: spec, selected: spec.id == settings.themeId, onTap: () => settings.themeId = spec.id);
                },
              );
            },
          ),
        ),
        const SectionHeader(title: 'Mode'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SegmentedButton<ThemeMode>(
                segments: const [
                  ButtonSegment(value: ThemeMode.system, icon: Icon(LucideIcons.monitor), label: Text('System')),
                  ButtonSegment(value: ThemeMode.light, icon: Icon(LucideIcons.sun), label: Text('Light')),
                  ButtonSegment(value: ThemeMode.dark, icon: Icon(LucideIcons.moon), label: Text('Dark')),
                ],
                selected: {settings.themeMode},
                onSelectionChanged: (s) => settings.themeMode = s.first,
              ),
              const SizedBox(height: 6),
              Text(
                settings.themeMode == ThemeMode.system
                    ? 'System is currently ${resolvedBrightness == Brightness.dark ? 'dark' : 'light'}.'
                    : 'Using ${settings.themeMode == ThemeMode.dark ? 'dark' : 'light'} mode.',
                style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 12),
              ),
            ],
          ),
        ),
        const SectionHeader(title: 'Motion'),
        GlassSwitchTile(
          value: settings.reduceMotion,
          onChanged: (v) => settings.reduceMotion = v,
          title: const Text('Reduce motion'),
          subtitle: const Text(
            'No page transitions, ripples or splash animation. Switches and indicators still follow your device setting.',
          ),
        ),
        const SectionHeader(title: 'Text size'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: _TextScaleControl(settings: settings),
        ),
        const SectionHeader(title: 'Typeface'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final t in TypoVariant.values)
                ChoiceChip(label: Text(t.label), selected: settings.typo == t, onSelected: (_) => settings.typo = t),
            ],
          ),
        ),
        const SectionHeader(title: 'Preview'),
        const Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: _PreviewCard()),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
          child: Center(
            child: TextButton(
              onPressed: () async {
                await settings.resetToDefaults();
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Reset to defaults')));
                }
              },
              child: const Text('Reset to defaults'),
            ),
          ),
        ),
      ],
    );
  }
}

class _TextScaleControl extends StatefulWidget {
  final dynamic settings;
  const _TextScaleControl({required this.settings});
  @override
  State<_TextScaleControl> createState() => _TextScaleControlState();
}

class _TextScaleControlState extends State<_TextScaleControl> {
  @override
  Widget build(BuildContext context) {
    final settings = widget.settings;
    return Row(
      children: [
        Expanded(
          child: Slider(
            value: settings.textScale,
            min: 0.85,
            max: 1.4,
            divisions: 11,
            label: '${(settings.textScale * 100).round()}%',
            onChanged: (v) => setState(() => settings.setTextScalePreview(v)),
            onChangeEnd: (_) => settings.commitTextScale(),
          ),
        ),
        SizedBox(width: 48, child: Text('${(settings.textScale * 100).round()}%', textAlign: TextAlign.end)),
      ],
    );
  }
}

class _ThemeCard extends StatelessWidget {
  final ThemeSpec spec;
  final bool selected;
  final VoidCallback onTap;
  const _ThemeCard({required this.spec, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: selected ? cs.primary : cs.outlineVariant, width: selected ? 2 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          children: [
            Expanded(
              child: Row(
                children: [
                  Expanded(child: _ThemeHalf(theme: AppTheme.build(spec.id, Brightness.light))),
                  Expanded(child: _ThemeHalf(theme: AppTheme.build(spec.id, Brightness.dark))),
                ],
              ),
            ),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              color: cs.surface,
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      spec.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                    ),
                  ),
                  if (selected) Icon(LucideIcons.badgeCheck, size: 16, color: cs.primary),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ThemeHalf extends StatelessWidget {
  final ThemeData theme;
  const _ThemeHalf({required this.theme});

  @override
  Widget build(BuildContext context) {
    final cs = theme.colorScheme;
    final tokens = theme.extension<dynamic>();
    return Theme(
      data: theme,
      child: Material(
        color: theme.scaffoldBackgroundColor,
        child: Padding(
          padding: const EdgeInsets.all(8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                height: 10,
                width: 28,
                decoration: BoxDecoration(color: cs.primary, borderRadius: BorderRadius.circular(4)),
              ),
              const SizedBox(height: 6),
              Container(height: 6, width: 40, color: cs.onSurface.withValues(alpha: 0.7)),
              const SizedBox(height: 4),
              Container(height: 6, width: 30, color: cs.onSurfaceVariant),
              const Spacer(),
              Row(
                children: [_dot(tokens?.success.color ?? cs.primary), const SizedBox(width: 4), _dot(tokens?.danger.color ?? cs.secondary)],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _dot(Color c) => Container(
    width: 8,
    height: 8,
    decoration: BoxDecoration(color: c, shape: BoxShape.circle),
  );
}

class _PreviewCard extends StatelessWidget {
  const _PreviewCard();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.tokens;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Preview', style: theme.textTheme.headlineSmall),
            Text('Title text', style: theme.textTheme.titleLarge),
            Text('Body text sits here to show line height and weight.', style: theme.textTheme.bodyMedium),
            Text('Label / caption', style: theme.textTheme.labelSmall),
            const SizedBox(height: 16),
            PrimaryButton(label: 'Primary action', onPressed: () {}),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(onPressed: () {}, child: const Text('Outlined')),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextButton(onPressed: () {}, child: const Text('Text')),
                ),
              ],
            ),
            const SizedBox(height: 8),
            FilledButton.tonal(onPressed: () {}, child: const Text('Tonal')),
            const SizedBox(height: 16),
            const TextField(
              decoration: InputDecoration(labelText: 'Label', hintText: 'Hint text'),
            ),
            const SizedBox(height: 16),
            const Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                StatusChip(status: 'live'),
                StatusChip(status: 'pending'),
                StatusChip(status: 'rejected'),
                TypeBadge(type: 'paid'),
                TypeBadge(type: 'barter'),
                TrustBadge(score: 92),
                TrustBadge(score: 78),
                TrustBadge(score: 60),
              ],
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                GlassSwitch(value: true, onChanged: (_) {}),
                const SizedBox(width: 12),
                Expanded(child: Slider(value: 0.6, onChanged: (_) {})),
              ],
            ),
            const SizedBox(height: 16),
            const Row(
              children: [
                Avatar(fallback: 'H'),
                SizedBox(width: 12),
                Expanded(
                  child: StatTile(icon: LucideIcons.trendingUp, label: 'Sample stat', value: '42'),
                ),
              ],
            ),
            const Divider(height: 32),
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton(
                onPressed: () => ScaffoldMessenger.of(
                  context,
                ).showSnackBar(SnackBar(content: Text('This is a snackbar in ${theme.brightness.name} mode'))),
                child: const Text('Show snackbar'),
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'tokens.success.color sample',
              style: TextStyle(color: tokens.success.color, fontWeight: FontWeight.w700),
            ),
          ],
        ),
      ),
    );
  }
}
