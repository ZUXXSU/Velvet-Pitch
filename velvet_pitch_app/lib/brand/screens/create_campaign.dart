import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../core/uploads/upload_helper.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';
import '../sheets/request_velvet_sheet.dart';
import 'ai_brief_sheet.dart';
import 'my_pages.dart';

class CreateCampaignScreen extends ConsumerStatefulWidget {
  final String? campaignType;
  const CreateCampaignScreen({super.key, this.campaignType});
  @override
  ConsumerState<CreateCampaignScreen> createState() => _CreateCampaignScreenState();
}

class _CreateCampaignScreenState extends ConsumerState<CreateCampaignScreen> {
  int _step = 0;
  late String _type = widget.campaignType == 'barter' ? 'barter' : 'paid';
  String _contentType = 'reel';
  final _title = TextEditingController();
  String? _pageId;
  final _value = TextEditingController();
  final _deliverable = TextEditingController();
  final _guide = TextEditingController();
  final _minEng = TextEditingController();
  final _minFollowers = TextEditingController();
  final List<String> _deliverables = [];
  int _slots = 5;
  DateTime _deadline = DateTime.now().add(const Duration(days: 30));
  String? _category;
  final Set<String> _tiers = {};
  final Set<String> _languages = {};
  final Set<String> _locations = {};
  UploadedFile? _cover;
  bool _uploading = false;
  String? _saving;
  String? _error;

  static const _steps = ['Basics', 'Budget', 'Deliverables', 'Criteria', 'Guidelines', 'Review'];
  static const _contentTypes = [('reel', 'Reel'), ('post', 'Post'), ('video', 'Video'), ('story', 'Story'), ('mixed', 'Mixed')];

  @override
  void dispose() {
    for (final c in [_title, _value, _deliverable, _guide, _minEng, _minFollowers]) {
      c.dispose();
    }
    super.dispose();
  }

  int get _valuePaise => ((double.tryParse(_value.text.replaceAll(',', '').trim()) ?? 0) * 100).round();

  String? _validate(int step) => switch (step) {
    0 => _title.text.trim().length < 4 ? 'Give your campaign a title (at least 4 characters).' : null,
    1 =>
      _valuePaise <= 0
          ? (_type == 'paid' ? 'Enter a budget.' : 'Enter the product value.')
          : _slots < 1
          ? 'At least one slot is required.'
          : null,
    2 => _deliverables.isEmpty ? 'Add at least one deliverable.' : null,
    3 => _category == null ? 'Pick a category.' : null,
    _ => null,
  };

  void _next() {
    final e = _validate(_step);
    setState(() => _error = e);
    if (e == null && _step < _steps.length - 1) setState(() => _step++);
  }

  void _back() {
    if (_step == 0) {
      context.pop();
    } else {
      setState(() {
        _error = null;
        _step--;
      });
    }
  }

  Future<void> _pickCover() async {
    setState(() => _uploading = true);
    final f = await chooseAndUpload(context, ref, purpose: UploadPurpose.campaignCover);
    if (!mounted) return;
    setState(() {
      _uploading = false;
      if (f != null) _cover = f;
    });
  }

  Future<void> _writeWithAi() async {
    final brief = await AiBriefSheet.show(context, initialProduct: _title.text.trim(), deliverables: List.of(_deliverables), budgetPaise: _type == 'paid' ? _valuePaise : null);
    if (brief == null || !mounted) return;
    setState(() {
      if (brief.title.isNotEmpty) _title.text = brief.title;
      if (brief.guidelines.isNotEmpty) _guide.text = brief.guidelines;
      if (brief.deliverables.isNotEmpty) {
        _deliverables
          ..clear()
          ..addAll(brief.deliverables);
      }
      _error = null;
    });
  }

  Future<void> _submit({required bool publish}) async {
    for (var i = 0; i < 4; i++) {
      final e = _validate(i);
      if (e != null) {
        setState(() {
          _step = i;
          _error = e;
        });
        return;
      }
    }
    setState(() => _saving = publish ? 'publish' : 'draft');
    final draft = CampaignDraft(
      title: _title.text.trim(),
      type: _type,
      contentType: _contentType,
      budgetPaise: _type == 'paid' ? _valuePaise : null,
      productValuePaise: _type == 'barter' ? _valuePaise : null,
      deliverables: List.of(_deliverables),
      slots: _slots,
      deadline: _deadline,
      guidelines: _guide.text.trim(),
      criteria: CampaignCriteria(
        category: _category,
        tiers: _tiers.toList(),
        languages: _languages.toList(),
        locations: _locations.toList(),
        minEngagement: double.tryParse(_minEng.text.trim()),
        minFollowers: int.tryParse(_minFollowers.text.trim()),
      ),
      coverKey: _cover?.key,
      publish: publish,
      pageId: _pageId ?? ref.read(activePageProvider)?.id,
    );
    try {
      final created = await ref.read(brandCampaignsRepositoryProvider).create(draft);
      ref.invalidate(brandCampaignsProvider);
      if (!mounted) return;
      showSuccess(context, publish ? 'Campaign submitted' : 'Draft saved');
      context.pushReplacement(Routes.brandCampaign(created.id));
    } catch (e) {
      if (mounted) {
        setState(() => _saving = null);
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'New campaign',
        onBack: _back,
        showBack: true,
        actions: [
          CircleIconButton(
            icon: LucideIcons.headphones,
            tooltip: 'Ask Velvet Pitch to run it',
            onPressed: () => RequestVelvetSheet.show(context),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text('Step ${_step + 1} of ${_steps.length}', style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(_steps[_step], style: tt.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.end),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    for (var i = 0; i < _steps.length; i++) ...[
                      if (i > 0) const SizedBox(width: 4),
                      Expanded(
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          height: 6,
                          decoration: BoxDecoration(
                            color: i <= _step ? b.primary : b.surfaceMuted,
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              children: [
                ..._stepBody(context),
                if (_error != null) ...[const SizedBox(height: 12), Text(_error!, style: TextStyle(color: b.live))],
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
          child: _step < _steps.length - 1
              ? PillButton(label: 'Continue', trailingIcon: LucideIcons.arrowRight, onPressed: _next)
              : Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    PillButton(
                      label: 'Publish campaign',
                      trailingIcon: LucideIcons.send,
                      loading: _saving == 'publish',
                      onPressed: _saving == null ? () => _submit(publish: true) : null,
                    ),
                    const SizedBox(height: 8),
                    PillButton(
                      label: 'Save as draft',
                      secondary: true,
                      trailingIcon: LucideIcons.fileText,
                      loading: _saving == 'draft',
                      onPressed: _saving == null ? () => _submit(publish: false) : null,
                    ),
                  ],
                ),
        ),
      ),
    );
  }

  Widget _label(String s) => Padding(
    padding: const EdgeInsets.fromLTRB(4, 16, 4, 8),
    child: Text(s, style: Theme.of(context).textTheme.titleMedium),
  );

  List<Widget> _stepBody(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final lookups = ref.watch(lookupsProvider).value;
    switch (_step) {
      case 0:
        return <Widget>[
          SegmentedPills<String>(
            segments: const [('paid', 'Paid'), ('barter', 'Barter')],
            value: _type,
            onChanged: (v) => setState(() => _type = v),
          ),
          if ((ref.watch(myPagesProvider).value ?? const []).isNotEmpty) ...[
            _label('Publish as'),
            PagePickerField(selectedId: _pageId, onChanged: (id) => setState(() => _pageId = id)),
          ],
          _label('Title'),
          PillInput(controller: _title, hint: 'e.g. Summer Glow — Reel collab', textCapitalization: TextCapitalization.sentences),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(onPressed: _writeWithAi, icon: const Icon(LucideIcons.sparkles, size: 16), label: const Text('✨ Write with AI')),
          ),
          _label('Content type'),
          FilterPills<String>(
            padding: EdgeInsets.zero,
            options: _contentTypes,
            isSelected: (v) => v == _contentType,
            onTap: (v) => setState(() => _contentType = v),
          ),
          _label('Cover image'),
          GlassCard(
            padding: const EdgeInsets.all(12),
            blur: false,
            onTap: _uploading ? null : _pickCover,
            child: Row(
              children: [
                if (_cover != null)
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: Image.memory(_cover!.bytes, width: 72, height: 48, fit: BoxFit.cover),
                  )
                else
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(color: b.surfaceMuted, shape: BoxShape.circle),
                    child: _uploading
                        ? const Padding(padding: EdgeInsets.all(14), child: LoadingDots())
                        : Icon(LucideIcons.imagePlus, color: b.onSurface),
                  ),
                const SizedBox(width: 12),
                Expanded(child: Text(_cover?.name ?? 'Add a cover (optional — category art is used otherwise)', maxLines: 2)),
              ],
            ),
          ),
        ];
      case 1:
        return <Widget>[
          _label(_type == 'paid' ? 'Total budget (₹)' : 'Product value per creator (₹)'),
          PillInput(
            controller: _value,
            hint: _type == 'paid' ? '25000' : '8500',
            prefixText: '₹ ',
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            onChanged: (_) => setState(() {}),
          ),
          _label('Creator slots'),
          GlassCard(
            blur: false,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Row(
              children: [
                CircleIconButton(icon: LucideIcons.minus, tooltip: 'Fewer slots', size: 48, onPressed: _slots > 1 ? () => setState(() => _slots--) : null),
                Expanded(
                  child: Center(child: Text('$_slots', style: tt.headlineMedium)),
                ),
                CircleIconButton(
                  icon: LucideIcons.plus,
                  tooltip: 'More slots',
                  size: 48,
                  ink: true,
                  onPressed: _slots < 200 ? () => setState(() => _slots++) : null,
                ),
              ],
            ),
          ),
          _label('Deadline'),
          GlassCard(
            blur: false,
            padding: const EdgeInsets.all(16),
            onTap: () async {
              final d = await showDatePicker(
                context: context,
                initialDate: _deadline,
                firstDate: DateTime.now(),
                lastDate: DateTime.now().add(const Duration(days: 365)),
              );
              if (d != null) setState(() => _deadline = d);
            },
            child: Row(
              children: [
                Icon(LucideIcons.calendar, color: b.onSurface),
                const SizedBox(width: 12),
                Expanded(child: Text(fmtDate(_deadline), style: tt.titleMedium)),
                const Icon(LucideIcons.chevronRight),
              ],
            ),
          ),
          if (_valuePaise > 0 && _type == 'paid') ...[
            const SizedBox(height: 12),
            Text('≈ ${formatPaise(_valuePaise ~/ _slots)} per creator', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
          ],
        ];
      case 2:
        return <Widget>[
          _label('Deliverables'),
          PillInput(
            controller: _deliverable,
            hint: 'e.g. 1 Reel (30–45s)',
            trailingIcon: LucideIcons.plus,
            onTrailing: _addDeliverable,
            onSubmitted: (_) => _addDeliverable(),
          ),
          const SizedBox(height: 12),
          for (final (i, d) in _deliverables.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: GlassCard(
                blur: false,
                padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
                child: Row(
                  children: [
                    Icon(LucideIcons.checkCircle2, size: 18, color: b.success),
                    const SizedBox(width: 10),
                    Expanded(child: Text(d)),
                    CircleIconButton(
                      tooltip: 'Remove',
                      icon: LucideIcons.x,
                      size: 36,
                      iconSize: 16,
                      onPressed: () => setState(() => _deliverables.removeAt(i)),
                    ),
                  ],
                ),
              ),
            ),
        ];
      case 3:
        return <Widget>[
          _label('Category'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final c in lookups?.categories ?? const <CategoryOption>[])
                ChoiceChip(
                  label: Text('${c.emoji} ${c.label}'.trim()),
                  selected: _category == c.key,
                  onSelected: (_) => setState(() => _category = _category == c.key ? null : c.key),
                ),
            ],
          ),
          _label('Creator tiers'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final t in lookups?.tiers ?? const <TierOption>[])
                FilterChip(
                  label: Text('${t.label} · ${t.range}'),
                  selected: _tiers.contains(t.key),
                  onSelected: (v) => setState(() => v ? _tiers.add(t.key) : _tiers.remove(t.key)),
                ),
            ],
          ),
          _label('Languages'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final l in lookups?.languages ?? const <LanguageOption>[])
                FilterChip(
                  label: Text(l.label),
                  selected: _languages.contains(l.label),
                  onSelected: (v) => setState(() => v ? _languages.add(l.label) : _languages.remove(l.label)),
                ),
            ],
          ),
          _label('Locations'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final c in lookups?.cities ?? const <CityOption>[])
                FilterChip(
                  label: Text(c.name),
                  selected: _locations.contains(c.name),
                  onSelected: (v) => setState(() => v ? _locations.add(c.name) : _locations.remove(c.name)),
                ),
            ],
          ),
          _label('Minimums (optional)'),
          Row(
            children: [
              Expanded(
                child: PillInput(controller: _minEng, hint: 'Min ER %', keyboardType: const TextInputType.numberWithOptions(decimal: true)),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: PillInput(
                  controller: _minFollowers,
                  hint: 'Min followers',
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                ),
              ),
            ],
          ),
        ];
      case 4:
        return <Widget>[
          _label('Guidelines for creators'),
          PillInput(controller: _guide, hint: "Key messages, do's and don'ts, mandatory tags…", maxLines: 8),
          const SizedBox(height: 8),
          Text(
            "Don't include phone numbers, emails or external links — all communication stays on Velvet Pitch.",
            style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
          ),
        ];
      default:
        Widget kv(String k, String v) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 120,
                child: Text(k, style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
              ),
              Expanded(child: Text(v, style: tt.bodyMedium)),
            ],
          ),
        );
        return <Widget>[
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(_title.text.trim(), style: tt.headlineSmall)),
                    TypeBadge(type: _type),
                  ],
                ),
                const SizedBox(height: 12),
                kv('Content', _contentType),
                kv(_type == 'paid' ? 'Budget' : 'Product value', formatPaise(_valuePaise)),
                kv('Slots', '$_slots'),
                kv('Deadline', fmtDate(_deadline)),
                kv('Deliverables', _deliverables.join('\n')),
                kv('Category', lookups?.categoryLabel(_category) ?? (_category ?? '—')),
                kv('Tiers', _tiers.isEmpty ? 'Any' : _tiers.join(', ')),
                kv('Languages', _languages.isEmpty ? 'Any' : _languages.join(', ')),
                kv('Locations', _locations.isEmpty ? 'Anywhere' : _locations.join(', ')),
                if (_guide.text.trim().isNotEmpty) kv('Guidelines', _guide.text.trim()),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Text(
            'Published campaigns are reviewed by Velvet Pitch before going live.',
            style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
          ),
        ];
    }
  }

  void _addDeliverable() {
    final d = _deliverable.text.trim();
    if (d.isEmpty) return;
    setState(() {
      _deliverables.add(d);
      _deliverable.clear();
    });
  }
}
