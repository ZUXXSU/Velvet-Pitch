import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../l10n/l10n.dart';

import '../core/providers/providers.dart';
import '../core/router/routes.dart';
import '../shared/widgets/trust_widgets.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'screens/applicants.dart';
import 'screens/brand_profile.dart';
import 'screens/campaigns.dart';
import 'screens/reports.dart';

class BrandShell extends ConsumerStatefulWidget {
  final int initialIndex;
  const BrandShell({super.key, this.initialIndex = 0});
  @override
  ConsumerState<BrandShell> createState() => _BrandShellState();
}

class _BrandShellState extends ConsumerState<BrandShell> {
  late int _idx = widget.initialIndex.clamp(0, 3);
  final _pages = const [CampaignsScreen(), ApplicantsScreen(), ReportsScreen(), BrandProfileScreen()];

  @override
  void didUpdateWidget(covariant BrandShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialIndex != widget.initialIndex) _idx = widget.initialIndex.clamp(0, 3);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final fresh = ref.watch(brandApplicationsProvider((campaignId: null, status: 'applied'))).value?.length;
    return GradientScaffold(
      extendBody: true,
      body: Stack(
        children: [
          Positioned.fill(
            child: IndexedStack(index: _idx, children: _pages),
          ),
          const Positioned(left: 0, right: 0, bottom: FloatingPillNav.reservedHeight, child: EnforcementBanner()),
        ],
      ),
      bottomNavigationBar: FloatingPillNav(
        index: _idx,
        onTap: (i) => i == 4 ? context.push(Routes.store) : setState(() => _idx = i),
        items: [
          FloatingNavItem(icon: LucideIcons.megaphone, label: l10n.navCampaigns),
          FloatingNavItem(icon: LucideIcons.users, label: l10n.navApplicants, badgeCount: fresh),
          FloatingNavItem(icon: LucideIcons.barChart2, label: l10n.navReports),
          FloatingNavItem(icon: LucideIcons.store, label: l10n.navBrand),
          FloatingNavItem(icon: LucideIcons.shoppingBag, label: l10n.navStore),
        ],
      ),
    );
  }
}
