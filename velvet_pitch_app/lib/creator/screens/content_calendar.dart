import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/util/links.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/velvet/velvet.dart';

enum _View { month, week, agenda }

DateTime _day(DateTime d) => DateTime(d.year, d.month, d.day);

bool _same(DateTime a, DateTime b) => a.year == b.year && a.month == b.month && a.day == b.day;

class ContentCalendarScreen extends ConsumerStatefulWidget {
  const ContentCalendarScreen({super.key});
  @override
  ConsumerState<ContentCalendarScreen> createState() => _ContentCalendarScreenState();
}

class _ContentCalendarScreenState extends ConsumerState<ContentCalendarScreen> {
  _View _view = _View.month;
  DateTime _focus = _day(DateTime.now());
  DateTime _selected = _day(DateTime.now());

  (DateTime, DateTime) get _range => switch (_view) {
    _View.month => (DateTime(_focus.year, _focus.month), DateTime(_focus.year, _focus.month + 1)),
    _View.week => () {
      final s = _focus.subtract(Duration(days: _focus.weekday - 1));
      return (s, s.add(const Duration(days: 7)));
    }(),
    _View.agenda => (_day(DateTime.now()), _day(DateTime.now()).add(const Duration(days: 90))),
  };

  void _shift(int dir) => setState(() {
    _focus = switch (_view) {
      _View.month => DateTime(_focus.year, _focus.month + dir),
      _View.week => _focus.add(Duration(days: 7 * dir)),
      _View.agenda => _focus,
    };
    if (_view == _View.month) _selected = _focus;
  });

  String get _title => switch (_view) {
    _View.month => DateFormat('MMMM yyyy').format(_focus),
    _View.week => '${DateFormat('d MMM').format(_range.$1)} – ${DateFormat('d MMM').format(_range.$2.subtract(const Duration(days: 1)))}',
    _View.agenda => 'Next 90 days',
  };

  Future<void> _edit({CalendarItem? item, DateTime? day}) async {
    final changed = await showGlassSheet<bool>(context, builder: (_) => _ItemSheet(item: item, day: day ?? _selected));
    if (changed == true) ref.invalidate(calendarRangeProvider);
  }

  Future<void> _toggleDone(CalendarItem i) async {
    try {
      await ref.read(creatorToolsRepositoryProvider).updateCalendarItem(i.id, {'done': !i.done});
      ref.invalidate(calendarRangeProvider);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  void _open(CalendarItem i) {
    if (i.isDeliverable) {
      if (i.applicationId != null) context.push(Routes.creatorApplication(i.applicationId!));
    } else {
      _edit(item: i);
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = _range;
    final value = ref.watch(calendarRangeProvider(r));
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'Content calendar',
        actions: [
          CircleIconButton(
            icon: LucideIcons.calendarSync,
            tooltip: 'Subscribe in calendar app',
            onPressed: () => showGlassSheet<void>(context, builder: (_) => const _SubscribeSheet()),
          ),
        ],
      ),
      floatingActionButton: Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: GlassFab(icon: LucideIcons.plus, tooltip: 'Add to calendar', onPressed: () => _edit()),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
            child: SegmentedPills<_View>(
              segments: const [(_View.month, 'Month'), (_View.week, 'Week'), (_View.agenda, 'Agenda')],
              value: _view,
              onChanged: (v) => setState(() {
                _view = v;
                _focus = _selected;
              }),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              children: [
                if (_view != _View.agenda) IconButton(icon: const Icon(LucideIcons.chevronLeft), tooltip: 'Previous', onPressed: () => _shift(-1)),
                Expanded(
                  child: AnimatedSwitcher(
                    duration: VelvetMotion.enterSmall,
                    child: Text(
                      _title,
                      key: ValueKey(_title),
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  ),
                ),
                if (_view != _View.agenda) IconButton(icon: const Icon(LucideIcons.chevronRight), tooltip: 'Next', onPressed: () => _shift(1)),
              ],
            ),
          ),
          Expanded(
            child: AsyncView<List<CalendarItem>>(
              value: value,
              onRetry: () => ref.invalidate(calendarRangeProvider(r)),
              builder: (items) => GlassRefresh(
                onRefresh: () async {
                  ref.invalidate(calendarRangeProvider(r));
                  await ref.read(calendarRangeProvider(r).future);
                },
                child: switch (_view) {
                  _View.month => _month(items),
                  _View.week => _grouped(items, [for (var i = 0; i < 7; i++) r.$1.add(Duration(days: i))], showEmpty: true),
                  _View.agenda => _grouped(items, {for (final i in items) _day(i.startsAt)}.toList()..sort(), showEmpty: false),
                },
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _month(List<CalendarItem> items) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final first = DateTime(_focus.year, _focus.month);
    final lead = first.weekday - 1;
    final days = DateTime(_focus.year, _focus.month + 1, 0).day;
    final cells = ((lead + days) / 7).ceil() * 7;
    final dayItems = items.where((i) => _same(i.startsAt, _selected)).toList();
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 120),
      children: [
        GlassCard(
          padding: const EdgeInsets.all(10),
          child: Column(
            children: [
              Row(
                children: [
                  for (final d in const ['M', 'T', 'W', 'T', 'F', 'S', 'S'])
                    Expanded(
                      child: Center(child: Text(d, style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant))),
                    ),
                ],
              ),
              const SizedBox(height: 6),
              for (var w = 0; w < cells / 7; w++)
                Row(
                  children: [
                    for (var c = 0; c < 7; c++)
                      Expanded(
                        child: () {
                          final n = w * 7 + c - lead + 1;
                          if (n < 1 || n > days) return const SizedBox(height: 46);
                          final date = DateTime(_focus.year, _focus.month, n);
                          return _DayCell(
                            date: date,
                            selected: _same(date, _selected),
                            today: _same(date, DateTime.now()),
                            items: items.where((i) => _same(i.startsAt, date)).toList(),
                            onTap: () => setState(() => _selected = date),
                          );
                        }(),
                      ),
                  ],
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(child: Text(DateFormat('EEEE, d MMM').format(_selected), style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis)),
            TextButton.icon(onPressed: () => _edit(day: _selected), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add')),
          ],
        ),
        if (dayItems.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Text('Nothing planned. Tap + to add a post or reminder.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
          )
        else
          ...StaggerIn.list([for (final i in dayItems) _ItemTile(item: i, onTap: () => _open(i), onToggle: () => _toggleDone(i))]),
      ],
    );
  }

  Widget _grouped(List<CalendarItem> items, List<DateTime> days, {required bool showEmpty}) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    if (!showEmpty && items.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(20),
        children: const [
          EmptyState(icon: LucideIcons.calendarDays, title: 'Your calendar is clear', subtitle: 'Plan posts and reminders — deliverables from campaigns show up automatically.'),
        ],
      );
    }
    final children = <Widget>[];
    for (final d in days) {
      final list = items.where((i) => _same(i.startsAt, d)).toList();
      if (list.isEmpty && !showEmpty) continue;
      children.add(
        Padding(
          padding: const EdgeInsets.only(top: 14, bottom: 6),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  DateFormat('EEE, d MMM').format(d),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: tt.labelLarge?.copyWith(color: _same(d, DateTime.now()) ? b.accent : b.onSurfaceVariant),
                ),
              ),
              if (showEmpty)
                IconButton(icon: const Icon(LucideIcons.plus, size: 18), tooltip: 'Add', visualDensity: VisualDensity.compact, onPressed: () => _edit(day: d)),
            ],
          ),
        ),
      );
      if (list.isEmpty) {
        children.add(Text('—', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)));
      }
      for (final i in list) {
        children.add(_ItemTile(item: i, onTap: () => _open(i), onToggle: () => _toggleDone(i)));
      }
    }
    return ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 120), children: StaggerIn.list(children));
  }
}

class _DayCell extends StatelessWidget {
  final DateTime date;
  final bool selected;
  final bool today;
  final List<CalendarItem> items;
  final VoidCallback onTap;
  const _DayCell({required this.date, required this.selected, required this.today, required this.items, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final t = context.tokens;
    final tt = Theme.of(context).textTheme;
    return Semantics(
      button: true,
      selected: selected,
      label: '${DateFormat('d MMMM').format(date)}, ${items.length} items',
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: AnimatedContainer(
          duration: VelvetMotion.enterSmall,
          height: 46,
          margin: const EdgeInsets.all(2),
          decoration: BoxDecoration(
            color: selected ? b.primary.withValues(alpha: 0.18) : Colors.transparent,
            borderRadius: BorderRadius.circular(14),
            border: today ? Border.all(color: b.accent, width: 1.4) : null,
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              FittedBox(
                child: Text('${date.day}', style: tt.labelLarge?.copyWith(fontWeight: selected ? FontWeight.w800 : FontWeight.w500)),
              ),
              const SizedBox(height: 3),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (final i in items.take(3))
                    Container(
                      width: 5,
                      height: 5,
                      margin: const EdgeInsets.symmetric(horizontal: 1),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i.isDeliverable ? t.warning.color : (i.source == 'reminder' ? t.info.color : b.accent),
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ItemTile extends StatelessWidget {
  final CalendarItem item;
  final VoidCallback onTap;
  final VoidCallback onToggle;
  const _ItemTile({required this.item, required this.onTap, required this.onToggle});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final t = context.tokens;
    final tt = Theme.of(context).textTheme;
    final i = item;
    final deliverable = i.isDeliverable;
    final color = deliverable ? t.warning.color : (i.source == 'reminder' ? t.info.color : b.accent);
    final time = i.allDay ? 'All day' : DateFormat('h:mm a').format(i.startsAt.toLocal());
    final sub = [
      time,
      if (deliverable) 'Deliverable${i.brandName == null ? '' : ' · ${i.brandName}'}' else if (i.source == 'reminder') 'Reminder' else 'Planned post',
      if ((i.platform ?? '').isNotEmpty) i.platform!,
      if (i.remindAt != null) 'Reminder set',
    ].join(' · ');
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: GlassCard(
        blur: false,
        radius: 20,
        padding: const EdgeInsets.fromLTRB(14, 10, 8, 10),
        color: deliverable ? t.warning.container.withValues(alpha: 0.55) : null,
        onTap: onTap,
        child: Row(
          children: [
            Container(width: 4, height: 38, decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(4))),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    i.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: tt.titleSmall?.copyWith(decoration: i.done ? TextDecoration.lineThrough : null),
                  ),
                  const SizedBox(height: 2),
                  Text(sub, maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                ],
              ),
            ),
            const SizedBox(width: 6),
            if (deliverable)
              Padding(
                padding: const EdgeInsets.all(10),
                child: Icon(LucideIcons.lock, size: 16, color: b.onSurfaceVariant, semanticLabel: 'Read-only deliverable'),
              )
            else
              GlassCheckbox(value: i.done, onChanged: (_) => onToggle(), semanticLabel: 'Mark done'),
            const SizedBox(width: 6),
          ],
        ),
      ),
    );
  }
}

class _ItemSheet extends ConsumerStatefulWidget {
  final CalendarItem? item;
  final DateTime day;
  const _ItemSheet({this.item, required this.day});
  @override
  ConsumerState<_ItemSheet> createState() => _ItemSheetState();
}

class _ItemSheetState extends ConsumerState<_ItemSheet> {
  late final _title = TextEditingController(text: widget.item?.title ?? '');
  late final _notes = TextEditingController(text: widget.item?.notes ?? '');
  late String _kind = widget.item?.source ?? 'planned_post';
  late String? _platform = widget.item?.platform;
  late DateTime _date = widget.item?.startsAt.toLocal() ?? DateTime(widget.day.year, widget.day.month, widget.day.day, 18);
  late bool _allDay = widget.item?.allDay ?? false;
  late int? _remind = widget.item?.remindMinutesBefore;
  bool _busy = false;

  static const _remindOptions = [(null, 'None'), (15, '15 min'), (60, '1 hour'), (1440, '1 day')];

  @override
  void dispose() {
    _title.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final d = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime.now().subtract(const Duration(days: 365)),
      lastDate: DateTime.now().add(const Duration(days: 730)),
    );
    if (d != null) setState(() => _date = DateTime(d.year, d.month, d.day, _date.hour, _date.minute));
  }

  Future<void> _pickTime() async {
    final t = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(_date));
    if (t != null) setState(() => _date = DateTime(_date.year, _date.month, _date.day, t.hour, t.minute));
  }

  Future<void> _save() async {
    final title = _title.text.trim();
    if (title.isEmpty) {
      showSnack(context, 'Add a title');
      return;
    }
    setState(() => _busy = true);
    final repo = ref.read(creatorToolsRepositoryProvider);
    final starts = _allDay ? DateTime(_date.year, _date.month, _date.day) : _date;
    final notes = _notes.text.trim();
    try {
      if (widget.item == null) {
        await repo.createCalendarItem(
          CalendarDraft(
            title: title,
            notes: notes.isEmpty ? null : notes,
            kind: _kind,
            platform: _platform,
            startsAt: starts,
            allDay: _allDay,
            remindMinutesBefore: _remind,
          ),
        );
      } else {
        await repo.updateCalendarItem(widget.item!.id, {
          'title': title,
          'notes': notes.isEmpty ? null : notes,
          'kind': _kind,
          'platform': _platform,
          'startsAt': tsOut(starts),
          'allDay': _allDay,
          'remindMinutesBefore': _remind,
        });
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showError(context, e);
      }
    }
  }

  Future<void> _delete() async {
    setState(() => _busy = true);
    try {
      await ref.read(creatorToolsRepositoryProvider).deleteCalendarItem(widget.item!.id);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(widget.item == null ? 'Add to calendar' : 'Edit entry', style: tt.headlineSmall),
          const SizedBox(height: 14),
          SegmentedPills<String>(
            segments: const [('planned_post', 'Planned post'), ('reminder', 'Reminder')],
            value: _kind,
            onChanged: (v) => setState(() => _kind = v),
          ),
          const SizedBox(height: 12),
          PillInput(controller: _title, hint: 'Title', leadingIcon: LucideIcons.pencil, textCapitalization: TextCapitalization.sentences),
          const SizedBox(height: 10),
          PillInput(controller: _notes, hint: 'Notes (optional)', maxLines: 3, textCapitalization: TextCapitalization.sentences),
          if (_kind == 'planned_post') ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final p in const [('instagram', 'Instagram'), ('youtube', 'YouTube'), ('other', 'Other')])
                  GlassChip(label: p.$2, selected: _platform == p.$1, onTap: () => setState(() => _platform = _platform == p.$1 ? null : p.$1)),
              ],
            ),
          ],
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              GlassChip(label: DateFormat('EEE, d MMM yyyy').format(_date), icon: LucideIcons.calendar, onTap: _pickDate),
              if (!_allDay) GlassChip(label: DateFormat('h:mm a').format(_date), icon: LucideIcons.clock, onTap: _pickTime),
            ],
          ),
          GlassSwitchTile(
            value: _allDay,
            onChanged: (v) => setState(() => _allDay = v),
            title: const Text('All day'),
            contentPadding: EdgeInsets.zero,
          ),
          Text('Remind me before', style: tt.labelLarge),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final o in _remindOptions) GlassChip(label: o.$2, selected: _remind == o.$1, onTap: () => setState(() => _remind = o.$1))],
          ),
          const SizedBox(height: 18),
          GlassButton(label: 'Save', trailingIcon: LucideIcons.check, loading: _busy, onPressed: _busy ? null : _save),
          if (widget.item != null) ...[
            const SizedBox(height: 8),
            GlassButton(label: 'Delete', secondary: true, trailingIcon: LucideIcons.trash2, onPressed: _busy ? null : _delete),
          ],
        ],
      ),
    );
  }
}

class _SubscribeSheet extends ConsumerStatefulWidget {
  const _SubscribeSheet();
  @override
  ConsumerState<_SubscribeSheet> createState() => _SubscribeSheetState();
}

class _SubscribeSheetState extends ConsumerState<_SubscribeSheet> {
  bool _rotating = false;

  Future<void> _rotate() async {
    setState(() => _rotating = true);
    try {
      await ref.read(creatorToolsRepositoryProvider).rotateCalendarFeed();
      ref.invalidate(calendarFeedProvider);
      if (mounted) showSnack(context, 'New link created — the old one stops working');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _rotating = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
      child: AsyncView<CalendarFeed>(
        value: ref.watch(calendarFeedProvider),
        onRetry: () => ref.invalidate(calendarFeedProvider),
        builder: (f) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Subscribe in Google / Apple Calendar', style: tt.headlineSmall),
            const SizedBox(height: 8),
            Text(
              'Add this private link as a calendar subscription. Deliverables and planned posts stay in sync.',
              style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant),
            ),
            const SizedBox(height: 14),
            GlassCard(
              blur: false,
              radius: 18,
              padding: const EdgeInsets.all(14),
              child: SelectableText(f.url, style: tt.bodySmall),
            ),
            const SizedBox(height: 14),
            GlassButton(
              label: 'Copy link',
              leadingIcon: LucideIcons.copy,
              trailingIcon: null,
              onPressed: () async {
                await Clipboard.setData(ClipboardData(text: f.url));
                if (context.mounted) showSnack(context, 'Link copied');
              },
            ),
            const SizedBox(height: 8),
            GlassButton(label: 'Open in calendar app', secondary: true, trailingIcon: LucideIcons.externalLink, onPressed: () => openExternal(context, f.webcalUrl)),
            const SizedBox(height: 8),
            GlassButton(
              label: 'Rotate link',
              secondary: true,
              trailingIcon: LucideIcons.rotateCw,
              loading: _rotating,
              onPressed: _rotating ? null : _rotate,
            ),
          ],
        ),
      ),
    );
  }
}
