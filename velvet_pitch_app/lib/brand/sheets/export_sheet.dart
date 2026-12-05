import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'package:velvet_pitch_app/core/jobs/job_runner.dart';
import 'package:velvet_pitch_app/core/providers/providers.dart';
import 'package:velvet_pitch_app/shared/theme/velvet_tokens.dart';
import 'package:velvet_pitch_app/shared/widgets/velvet/velvet.dart';
import 'package:velvet_pitch_app/shared/widgets/common.dart';

class ExportSheet extends ConsumerStatefulWidget {
  final String scope;
  final String? campaignId;
  const ExportSheet({super.key, required this.scope, this.campaignId});

  static Future<void> show(BuildContext c, {required String scope, String? campaignId}) => showModalBottomSheet<void>(
    context: c,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (_) => ExportSheet(scope: scope, campaignId: campaignId),
  );

  @override
  ConsumerState<ExportSheet> createState() => _ExportSheetState();
}

class _ExportSheetState extends ConsumerState<ExportSheet> {
  String _fmt = 'xlsx';
  String _range = '30d';
  late final Map<String, ({String label, bool on})> _fields = widget.scope == 'brand_applicants'
      ? {
          'creatorName': (label: 'Creator name', on: true),
          'handle': (label: 'Handle', on: true),
          'category': (label: 'Category', on: true),
          'followers': (label: 'Followers', on: true),
          'views': (label: 'Views', on: true),
          'engagementRate': (label: 'Engagement %', on: true),
          'liveLink': (label: 'Live link', on: true),
          'status': (label: 'Status', on: true),
          'trustScore': (label: 'Trust score', on: false),
          'payoutAmount': (label: 'Payout amount', on: false),
        }
      : {
          'title': (label: 'Campaign', on: true),
          'reach': (label: 'Reach', on: true),
          'engagement': (label: 'Engagement', on: true),
          'ctr': (label: 'CTR', on: true),
          'posts': (label: 'Posts', on: true),
          'cpe': (label: 'Cost per engagement', on: true),
          'spend': (label: 'Spend', on: false),
        };
  bool _busy = false;

  Future<void> _export() async {
    final fields = [
      for (final e in _fields.entries)
        if (e.value.on) e.key,
    ];
    setState(() => _busy = true);
    await runJob(
      context,
      ref,
      title: 'Export',
      start: () => ref
          .read(brandReportsRepositoryProvider)
          .export(
            scope: widget.scope,
            format: _fmt,
            range: _range,
            fields: fields,
            filters: widget.campaignId == null ? null : {'campaignId': widget.campaignId},
          ),
    );
    if (!mounted) return;
    setState(() => _busy = false);
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final anyField = _fields.values.any((f) => f.on);
    return VelvetSheet(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.8),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(widget.scope == 'brand_applicants' ? 'Export applicants' : 'Export campaign data', style: tt.headlineSmall),
              const SizedBox(height: 16),
              Text('Format', style: tt.labelLarge),
              const SizedBox(height: 8),
              FilterPills<String>(
                padding: EdgeInsets.zero,
                options: const [('xlsx', 'XLSX'), ('csv', 'CSV'), ('pdf', 'PDF')],
                isSelected: (f) => f == _fmt,
                onTap: (f) => setState(() => _fmt = f),
              ),
              const SizedBox(height: 16),
              Text('Date range', style: tt.labelLarge),
              const SizedBox(height: 8),
              FilterPills<String>(
                padding: EdgeInsets.zero,
                options: const [('7d', '7 days'), ('30d', '30 days'), ('90d', '90 days'), ('all', 'All time')],
                isSelected: (r) => r == _range,
                onTap: (r) => setState(() => _range = r),
              ),
              const SizedBox(height: 16),
              Text('Fields', style: tt.labelLarge),
              const SizedBox(height: 4),
              for (final k in _fields.keys)
                CheckboxListTile(
                  value: _fields[k]!.on,
                  onChanged: (v) => setState(() => _fields[k] = (label: _fields[k]!.label, on: v ?? false)),
                  title: Text(_fields[k]!.label, style: tt.bodyLarge?.copyWith(color: b.onSurface)),
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                ),
              const SizedBox(height: 12),
              PillButton(
                label: 'Download ${_fmt.toUpperCase()}',
                trailingIcon: LucideIcons.download,
                loading: _busy,
                onPressed: anyField ? _export : null,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
