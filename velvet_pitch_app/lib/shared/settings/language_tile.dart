import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_client.dart';
import '../../core/providers/providers.dart';
import '../../l10n/l10n.dart';
import 'app_settings_scope.dart';

const localeNames = {
  'en': 'English',
  'hi': 'हिन्दी',
  'mr': 'मराठी',
  'ta': 'தமிழ்',
  'te': 'తెలుగు',
  'bn': 'বাংলা',
};

abstract class LocaleRepository {
  Future<void> save(String locale);
}

class HttpLocaleRepository implements LocaleRepository {
  HttpLocaleRepository(this._api);
  final ApiClient _api;
  @override
  Future<void> save(String locale) async => _api.patch('/me/locale', body: {'locale': locale});
}

class MockLocaleRepository implements LocaleRepository {
  @override
  Future<void> save(String locale) async {}
}

final localeRepositoryProvider = Provider<LocaleRepository>(
  (ref) => ref.watch(useMockProvider) ? MockLocaleRepository() : HttpLocaleRepository(ref.watch(apiClientProvider)),
);

class LanguageTile extends ConsumerWidget {
  const LanguageTile({super.key, this.color});

  final Color? color;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = AppSettingsScope.of(context);
    final l10n = context.l10n;
    final current = settings.localeCode ?? Localizations.localeOf(context).languageCode;
    return ListTile(
      leading: Icon(LucideIcons.languages, color: color),
      title: Text(l10n.settingsLanguage),
      subtitle: Text(localeNames[current] ?? localeNames['en']!),
      trailing: const Icon(LucideIcons.chevronRight),
      onTap: () => _pick(context, ref, current),
    );
  }

  Future<void> _pick(BuildContext context, WidgetRef ref, String current) async {
    final settings = AppSettingsScope.of(context);
    final l10n = context.l10n;
    final picked = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
                child: Text(l10n.settingsLanguageSubtitle, style: Theme.of(c).textTheme.titleMedium),
              ),
              for (final e in localeNames.entries)
                ListTile(
                  minTileHeight: 48,
                  title: Text(e.value),
                  trailing: e.key == current ? const Icon(LucideIcons.check) : null,
                  selected: e.key == current,
                  onTap: () => Navigator.of(c).pop(e.key),
                ),
            ],
          ),
        ),
      ),
    );
    if (picked == null || picked == current) return;
    settings.localeCode = picked;
    try {
      await ref.read(localeRepositoryProvider).save(picked);
    } catch (_) {}
  }
}
