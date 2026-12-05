import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../assets/app_images.dart';
import '../theme/velvet_tokens.dart';
import 'velvet/velvet.dart';

class VelvetLogo extends StatelessWidget {
  final double size;
  final bool showText;
  const VelvetLogo({super.key, this.size = 32, this.showText = true});
  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Flexible(child: FittedBox(fit: BoxFit.scaleDown, child: VelvetMonogram(size: size))),
        if (showText) ...[
          SizedBox(width: size * 0.3),
          Flexible(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: VelvetWordmark(size: size * 0.95),
            ),
          ),
        ],
      ],
    );
  }
}

class SectionHeader extends StatelessWidget {
  final String title;
  final String? action;
  final VoidCallback? onAction;
  const SectionHeader({super.key, required this.title, this.action, this.onAction});
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Flexible(child: Text(title, style: Theme.of(context).textTheme.titleLarge)),
          if (action != null)
            GlassButton(
              label: action!,
              onPressed: onAction,
              secondary: true,
              compact: true,
              expand: false,
              trailingIcon: null,
              blur: false,
            ),
        ],
      ),
    );
  }
}

class StatusChip extends StatelessWidget {
  final String status;
  const StatusChip({super.key, required this.status});
  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final map = <String, (SemanticColor, String)>{
      'applied': (t.info, 'Applied'),
      'under_review': (t.info, 'Under review'),
      'shortlisted': (t.warning, 'Shortlisted'),
      'content_submitted': (t.barter, 'Content submitted'),
      'live': (t.success, 'Live'),
      'completed': (t.success, 'Completed'),
      'rejected': (t.danger, 'Rejected'),
      'withdrawn': (t.neutral, 'Withdrawn'),
      'draft': (t.neutral, 'Draft'),
      'pending_review': (t.warning, 'In review'),
      'paused': (t.warning, 'Paused'),
      'cancelled': (t.neutral, 'Cancelled'),
      'paid': (t.success, 'Paid'),
      'pending': (t.warning, 'Pending'),
      'processing': (t.info, 'Processing'),
      'queued': (t.neutral, 'Queued'),
      'failed': (t.danger, 'Failed'),
      'reversed': (t.danger, 'Reversed'),
      'on_hold': (t.warning, 'On hold'),
      'void': (t.neutral, 'Void'),
      'verified': (t.success, 'Verified'),
      'not_started': (t.neutral, 'Not started'),
      'skipped': (t.neutral, 'Skipped'),
      'barter': (t.barter, 'Barter'),
    };
    final entry = map[status.toLowerCase()] ?? (t.neutral, status);
    final sc = entry.$1;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: sc.container, borderRadius: BorderRadius.circular(999)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: sc.color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              entry.$2,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: sc.onContainer, fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

class TypeBadge extends StatelessWidget {
  final String type;
  const TypeBadge({super.key, required this.type});
  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final isPaid = type.toLowerCase() == 'paid';
    final sc = isPaid ? t.paid : t.barter;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: sc.container, borderRadius: BorderRadius.circular(999)),
      child: Text(
        isPaid ? 'Paid' : 'Barter',
        style: TextStyle(color: sc.onContainer, fontSize: 12, fontWeight: FontWeight.w600),
      ),
    );
  }
}

class TrustBadge extends StatelessWidget {
  final int score;
  const TrustBadge({super.key, required this.score});
  @override
  Widget build(BuildContext context) {
    final sc = context.tokens.trust(score);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: sc.container, borderRadius: BorderRadius.circular(999)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(LucideIcons.badgeCheck, color: sc.color, size: 14),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              'Trust $score',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: sc.onContainer, fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

class Avatar extends StatelessWidget {
  final String? url;
  final String? fallback;
  final double radius;
  final String? fallbackAsset;
  const Avatar({super.key, this.url, this.fallback, this.radius = 22, this.fallbackAsset});
  @override
  Widget build(BuildContext context) {
    return VelvetImage(
      url: url,
      fallback: fallbackAsset ?? AppImages.avatarCreatorDefault,
      width: radius * 2,
      height: radius * 2,
      alignment: Alignment.topCenter,
      borderRadius: BorderRadius.circular(radius),
    );
  }
}

class StatTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final Color? color;
  const StatTile({super.key, required this.icon, required this.label, required this.value, this.color});
  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return GlassCard(
      padding: const EdgeInsets.all(16),
      radius: 24,
      blur: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          GlassIconWell(icon: icon, color: color ?? b.onSurface),
          const SizedBox(height: 8),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: CountUpText(value, maxLines: 1, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(color: b.onSurfaceVariant, fontSize: 12),
          ),
        ],
      ),
    );
  }
}

class EmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final Widget? action;
  final String? image;
  const EmptyState({super.key, this.icon = LucideIcons.inbox, required this.title, required this.subtitle, this.action, this.image});
  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final iconCircle = GlassIconWell(icon: icon, color: b.onSurfaceVariant, size: 96, iconSize: 40);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: StaggerIn.list([
            PopIn(
              child: image != null
                  ? Image.asset(image!, width: 180, height: 180, fit: BoxFit.contain, errorBuilder: (_, __, ___) => iconCircle)
                  : iconCircle,
            ),
            const SizedBox(height: 16),
            Text(title, textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 6),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
            if (action != null) ...[const SizedBox(height: 16), action!],
          ]),
        ),
      ),
    );
  }
}

class PrimaryButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool expand;
  final bool loading;
  const PrimaryButton({super.key, required this.label, this.onPressed, this.icon, this.expand = true, this.loading = false});
  @override
  Widget build(BuildContext context) {
    if (context.tokens.isVelvet) {
      return PillButton(
        label: label,
        onPressed: onPressed,
        trailingIcon: icon ?? LucideIcons.arrowUpRight,
        loading: loading,
        expand: expand,
      );
    }
    final btn = FilledButton.icon(onPressed: loading ? null : onPressed, icon: Icon(icon ?? LucideIcons.arrowRight), label: Text(label));
    return expand ? SizedBox(width: double.infinity, child: btn) : btn;
  }
}

class VelvetSheet extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  const VelvetSheet({super.key, required this.child, this.padding = const EdgeInsets.fromLTRB(20, 12, 20, 24)});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: VelvetGlass.cardSurface(context),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
      ),
      padding: padding.add(EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom)),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [const GlassSheetHandle(), const SizedBox(height: 10), child],
        ),
      ),
    );
  }
}

class ConfirmSheet extends StatelessWidget {
  final String title;
  final String body;
  final String confirmLabel;
  final VoidCallback onConfirm;
  const ConfirmSheet({super.key, required this.title, required this.body, required this.confirmLabel, required this.onConfirm});
  @override
  Widget build(BuildContext context) {
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 8),
          Text(body, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
          const SizedBox(height: 20),
          PillButton(
            label: confirmLabel,
            trailingIcon: LucideIcons.check,
            onPressed: () {
              Navigator.pop(context);
              onConfirm();
            },
          ),
          const SizedBox(height: 8),
          PillButton(label: 'Cancel', secondary: true, trailingIcon: LucideIcons.x, onPressed: () => Navigator.pop(context)),
        ],
      ),
    );
  }
}

String formatInr(num v) {
  final s = v.round().toString();
  final buf = StringBuffer();
  final rev = s.split('').reversed.toList();
  for (int i = 0; i < rev.length; i++) {
    buf.write(rev[i]);
    if (i == 2 && i != rev.length - 1) {
      buf.write(',');
    } else if (i > 2 && (i - 2) % 2 == 0 && i != rev.length - 1) {
      buf.write(',');
    }
  }
  return '₹${buf.toString().split('').reversed.join()}';
}

String formatCount(num v) {
  if (v >= 1e7) return '${(v / 1e7).toStringAsFixed(1)}Cr';
  if (v >= 1e5) return '${(v / 1e5).toStringAsFixed(1)}L';
  if (v >= 1000) return '${(v / 1000).toStringAsFixed(1)}K';
  return v.toString();
}

String formatPaise(num paise) {
  final rupees = paise / 100;
  if (paise % 100 == 0) return formatInr(rupees);
  final whole = formatInr(rupees.truncate());
  final frac = (paise.abs() % 100).toInt().toString().padLeft(2, '0');
  return '$whole.$frac';
}

String fmtDate(DateTime? d) => d == null ? '—' : DateFormat('d MMM yyyy').format(d.toLocal());

String fmtDay(DateTime? d) => d == null ? '—' : DateFormat('d MMM').format(d.toLocal());

String fmtAgo(DateTime? d) {
  if (d == null) return '';
  final diff = DateTime.now().difference(d.toLocal());
  if (diff.isNegative || diff.inMinutes < 1) return 'now';
  if (diff.inHours < 1) return '${diff.inMinutes}m';
  if (diff.inDays < 1) return '${diff.inHours}h';
  if (diff.inDays < 7) return '${diff.inDays}d';
  return fmtDay(d);
}
