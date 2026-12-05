import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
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

class BrandSettingsScreen extends ConsumerStatefulWidget {
  const BrandSettingsScreen({super.key});
  @override
  ConsumerState<BrandSettingsScreen> createState() => _BrandSettingsScreenState();
}

class _BrandSettingsScreenState extends ConsumerState<BrandSettingsScreen> {
  final Map<String, bool> _local = {};

  static const _toggles = <(String, String, String, IconData)>[
    ('notifications.newApplicants', 'New applicants', 'Get notified when creators apply', LucideIcons.users),
    ('notifications.weeklyReport', 'Weekly report', 'Performance summary every Monday', LucideIcons.barChart2),
    ('approvals.requireTwoStep', 'Two-step approvals', 'A second teammate must confirm approvals', LucideIcons.shieldCheck),
  ];

  Future<void> _set(String key, bool value, bool previous) async {
    setState(() => _local[key] = value);
    try {
      await ref.read(brandSettingsRepositoryProvider).saveSettings({key: value});
      ref.invalidate(brandSettingsProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _local[key] = previous);
      showError(context, e);
    }
  }

  Future<void> _editDetails(BrandProfile p) async {
    final name = TextEditingController(text: p.name);
    final website = TextEditingController(text: p.website);
    final city = TextEditingController(text: p.city);
    final about = TextEditingController(text: p.about);
    final save = await showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => VelvetSheet(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Brand details', style: Theme.of(ctx).textTheme.headlineSmall),
            const SizedBox(height: 16),
            PillInput(controller: name, hint: 'Brand name', leadingIcon: LucideIcons.store),
            const SizedBox(height: 10),
            PillInput(controller: website, hint: 'Website', leadingIcon: LucideIcons.globe, keyboardType: TextInputType.url),
            const SizedBox(height: 10),
            PillInput(controller: city, hint: 'City', leadingIcon: LucideIcons.mapPin),
            const SizedBox(height: 10),
            PillInput(controller: about, hint: 'About the brand', maxLines: 4),
            const SizedBox(height: 16),
            PillButton(label: 'Save', trailingIcon: LucideIcons.check, onPressed: () => Navigator.pop(ctx, true)),
          ],
        ),
      ),
    );
    if (save != true) return;
    try {
      await ref.read(brandSettingsRepositoryProvider).updateProfile({
        'name': name.text.trim(),
        'website': website.text.trim(),
        'city': city.text.trim(),
        'about': about.text.trim(),
      });
      ref.invalidate(brandProfileProvider);
      if (mounted) showSnack(context, 'Brand details saved');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final settings = ref.watch(brandSettingsProvider);
    final profile = ref.watch(brandProfileProvider).value;
    return GradientScaffold(
      appBar: VelvetAppBar(title: context.l10n.settingsTitle),
      body: AsyncView<Map<String, dynamic>>(
        value: settings,
        onRetry: () => ref.invalidate(brandSettingsProvider),
        builder: (s) => ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
          children: [
            const SectionHeader(title: 'Notifications & approvals'),
            GlassCard(
              blur: false,
              padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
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
            const GlassCard(blur: false, padding: EdgeInsets.symmetric(vertical: 8), child: PrivacyNoticeTile()),
            const SizedBox(height: 10),
            const LegalSettingsTiles(),
            const SectionHeader(title: 'Brand'),
            GlassCard(
              blur: false,
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Column(
                children: [
                  ListTile(
                    leading: Icon(LucideIcons.store, color: b.onSurface),
                    title: const Text('Brand details'),
                    subtitle: Text(profile?.name ?? '…'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: profile == null ? null : () => _editDetails(profile),
                  ),
                  ListTile(
                    leading: Icon(LucideIcons.creditCard, color: b.onSurface),
                    title: const Text('Subscription & billing'),
                    subtitle: const Text('Plans, gems and purchases'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.manageSubscription),
                  ),
                  ListTile(
                    leading: Icon(LucideIcons.userSearch, color: b.onSurface),
                    title: const Text('Find creators'),
                    subtitle: const Text('Filter by niche, reach, price and audience'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.findCreators),
                  ),
                  ListTile(
                    leading: Icon(LucideIcons.bellRing, color: b.onSurface),
                    title: const Text('Saved searches'),
                    subtitle: const Text('Alerts when new creators match'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.savedSearches),
                  ),
                  ListTile(
                    leading: Icon(LucideIcons.trophy, color: b.onSurface),
                    title: const Text('Collab showcase'),
                    subtitle: const Text('Completed collabs on your page'),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.showcase),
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
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => context.push(Routes.appearance),
                  ),
                  LanguageTile(color: b.onSurface),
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
