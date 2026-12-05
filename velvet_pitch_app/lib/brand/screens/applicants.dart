import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../discovery/discovery_models.dart';
import '../../discovery/discovery_providers.dart';
import '../../discovery/discovery_widgets.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/creator_card.dart';

class ApplicantsScreen extends ConsumerStatefulWidget {
  const ApplicantsScreen({super.key});
  @override
  ConsumerState<ApplicantsScreen> createState() => _ApplicantsScreenState();
}

class _ApplicantsScreenState extends ConsumerState<ApplicantsScreen> {
  String _group = 'new';
  String? _campaignId;
  bool _byMatch = false;

  static const _groups = <String, Set<String>>{
    'new': {'applied', 'under_review'},
    'shortlisted': {'shortlisted'},
    'active': {'content_submitted', 'live'},
    'closed': {'completed', 'rejected'},
  };

  @override
  Widget build(BuildContext context) {
    final ApplicantsQuery query = (campaignId: _campaignId, status: null);
    final apps = ref.watch(brandApplicationsProvider(query));
    final campaigns = ref.watch(brandCampaignsProvider(null)).value ?? const <Campaign>[];
    final all = apps.value ?? const <Application>[];
    final counts = {for (final g in _groups.entries) g.key: all.where((a) => g.value.contains(a.status)).length};
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: VelvetAppBar(
        title: 'Applicants',
        showBack: false,
        actions: [
          CircleIconButton(icon: LucideIcons.sparkles, tooltip: _byMatch ? 'Sorted by match' : 'Sort by match', onPressed: () => setState(() => _byMatch = !_byMatch)),
          CircleIconButton(
            icon: LucideIcons.bell,
            tooltip: 'Notifications',
            badgeCount: ref.watch(unreadNotificationsProvider),
            onPressed: () => context.push(Routes.notifications),
          ),
        ],
      ),
      body: GlassRefresh(
        onRefresh: () async => ref.invalidate(brandApplicationsProvider(query)),
        child: CustomScrollView(
          slivers: [
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
              sliver: SliverToBoxAdapter(
                child: SegmentedPills<String>(
                  segments: const [('new', 'New'), ('shortlisted', 'Shortlist'), ('active', 'Active'), ('closed', 'Closed')],
                  value: _group,
                  counts: counts,
                  onChanged: (v) => setState(() => _group = v),
                ),
              ),
            ),
            if (campaigns.isNotEmpty)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: FilterPills<String?>(
                    options: [(null, 'All campaigns'), for (final c in campaigns) (c.id, c.title)],
                    isSelected: (id) => id == _campaignId,
                    onTap: (id) => setState(() => _campaignId = id),
                  ),
                ),
              ),
            ..._body(context, apps, all, query),
            const SliverToBoxAdapter(child: SizedBox(height: FloatingPillNav.reservedHeight + 12)),
          ],
        ),
      ),
    );
  }

  List<Widget> _body(BuildContext context, AsyncValue<List<Application>> apps, List<Application> all, ApplicantsQuery query) {
    final b = context.velvet;
    if (!apps.hasValue) {
      if (apps.hasError) {
        return <Widget>[
          SliverFillRemaining(
            hasScrollBody: false,
            child: ErrorView(error: apps.error!, onRetry: () => ref.invalidate(brandApplicationsProvider(query))),
          ),
        ];
      }
      return const <Widget>[SliverFillRemaining(hasScrollBody: false, child: LoadingView())];
    }
    final matches = <String, MatchScore>{
      for (final id in {for (final a in all) a.campaign.id}.take(20)) ...?ref.watch(applicantMatchesProvider(id)).value,
    };
    final list = all.where((a) => _groups[_group]!.contains(a.status)).toList();
    if (_byMatch) list.sort((x, y) => (matches[y.id]?.score ?? -1).compareTo(matches[x.id]?.score ?? -1));
    if (list.isEmpty) {
      return const <Widget>[
        SliverFillRemaining(
          hasScrollBody: false,
          child: EmptyState(
            icon: LucideIcons.users,
            image: AppImages.emptyApplicants,
            title: 'No applicants here',
            subtitle: 'New applications for your campaigns will show up here.',
          ),
        ),
      ];
    }
    return <Widget>[
      SliverList.builder(
        itemCount: list.length,
        itemBuilder: (_, i) {
          final a = list[i];
          return CreatorCard(
            creator: a.creator ?? const CreatorPublic(id: '', name: 'Creator', handle: ''),
            onTap: () => context.push(Routes.brandApplication(a.id)),
            footer: Row(
              children: [
                if (matches[a.id] != null) ...[MatchChip(match: matches[a.id]!, onTap: () => showWhyMatch(context, matches[a.id]!, title: a.creator?.name)), const SizedBox(width: 8)],
                Expanded(
                  child: Text(
                    a.campaign.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: b.onSurfaceVariant, fontSize: 13),
                  ),
                ),
                const SizedBox(width: 8),
                StatusChip(status: a.status),
                const SizedBox(width: 8),
                Text(fmtAgo(a.appliedAt), style: TextStyle(color: b.onSurfaceVariant, fontSize: 12)),
              ],
            ),
          );
        },
      ),
    ];
  }
}
