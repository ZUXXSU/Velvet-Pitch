import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/router/routes.dart';
import '../assets/app_images.dart';
import '../theme/velvet_tokens.dart';
import 'velvet/velvet.dart';
import 'common.dart';
import '../legal/legal_screens.dart';

class RootPicker extends StatelessWidget {
  const RootPicker({super.key});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          children: [
            Row(
              children: [
                const Flexible(child: VelvetLogo(size: 32)),
                const Spacer(),
                CircleIconButton(icon: LucideIcons.settings, tooltip: 'Appearance', onPressed: () => context.push(Routes.appearance)),
              ],
            ),
            const SizedBox(height: 32),
            const Center(
              child: FittedBox(fit: BoxFit.scaleDown, child: VelvetWordmark(size: 52)),
            ),
            const SizedBox(height: 16),
            const AccentTitle(lead: 'Join creators and brands who ', accent: 'collab'),
            const SizedBox(height: 8),
            Text('Create your account. Pick how you will use Velvet Pitch.', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
            const SizedBox(height: 24),
            ...StaggerIn.list(offset: 3, [
              _RoleCard(
                image: AppImages.roleCreator,
                title: "I'm a creator",
                subtitle: 'Discover briefs, apply, get paid.',
                icon: LucideIcons.video,
                onTap: () => context.push(Routes.creatorSignup),
              ),
              const SizedBox(height: 12),
              _RoleCard(
                image: AppImages.roleBrand,
                title: "I'm a brand",
                subtitle: 'Post campaigns, review creators, track reach.',
                icon: LucideIcons.store,
                onTap: () => context.push(Routes.brandSignup),
              ),
            ]),
            const SizedBox(height: 24),
            const SparkleDivider(),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: Text('Already have an account? ', style: tt.bodyLarge?.copyWith(color: b.onSurfaceVariant)),
                ),
                TextButton(onPressed: () => context.go(Routes.welcome), child: const Text('Sign in')),
              ],
            ),
            const LegalLinks(),
          ],
        ),
      ),
    );
  }
}

class _RoleCard extends StatelessWidget {
  final String image;
  final String title;
  final String subtitle;
  final IconData icon;
  final VoidCallback onTap;
  const _RoleCard({required this.image, required this.title, required this.subtitle, required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      padding: const EdgeInsets.all(10),
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AspectRatio(
            aspectRatio: 3 / 2,
            child: VelvetImage(url: image, fallback: image, borderRadius: BorderRadius.circular(24)),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 14, 4, 6),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title, style: tt.titleLarge),
                      const SizedBox(height: 2),
                      Text(subtitle, style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                    ],
                  ),
                ),
                Container(
                  width: 48,
                  height: 48,
                  decoration: BoxDecoration(color: b.primary, shape: BoxShape.circle),
                  child: Icon(LucideIcons.arrowUpRight, color: b.onPrimary),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
