import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/settings/language_tile.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/logout_sheet.dart';
import '../../shared/widgets/privacy_notice_tile.dart';
import '../../shared/legal/legal_screens.dart';
import '../../l10n/l10n.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});
  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  final Map<String, bool> _local = {};

  static const _toggles = <(String, String, String, IconData)>[
    ('notifications.push', 'Push notifications', 'Shortlists, payouts and reminders', LucideIcons.bell),
    ('notifications.whatsapp', 'WhatsApp updates', 'Important updates on WhatsApp', LucideIcons.messageCircle),
    ('notifications.email', 'Email digest', 'Weekly summary of new briefs', LucideIcons.mail),
    ('privacy.showInSearch', 'Visible to brands', 'Let brands discover your profile', LucideIcons.eye),
  ];

  Future<void> _set(String key, bool value, bool previous) async {
    setState(() => _local[key] = value);
    try {
      await ref.read(creatorProfileRepositoryProvider).saveSettings({key: value});
      ref.invalidate(creatorSettingsProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _local[key] = previous);
      showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final value = ref.watch(creatorSettingsProvider);
    return GradientScaffold(
      appBar: VelvetAppBar(title: context.l10n.settingsTitle),
      body: AsyncView<Map<String, dynamic>>(
        value: value,
        onRetry: () => ref.invalidate(creatorSettingsProvider),
        builder: (s) => ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
          children: [
            const SectionHeader(title: 'Notifications & privacy'),
            GlassCard(
              padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
              blur: false,
              child: Column(
                children: [
                  for (final t in _toggles)
                    () {
                      final current = _local[t.$1] ?? (s[t.$1] == true);
                      return GlassSwitchTile(
                        secondary: Icon(t.$4, color: b.onSurface),
                        title: Text(t.$2),
                        subtitle: Text(t.$3, style: TextStyle(color: b.onSurfaceVariant, fontSize: 12)),
                        value: current,
                        onChanged: (v) => _set(t.$1, v, current),
                      );
                    }(),
                ],
              ),
            ),
            const SectionHeader(title: 'Privacy'),
            const GlassCard(padding: EdgeInsets.symmetric(vertical: 8), blur: false, child: PrivacyNoticeTile()),
            const SizedBox(height: 10),
            const LegalSettingsTiles(),
            const SectionHeader(title: 'App'),
            GlassCard(
              padding: const EdgeInsets.symmetric(vertical: 8),
              blur: false,
              child: Column(
                children: [
                  ListTile(
                    leading: Icon(LucideIcons.creditCard, color: b.onSurface),
                    title: const Text('Subscription & billing'),
                    subtitle: const Text('Plans, gems, credits and purchases'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.manageSubscription),
                  ),
                  ListTile(
                    leading: Icon(LucideIcons.flag, color: b.onSurface),
                    title: const Text('My reports'),
                    subtitle: const Text('Status of reports you filed'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.myReports),
                  ),
                  ListTile(
                    leading: Icon(LucideIcons.palette, color: b.onSurface),
                    title: Text(context.l10n.settingsAppearance),
                    subtitle: const Text('Theme, dark mode, text size'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.appearance),
                  ),
                  LanguageTile(color: b.onSurface),
                  ListTile(
                    leading: Icon(LucideIcons.shieldCheck, color: b.onSurface),
                    title: const Text('KYC & payouts'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.kyc),
                  ),
                  if (ref.watch(sessionProvider.select((s) => s.canSwitchRole)))
                    ListTile(
                      leading: Icon(LucideIcons.repeat, color: b.onSurface),
                      title: const Text('Switch account'),
                      subtitle: const Text('Creator studio or brand workspace'),
                      trailing: const Icon(LucideIcons.chevronRight),
                      onTap: () => context.push(Routes.choose),
                    ),
                  ListTile(
                    leading: Icon(LucideIcons.logOut, color: b.live),
                    title: Text('Log out', style: TextStyle(color: b.live)),
                    onTap: () => LogoutSheet.show(context),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
