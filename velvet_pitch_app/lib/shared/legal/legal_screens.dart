import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../theme/velvet_tokens.dart';
import '../util/links.dart';
import '../widgets/async_view.dart';
import '../widgets/common.dart';
import '../widgets/velvet/velvet.dart';

typedef LegalSection = ({String heading, List<String> body});

const _terms = <LegalSection>[
  (
    heading: 'Using Velvet Pitch',
    body: [
      'Velvet Pitch connects brands with independent creators for paid and barter campaigns. By creating a brand account you confirm you are authorised to act for the business named in your signup and that the GSTIN you provided is accurate.',
    ],
  ),
  (
    heading: 'Campaigns and approvals',
    body: [
      'You are responsible for campaign briefs, deliverables and guidelines. Briefs must not request misleading claims and must follow ASCI influencer advertising guidelines, including clear disclosure.',
      'Approvals you make, or delegate to Velvet Pitch, are binding commitments to the selected creators for the agreed deliverables.',
    ],
  ),
  (
    heading: 'No off-platform contact',
    body: [
      'Creator contact details are never shared with brands. Attempts to move creators off-platform, including sharing phone numbers, emails, UPI IDs or messaging links in briefs or notes, are masked and may lead to suspension.',
    ],
  ),
  (
    heading: 'Fees, invoices and payments',
    body: [
      'Velvet Pitch charges an agency fee of 12–14% on paid campaigns and 8–15% on the declared value for barter campaigns. GST tax invoices are issued for every payable amount and are due by the date shown on the invoice.',
      'Payments are processed by our regulated payment partners. Refunds and credit notes follow the discrepancy and penalty policy shown in your billing section.',
    ],
  ),
  (
    heading: 'Content and reporting',
    body: [
      'Post metrics are collected through official platform APIs with creator consent and may differ slightly from figures shown inside each platform.',
    ],
  ),
  (heading: 'Contact', body: ['For questions about these terms, write to legal@velvetpitch.in.']),
];

const _privacy = <LegalSection>[
  (
    heading: 'What we collect',
    body: [
      'For brand accounts we collect your company name, GSTIN, work email, phone number, team member details, campaign content and billing records.',
      'We record security events such as sign-ins and device information to protect your account.',
    ],
  ),
  (
    heading: 'How we use it',
    body: [
      'We use your data to run campaigns, match creators, issue GST invoices, process payments, provide reports and keep the marketplace safe. We do not sell personal data.',
    ],
  ),
  (
    heading: 'Where it is stored',
    body: ['All personal data is stored and processed in India. Backups remain in India-based disaster recovery regions.'],
  ),
  (
    heading: 'Your rights under the DPDP Act, 2023',
    body: [
      'You can request access to, correction of, or erasure of your personal data, withdraw consent, and raise a grievance from Settings → Privacy & legal. We respond within the timelines required by law.',
    ],
  ),
  (
    heading: 'Grievance officer',
    body: [
      'Our grievance officer’s name and email are listed at the top of this page. Please include your registered email so we can verify your request.',
    ],
  ),
];

class LegalScreen extends ConsumerWidget {
  final bool privacy;
  const LegalScreen({super.key, required this.privacy});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final notice = privacy ? ref.watch(privacyNoticeProvider).value : null;
    final sections = privacy ? _privacy : _terms;
    return GradientScaffold(
      appBar: VelvetAppBar(title: privacy ? 'Privacy Policy' : 'Terms of Service'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 40),
        children: [
          Text('Last updated ${fmtDate(DateTime(2026, 11, 24))}', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
          const SizedBox(height: 12),
          if (notice != null)
            GlassCard(
              blur: false,
              margin: const EdgeInsets.only(bottom: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Current privacy notice version ${notice.version}', style: tt.titleSmall),
                  const SizedBox(height: 6),
                  Text('Grievance officer: ${notice.grievanceOfficer.name}', style: tt.bodyMedium),
                  TextButton(
                    onPressed: () => openExternal(context, 'mailto:${notice.grievanceOfficer.email}'),
                    child: Text(notice.grievanceOfficer.email, maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
                  if (notice.noticeUrl.isNotEmpty)
                    TextButton(
                      onPressed: () => openExternal(context, notice.noticeUrl),
                      child: const Text('Read the full privacy notice'),
                    ),
                ],
              ),
            ),
          GlassCard(
            blur: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final (i, s) in sections.indexed) ...[
                  if (i > 0) const SizedBox(height: 20),
                  Text(s.heading, style: tt.titleMedium),
                  for (final para in s.body) ...[
                    const SizedBox(height: 8),
                    Text(para, style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                  ],
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class PricingScreen extends ConsumerStatefulWidget {
  const PricingScreen({super.key});
  @override
  ConsumerState<PricingScreen> createState() => _PricingScreenState();
}

class _PricingScreenState extends ConsumerState<PricingScreen> {
  late String _audience = ref.read(sessionProvider).isCreator ? 'creator' : 'brand';
  String _period = 'monthly';

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final signedIn = ref.watch(sessionProvider.select((s) => s.isSignedIn));
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Pricing'),
      body: AsyncView<StoreCatalog>(
        value: ref.watch(catalogProvider),
        onRetry: () => ref.invalidate(catalogProvider),
        loading: const SkeletonList(count: 3, itemHeight: 200),
        builder: (c) {
          final plans = c.plans.where((p) => p.audience == 'all' || p.audience == _audience).toList()
            ..sort((a, b) => a.rank.compareTo(b.rank));
          final periods = {for (final p in plans) for (final pr in p.prices) pr.period}.toList();
          return ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 40),
            children: [
              const AccentTitle(lead: 'Plans that make you ', accent: 'shine'),
              const SizedBox(height: 6),
              Text(
                'Every plan includes protected contacts, trust scores and live post tracking.',
                style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
              ),
              const SizedBox(height: 14),
              SegmentedPills<String>(
                segments: const [('brand', 'For brands'), ('creator', 'For creators')],
                value: _audience,
                onChanged: (v) => setState(() => _audience = v),
              ),
              if (periods.length > 1) ...[
                const SizedBox(height: 10),
                FilterPills<String>(
                  padding: EdgeInsets.zero,
                  options: [for (final p in periods) (p, periodLabel(p))],
                  isSelected: (p) => p == _period,
                  onTap: (p) => setState(() => _period = p),
                ),
              ],
              const SizedBox(height: 8),
              if (plans.isEmpty)
                const EmptyState(icon: LucideIcons.crown, title: 'No plans yet', subtitle: 'Check back soon.')
              else
                for (final p in plans)
                  GlassCard(
                    key: ValueKey('pricing-${p.key}'),
                    blur: false,
                    margin: const EdgeInsets.only(top: 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(p.name, style: tt.titleLarge),
                        const SizedBox(height: 6),
                        Text(_price(p), style: tt.headlineSmall?.copyWith(color: b.accent)),
                        if (p.trialDays > 0)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text('${p.trialDays}-day free trial', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                          ),
                      ],
                    ),
                  ),
              const SizedBox(height: 16),
              PillButton(
                label: signedIn ? 'See plans' : 'Sign in to subscribe',
                trailingIcon: LucideIcons.arrowRight,
                onPressed: () => signedIn ? context.push(Routes.plans) : context.go(Routes.welcome),
              ),
            ],
          );
        },
      ),
    );
  }

  String _price(Plan p) {
    if (p.contactSales) return 'Contact sales';
    final pr = p.priceFor(_period) ?? (p.prices.isEmpty ? null : p.prices.first);
    if (pr == null || pr.pricePaise == 0) return 'Free';
    return '${formatPaise(pr.pricePaise)} / ${periodLabel(pr.period).toLowerCase()}';
  }
}

class LegalLinks extends StatelessWidget {
  const LegalLinks({super.key});

  @override
  Widget build(BuildContext context) {
    return Wrap(
      alignment: WrapAlignment.center,
      children: [
        TextButton(onPressed: () => context.push(Routes.pricing), child: const Text('Pricing')),
        TextButton(onPressed: () => context.push(Routes.terms), child: const Text('Terms')),
        TextButton(onPressed: () => context.push(Routes.privacy), child: const Text('Privacy')),
      ],
    );
  }
}

class LegalSettingsTiles extends StatelessWidget {
  const LegalSettingsTiles({super.key});

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      blur: false,
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Column(
        children: [
          for (final (icon, label, route) in const [
            (LucideIcons.crown, 'Pricing', Routes.pricing),
            (LucideIcons.fileText, 'Terms of Service', Routes.terms),
            (LucideIcons.shield, 'Privacy Policy', Routes.privacy),
          ])
            ListTile(
              leading: Icon(icon),
              title: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
              trailing: const Icon(LucideIcons.chevronRight, size: 18),
              onTap: () => context.push(route),
            ),
        ],
      ),
    );
  }
}
