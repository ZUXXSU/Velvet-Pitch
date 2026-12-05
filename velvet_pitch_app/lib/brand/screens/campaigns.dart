import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:velvet_pitch_app/shared/growth/growth_push_screens.dart';

import 'package:velvet_pitch_app/core/models/models.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/core/router/routes.dart';
import 'package:velvet_pitch_app/shared/assets/app_images.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/widgets/async_view.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';
import 'package:velvet_pitch_app/shared/widgets/campaign_card.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';
import 'package:velvet_pitch_app/shared/widgets/trust_widgets.dart';
import '../sheets/campaign_type_sheet.dart';
import '../sheets/request_velvet_sheet.dart';
import 'my_pages.dart';
import '../../brandtools/brandtools_screens.dart';
import '../../workflow/workflow_providers.dart';

const _groups = <String, Set<String>>{
  'live': {'live', 'paused', 'pending_review'},
  'draft': {'draft'},
  'completed': {'completed', 'cancelled'},
};

class CampaignsScreen extends ConsumerStatefulWidget {
  const CampaignsScreen({super.key});
  @override
  ConsumerState<CampaignsScreen> createState() => _CampaignsScreenState();
}

class _CampaignsScreenState extends ConsumerState<CampaignsScreen> {
  String _filter = 'all';

  Future<void> _newCampaign() async {
    if (!await guardLimited(context, ref) || !mounted) return;
    final type = await CampaignTypeSheet.show(context);
    if (type == null || !mounted) return;
    context.push(Routes.newCampaign(type: type));
  }

  Future<void> _refresh() async {
    ref.invalidate(brandCampaignsProvider(null));
    ref.invalidate(brandDashboardProvider('7d'));
    await ref.read(brandCampaignsProvider(null).future);
  }

  @override
  Widget build(BuildContext context) {
    final unread = ref.watch(unreadNotificationsProvider);
    final campaigns = ref.watch(brandCampaignsProvider(null));
    final kpis = ref.watch(brandDashboardProvider('7d')).value?.kpis;
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: VelvetAppBar(
        title: 'Campaigns',
        showBack: false,
        actions: [
          const BrandSwitcherAction(),
          VelvetAction(icon: LucideIcons.messageCircle, label: 'Messages', badgeCount: ref.watch(unreadMessagesProvider).value, onPressed: () => context.push(Routes.messages)),
          VelvetAction(icon: LucideIcons.layoutTemplate, label: 'Templates', onPressed: () => context.push(Routes.brandTemplates)),
          VelvetAction(icon: LucideIcons.bell, label: 'Notifications', badgeCount: unread, onPressed: () => context.push(Routes.notifications)),
          VelvetAction(primary: true, icon: LucideIcons.plus, label: 'New campaign', onPressed: _newCampaign),
        ],
      ),
      body: AsyncView<List<Campaign>>(
        value: campaigns,
        onRetry: () => ref.invalidate(brandCampaignsProvider(null)),
        builder: (all) {
          final counts = <String, int>{
            'all': all.length,
            for (final g in _groups.entries) g.key: all.where((c) => g.value.contains(c.status)).length,
          };
          final list = _filter == 'all' ? all : all.where((c) => _groups[_filter]!.contains(c.status)).toList();
          return GlassRefresh(
            onRefresh: _refresh,
            child: ListView(
              padding: const EdgeInsets.only(top: 8, bottom: FloatingPillNav.reservedHeight + 16),
              children: [
                const Padding(padding: EdgeInsets.fromLTRB(20, 0, 20, 10), child: ActivePageSwitcher()),
                const FestiveBanner(),
                if (kpis != null)
                  SizedBox(
                    height: 44,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      children: [
                        StatPill(icon: LucideIcons.megaphone, label: '${kpis.liveCampaigns} live'),
                        const SizedBox(width: 8),
                        StatPill(icon: LucideIcons.users, label: '${formatCount(kpis.totalApplicants)} applicants'),
                        const SizedBox(width: 8),
                        StatPill(icon: LucideIcons.globe, label: '${formatCount(kpis.totalReach)} reach · 7d'),
                        const SizedBox(width: 8),
                        StatPill(icon: LucideIcons.wallet, label: '${formatPaise(kpis.spendMtdPaise)} MTD'),
                      ],
                    ),
                  ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 8),
                  child: SegmentedPills<String>(
                    segments: const [('all', 'All'), ('live', 'Live'), ('draft', 'Draft'), ('completed', 'Completed')],
                    value: _filter,
                    counts: counts,
                    onChanged: (v) => setState(() => _filter = v),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 4),
                  child: _VelvetRunsIt(onTap: () => RequestVelvetSheet.show(context)),
                ),
                if (list.isEmpty)
                  EmptyState(
                    image: AppImages.emptyCampaigns,
                    icon: LucideIcons.megaphone,
                    title: _filter == 'all' ? 'No campaigns yet' : 'Nothing here',
                    subtitle: 'Create your first campaign to get started.',
                    action: PillButton(label: 'New campaign', trailingIcon: LucideIcons.plus, expand: false, onPressed: _newCampaign),
                  )
                else
                  for (final c in list) CampaignCard(campaign: c, brandView: true, onTap: () => context.push(Routes.brandCampaign(c.id))),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _VelvetRunsIt extends StatelessWidget {
  final VoidCallback onTap;
  const _VelvetRunsIt({required this.onTap});
  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      padding: const EdgeInsets.all(16),
      onTap: onTap,
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(color: b.accentSoft, shape: BoxShape.circle),
            child: Icon(LucideIcons.headphones, color: b.accent),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Let Velvet Pitch run it', style: tt.titleLarge),
                const SizedBox(height: 2),
                Text('Share a brief — our team builds and runs the campaign.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
              ],
            ),
          ),
          Icon(LucideIcons.chevronRight, color: b.onSurfaceVariant),
        ],
      ),
    );
  }
}
