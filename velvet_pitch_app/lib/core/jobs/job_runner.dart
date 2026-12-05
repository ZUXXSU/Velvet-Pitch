import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';

import '../../shared/util/feedback.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../models/models.dart';
import '../providers/providers.dart';
import '../repositories/repositories.dart';

Future<Job?> runJob(BuildContext context, WidgetRef ref, {required String title, required Future<String> Function() start}) async {
  final String jobId;
  try {
    jobId = await start();
  } catch (e) {
    if (context.mounted) showError(context, e);
    return null;
  }
  if (!context.mounted) return null;
  return showModalBottomSheet<Job>(
    context: context,
    isDismissible: false,
    backgroundColor: Colors.transparent,
    builder: (_) => _JobSheet(title: title, jobId: jobId, jobs: ref.read(jobsRepositoryProvider)),
  );
}

class _JobSheet extends StatefulWidget {
  final String title;
  final String jobId;
  final JobsRepository jobs;
  const _JobSheet({required this.title, required this.jobId, required this.jobs});
  @override
  State<_JobSheet> createState() => _JobSheetState();
}

class _JobSheetState extends State<_JobSheet> {
  Job? _job;
  Object? _error;
  Timer? _timer;
  int _polls = 0;

  @override
  void initState() {
    super.initState();
    _poll();
  }

  Future<void> _poll() async {
    try {
      final job = await widget.jobs.get(widget.jobId);
      if (!mounted) return;
      setState(() => _job = job);
      if (!job.isFinished && _polls++ < 60) {
        _timer = Timer(const Duration(milliseconds: 1500), _poll);
      } else if (!job.isFinished) {
        setState(() => _error = 'Still working — we\'ll notify you when it\'s ready.');
      }
    } catch (e) {
      if (mounted) setState(() => _error = errorMessage(e));
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final job = _job;
    final done = job?.isDone ?? false;
    final failed = (job?.isFailed ?? false) || _error != null;
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(widget.title, style: tt.headlineSmall),
          const SizedBox(height: 16),
          Row(
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
                child: done
                    ? Icon(LucideIcons.check, color: b.success)
                    : failed
                    ? Icon(LucideIcons.alertTriangle, color: b.live)
                    : const Padding(padding: EdgeInsets.all(14), child: LoadingDots()),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Text(
                  done
                      ? 'Ready'
                      : failed
                      ? (job?.error ?? _error?.toString() ?? 'Failed')
                      : 'Generating… this usually takes a few seconds.',
                  style: tt.bodyLarge,
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          if (done && job!.resultUrl != null) ...[
            PillButton(label: 'Open', trailingIcon: LucideIcons.externalLink, onPressed: () => openExternal(context, job.resultUrl!)),
            const SizedBox(height: 8),
            PillButton(
              label: 'Share',
              secondary: true,
              trailingIcon: LucideIcons.share2,
              onPressed: () => SharePlus.instance.share(ShareParams(text: job.resultUrl!, subject: widget.title)),
            ),
            const SizedBox(height: 8),
          ],
          PillButton(
            label: done || failed ? 'Done' : 'Run in background',
            secondary: true,
            trailingIcon: LucideIcons.x,
            onPressed: () => Navigator.pop(context, job),
          ),
        ],
      ),
    );
  }
}
