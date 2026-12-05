import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../core/uploads/upload_helper.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/trust_widgets.dart';
import '../../shared/widgets/logout_sheet.dart';
import '../../shared/widgets/page_avatar.dart';
import '../../shared/store/store_widgets.dart';

class BrandProfileScreen extends ConsumerStatefulWidget {
  const BrandProfileScreen({super.key});
  @override
  ConsumerState<BrandProfileScreen> createState() => _BrandProfileScreenState();
}

class _BrandProfileScreenState extends ConsumerState<BrandProfileScreen> {
  bool _uploading = false;

  Future<void> _changeLogo() async {
    setState(() => _uploading = true);
    final f = await chooseAndUpload(context, ref, purpose: UploadPurpose.brandLogo);
    if (f != null) {
      try {
        await ref.read(brandSettingsRepositoryProvider).updateProfile({'logoKey': f.key});
        ref.invalidate(brandProfileProvider);
        if (mounted) showSnack(context, 'Logo updated');
      } catch (e) {
        if (mounted) showError(context, e);
      }
    }
    if (mounted) setState(() => _uploading = false);
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(brandProfileProvider);
    final me = ref.watch(sessionProvider).me;
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: VelvetAppBar(
        title: 'Brand',
        showBack: false,
        actions: [CircleIconButton(icon: LucideIcons.settings, tooltip: 'Settings', onPressed: () => context.push(Routes.brandSettings))],
      ),
      body: AsyncView<BrandProfile>(
        value: value,
        onRetry: () => ref.invalidate(brandProfileProvider),
        builder: (p) => GlassRefresh(
          onRefresh: () async => ref.invalidate(brandProfileProvider),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(0, 4, 0, FloatingPillNav.reservedHeight + 12),
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: _Header(profile: p, uploading: _uploading, onChangeLogo: _changeLogo),
              ),
              const SizedBox(height: 12),
              if (me != null)
                GlassCard(
                  blur: false,
                  margin: const EdgeInsets.symmetric(horizontal: 20),
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: AvatarListTile(
                    avatarUrl: me.avatarUrl,
                    title: me.name,
                    subtitle: brandRoleLabels[me.brandRole] ?? 'Team member',
                    online: true,
                  ),
                ),
              const SectionHeader(title: 'Grow with Velvet'),
              const PerksGrid(),
              const PathToVerifiedCard(side: 'brand'),
              const SectionHeader(title: 'Manage'),
              GlassCard(
                blur: false,
                margin: const EdgeInsets.symmetric(horizontal: 20),
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Column(
                  children: [
                    _row(
                      context,
                      LucideIcons.layoutGrid,
                      'My pages',
                      'Public pages creators follow',
                      () => context.push(Routes.brandPages),
                    ),
                    _row(context, LucideIcons.users, 'Team', 'Invite teammates and manage roles', () => context.push(Routes.team)),
                    _row(context, LucideIcons.briefcase, 'Agency access', 'Partners and per-brand permissions', () => context.push(Routes.agencyAccess)),
                    _row(context, LucideIcons.repeat, 'Your brands', 'Switch between brands you manage', () => context.push(Routes.agencyBrands)),
                    _row(context, LucideIcons.trendingUp, 'ROI analytics', 'Spend, reach and category benchmark', () => context.push(Routes.brandRoi)),
                    _row(context, LucideIcons.layoutTemplate, 'Campaign templates', 'Starters and saved playbooks', () => context.push(Routes.brandTemplates)),
                    _row(context, LucideIcons.receipt, 'Billing', 'Invoices and payments', () => context.push(Routes.billing)),
                    _row(context, LucideIcons.badgeCheck, 'Verify brand', 'GSTIN and documents', () => context.push(Routes.trustVerify)),
                    _row(context, LucideIcons.shieldCheck, 'Payment protection', 'Escrow for hired creators', () => context.push(Routes.escrows)),
                    _row(context, LucideIcons.bell, 'Notifications', null, () => context.push(Routes.notifications)),
                    _row(
                      context,
                      LucideIcons.settings,
                      'Settings',
                      'Preferences and brand details',
                      () => context.push(Routes.brandSettings),
                    ),
                    _row(context, LucideIcons.palette, 'Appearance', 'Theme and dark mode', () => context.push(Routes.appearance)),
                    if (ref.watch(sessionProvider.select((s) => s.canSwitchRole)))
                      _row(
                        context,
                        LucideIcons.repeat,
                        'Switch account',
                        'Creator studio or another brand',
                        () => context.push(Routes.choose),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: PillButton(
                  label: 'Log out',
                  secondary: true,
                  foreground: context.velvet.live,
                  trailingIcon: LucideIcons.logOut,
                  onPressed: () => LogoutSheet.show(context),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _row(BuildContext context, IconData icon, String title, String? sub, VoidCallback onTap) {
    final b = context.velvet;
    return ListTile(
      leading: Container(
        width: 40,
        height: 40,
        decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
        child: Icon(icon, size: 18, color: b.onSurface),
      ),
      title: Text(title),
      subtitle: sub == null ? null : Text(sub, style: TextStyle(color: b.onSurfaceVariant, fontSize: 12)),
      trailing: const Icon(LucideIcons.chevronRight),
      onTap: onTap,
    );
  }
}

class _Header extends StatelessWidget {
  final BrandProfile profile;
  final bool uploading;
  final VoidCallback onChangeLogo;
  const _Header({required this.profile, required this.uploading, required this.onChangeLogo});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final p = profile;
    return GlassCard(
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: 130,
            width: double.infinity,
            child: VelvetImage(
              url: p.coverUrl,
              fallback: AppImages.coverCategory(p.category),
              borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    GestureDetector(
                      onTap: uploading ? null : onChangeLogo,
                      child: Stack(
                        clipBehavior: Clip.none,
                        children: [
                          PageAvatar(url: p.logoUrl, name: p.name, seed: p.id, radius: 32, verified: p.verified, category: p.category),
                          Positioned(
                            right: -4,
                            bottom: -4,
                            child: Container(
                              width: 26,
                              height: 26,
                              decoration: BoxDecoration(color: b.primary, shape: BoxShape.circle),
                              child: uploading
                                  ? Padding(
                                      padding: const EdgeInsets.all(6),
                                      child: LoadingDots(size: 4, color: b.onPrimary),
                                    )
                                  : Icon(LucideIcons.camera, size: 14, color: b.onPrimary),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Flexible(
                                child: Text(p.name, style: tt.headlineSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                              ),
                              if (p.verified)
                                Padding(
                                  padding: const EdgeInsets.only(left: 6),
                                  child: Icon(LucideIcons.badgeCheck, size: 18, color: b.info),
                                ),
                            ],
                          ),
                          Text('${p.category} · ${p.city}', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                        ],
                      ),
                    ),
                  ],
                ),
                if (p.about != null && p.about!.isNotEmpty) ...[const SizedBox(height: 12), Text(p.about!, style: tt.bodyMedium)],
                const SizedBox(height: 12),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    if (p.gstin != null) StatPill(icon: LucideIcons.fileText, label: 'GST ${p.gstin}'),
                    StatPill(icon: LucideIcons.megaphone, label: '${p.campaignsCount} campaigns'),
                    if (p.rating != null) StatPill(icon: LucideIcons.star, label: p.rating!.toStringAsFixed(1)),
                    if (p.website != null) StatPill(icon: LucideIcons.globe, label: Uri.tryParse(p.website!)?.host ?? p.website!),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
