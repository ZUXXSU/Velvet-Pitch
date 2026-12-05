import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../l10n/l10n.dart';

import '../core/providers/providers.dart';
import '../shared/widgets/trust_widgets.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'screens/applications.dart';
import 'screens/dashboard.dart';
import 'screens/discover.dart';
import 'screens/profile.dart';
import 'screens/tools_hub.dart';

class CreatorShell extends ConsumerStatefulWidget {
  final int initialIndex;
  const CreatorShell({super.key, this.initialIndex = 0});
  @override
  ConsumerState<CreatorShell> createState() => _CreatorShellState();
}

class _CreatorShellState extends ConsumerState<CreatorShell> {
  late int _idx = widget.initialIndex.clamp(0, 4);
  final _pages = const [DiscoverScreen(), ApplicationsScreen(), ToolsHubScreen(), CreatorDashboardScreen(), CreatorProfileScreen()];

  @override
  void didUpdateWidget(covariant CreatorShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialIndex != widget.initialIndex) _idx = widget.initialIndex.clamp(0, 4);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final active = ref.watch(creatorApplicationsProvider).value?.where((a) => a.status == 'shortlisted').length;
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
        onTap: (i) => setState(() => _idx = i),
        items: [
          FloatingNavItem(icon: LucideIcons.compass, label: l10n.navDiscover),
          FloatingNavItem(icon: LucideIcons.clipboardList, label: l10n.navApplied, badgeCount: active),
          FloatingNavItem(icon: LucideIcons.wrench, label: l10n.navTools),
          FloatingNavItem(icon: LucideIcons.trendingUp, label: l10n.navDashboard),
          FloatingNavItem(icon: LucideIcons.user, label: l10n.navProfile),
        ],
      ),
    );
  }
}
