import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class CreditsScreen extends ConsumerWidget {
  const CreditsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final credits = ref.watch(creditsProvider);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Credits'),
      body: AsyncView<Credits>(
        value: credits,
        onRetry: () => ref.invalidate(creditsProvider),
        builder: (c) => GlassRefresh(
          onRefresh: () async => ref.invalidate(creditsProvider),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            children: [
              _Hero(credits: c),
              const SizedBox(height: 12),
              PillButton(key: const ValueKey('buy-credits'), label: 'Buy more credits', trailingIcon: LucideIcons.plus, onPressed: () => context.push(Routes.buyCredits)),
              const SizedBox(height: 12),
              const _HowItWorks(),
              const SizedBox(height: 8),
              const SectionHeader(title: 'History'),
              if (c.history.isEmpty)
                const EmptyState(icon: LucideIcons.sparkles, title: 'No activity yet', subtitle: 'Applications you send will show up here.')
              else
                GlassCard(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  blur: false,
                  child: Column(children: [for (final h in c.history) _HistoryRow(entry: h)]),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Hero extends StatelessWidget {
  final Credits credits;
  const _Hero({required this.credits});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final used = credits.monthlyFree == 0 ? 0.0 : (credits.usedThisMonth / credits.monthlyFree).clamp(0.0, 1.0);
    return GlassCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Balance', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
                const SizedBox(height: 4),
                CountUpText('${credits.balance}', style: tt.displaySmall),
                Text('of ${credits.monthlyFree} free this month', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                const SizedBox(height: 16),
                AnimatedProgress(value: used, minHeight: 8),
                const SizedBox(height: 8),
                Text('${credits.usedThisMonth} used', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                const SizedBox(height: 12),
                StatPill(icon: LucideIcons.calendarClock, label: 'Resets on ${fmtDate(credits.resetsOn)}'),
              ],
            ),
          ),
          Image.asset(
            AppImages.creditsCoins,
            width: 96,
            height: 96,
            errorBuilder: (_, __, ___) => Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(color: b.accentSoft, shape: BoxShape.circle),
              child: Icon(LucideIcons.sparkles, color: b.accent, size: 32),
            ),
          ),
        ],
      ),
    );
  }
}

class _HowItWorks extends StatelessWidget {
  const _HowItWorks();

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    Widget row(IconData i, String text) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
            child: Icon(i, size: 18, color: b.onSurface),
          ),
          const SizedBox(width: 12),
          Expanded(child: Text(text, style: tt.bodyMedium)),
        ],
      ),
    );
    return GlassCard(
      blur: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('How credits work', style: tt.titleLarge),
          const SizedBox(height: 8),
          row(LucideIcons.gift, 'Every creator gets free credits each month — no purchase needed.'),
          row(LucideIcons.send, 'Each application uses the credits shown on the campaign.'),
          row(LucideIcons.undo2, 'Withdraw before review and the credits come back.'),
          row(LucideIcons.refreshCw, 'Your allowance resets on the 1st of every month (IST).'),
        ],
      ),
    );
  }
}

class _HistoryRow extends StatelessWidget {
  final CreditEntry entry;
  const _HistoryRow({required this.entry});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final plus = entry.delta > 0;
    return AvatarListTile(
      leading: Container(
        width: 44,
        height: 44,
        decoration: BoxDecoration(color: plus ? b.accentSoft : b.surfaceMuted, shape: BoxShape.circle),
        child: Icon(plus ? LucideIcons.plus : LucideIcons.minus, size: 18, color: plus ? b.success : b.onSurface),
      ),
      title: entry.label,
      subtitle: fmtDate(entry.at),
      trailing: Text(
        '${plus ? '+' : ''}${entry.delta}',
        style: tt.titleMedium?.copyWith(color: plus ? b.success : b.onSurface, fontFeatures: const [FontFeature.tabularFigures()]),
      ),
    );
  }
}
