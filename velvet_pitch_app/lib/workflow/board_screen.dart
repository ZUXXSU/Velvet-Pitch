import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/router/routes.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'workflow_models.dart';
import 'workflow_providers.dart';
import 'workflow_repository.dart';

const _tiers = ['', 'nano', 'micro', 'mid', 'macro', 'mega'];
const _draftLabel = {'in_review': 'Draft in review', 'changes_requested': 'Changes requested', 'approved': 'Draft approved'};

String _compact(int n) => n >= 1000000 ? '${(n / 1000000).toStringAsFixed(1)}M' : n >= 1000 ? '${(n / 1000).toStringAsFixed(1)}K' : '$n';

class ShortlistBoardScreen extends ConsumerStatefulWidget {
  final String campaignId;
  const ShortlistBoardScreen({super.key, required this.campaignId});
  @override
  ConsumerState<ShortlistBoardScreen> createState() => _ShortlistBoardScreenState();
}

class _ShortlistBoardScreenState extends ConsumerState<ShortlistBoardScreen> {
  final _search = TextEditingController();
  final _city = TextEditingController();
  Timer? _debounce;
  String _q = '';
  String _tier = '';
  String _cityQ = '';
  final Set<String> _selected = {};
  bool _busy = false;
  String? _hover;

  BoardQuery get _query => (campaignId: widget.campaignId, q: _q, tier: _tier, city: _cityQ);

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _city.dispose();
    super.dispose();
  }

  void _debounced() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () => setState(() {
          _q = _search.text.trim();
          _cityQ = _city.text.trim();
        }));
  }

  Future<void> _move(List<String> ids, String to) async {
    if (ids.isEmpty) return;
    setState(() => _busy = true);
    try {
      final r = await ref.read(workflowRepositoryProvider).move(ids, to);
      ref.invalidate(boardProvider(_query));
      if (!mounted) return;
      setState(_selected.clear);
      if (r.failedMessages.isNotEmpty) {
        showSnack(context, '${r.failedMessages.length} could not move: ${r.failedMessages.first}');
      } else {
        showSnack(context, '${r.ok.length} moved to $to');
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmReject() async {
    final ids = _selected.toList();
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => ConfirmSheet(
        title: 'Reject ${ids.length} creator${ids.length > 1 ? 's' : ''}?',
        body: 'They will be notified and removed from the board.',
        confirmLabel: 'Reject',
        onConfirm: () {
          Navigator.pop(ctx);
          _move(ids, 'rejected');
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(boardProvider(_query));
    final tt = Theme.of(context).textTheme;
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Shortlist board'),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
            child: Column(
              children: [
                PillInput(controller: _search, hint: 'Search name or handle', leadingIcon: LucideIcons.search, onChanged: (_) => _debounced()),
                const SizedBox(height: 8),
                PillInput(controller: _city, hint: 'City', leadingIcon: LucideIcons.mapPin, onChanged: (_) => _debounced()),
                const SizedBox(height: 8),
                SizedBox(
                  height: 44,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: [
                      for (final t in _tiers)
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: GlassChip(label: t.isEmpty ? 'All tiers' : '${t[0].toUpperCase()}${t.substring(1)}', selected: _tier == t, onTap: () => setState(() => _tier = t)),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          AnimatedSize(
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOutCubic,
            child: _selected.isEmpty
                ? const SizedBox(width: double.infinity)
                : Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                    child: GlassCard(
                      padding: const EdgeInsets.all(10),
                      radius: 22,
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text('${_selected.length} selected', style: tt.labelLarge),
                          GlassChip(label: 'Shortlist', onTap: _busy ? null : () => _move(_selected.toList(), 'shortlisted')),
                          GlassChip(label: 'Hire', selected: true, onTap: _busy ? null : () => _move(_selected.toList(), 'hired')),
                          GlassChip(label: 'Reject', onTap: _busy ? null : _confirmReject),
                          GlassChip(label: 'Clear', icon: LucideIcons.x, onTap: () => setState(_selected.clear)),
                        ],
                      ),
                    ),
                  ),
          ),
          Expanded(
            child: AsyncView<BoardData>(
              value: value,
              onRetry: () => ref.invalidate(boardProvider(_query)),
              builder: (board) => Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 10, 20, 4),
                    child: Text('${board.title} · ${board.slotsFilled}/${board.slots} slots · long-press a card to drag', maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.bodySmall),
                  ),
                  Expanded(
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.fromLTRB(12, 4, 12, 110),
                      children: [for (final col in boardColumns) _column(context, col, board.columns[col] ?? const [])],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _column(BuildContext context, String col, List<BoardCardItem> items) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final width = (MediaQuery.sizeOf(context).width * 0.78).clamp(240.0, 320.0);
    final droppable = boardDropTargets.contains(col);
    return DragTarget<String>(
      onWillAcceptWithDetails: (_) {
        if (!droppable) return false;
        setState(() => _hover = col);
        return true;
      },
      onLeave: (_) => setState(() => _hover = null),
      onAcceptWithDetails: (d) {
        setState(() => _hover = null);
        final ids = _selected.contains(d.data) ? _selected.toList() : [d.data];
        HapticFeedback.mediumImpact();
        _move(ids, col);
      },
      builder: (context, candidates, _) => AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        width: width,
        margin: const EdgeInsets.symmetric(horizontal: 4),
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: _hover == col ? b.accentSoft : b.surface,
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: _hover == col ? b.accent : b.outline.withValues(alpha: 0.3), width: _hover == col ? 2 : 1),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 4, 8, 8),
              child: Row(
                children: [
                  Expanded(child: Text(boardColumnLabels[col]!, style: tt.titleSmall)),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(color: b.chip, borderRadius: BorderRadius.circular(99)),
                    child: Text('${items.length}', style: tt.labelSmall),
                  ),
                ],
              ),
            ),
            Expanded(
              child: items.isEmpty
                  ? Center(child: Text(droppable ? 'Drop creators here' : 'Empty', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)))
                  : ListView.builder(
                      itemCount: items.length,
                      itemBuilder: (_, i) {
                        final card = _CardView(
                          card: items[i],
                          selected: _selected.contains(items[i].applicationId),
                          onToggle: items[i].draggable
                              ? () => setState(() => _selected.contains(items[i].applicationId) ? _selected.remove(items[i].applicationId) : _selected.add(items[i].applicationId))
                              : null,
                        );
                        if (!items[i].draggable) return card;
                        return LongPressDraggable<String>(
                          data: items[i].applicationId,
                          hapticFeedbackOnStart: true,
                          feedback: Material(color: Colors.transparent, child: SizedBox(width: width - 16, child: Transform.rotate(angle: 0.03, child: card))),
                          childWhenDragging: Opacity(opacity: 0.35, child: card),
                          child: card,
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CardView extends StatelessWidget {
  final BoardCardItem card;
  final bool selected;
  final VoidCallback? onToggle;
  const _CardView({required this.card, required this.selected, this.onToggle});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: GlassCard(
        padding: const EdgeInsets.all(12),
        radius: 20,
        color: selected ? b.accentSoft : null,
        onTap: () => context.push(Routes.brandApplication(card.applicationId)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                if (onToggle != null)
                  GestureDetector(
                    onTap: onToggle,
                    behavior: HitTestBehavior.opaque,
                    child: Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: Icon(selected ? LucideIcons.squareCheck : LucideIcons.square, size: 22, color: selected ? b.accent : b.onSurfaceVariant, semanticLabel: 'Select ${card.name}'),
                    ),
                  ),
                Avatar(url: card.avatarUrl, radius: 18),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(card.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                      Text('@${card.handle.replaceFirst('@', '')} · ${_compact(card.followers)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 4,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(card.tier, style: tt.labelSmall?.copyWith(color: b.accent, fontWeight: FontWeight.w700)),
                if (card.city != null) Text(card.city!, style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant)),
                if (card.draftStatus != null && _draftLabel[card.draftStatus] != null)
                  GestureDetector(
                    onTap: () => context.push(Routes.drafts(card.applicationId)),
                    child: Text('${_draftLabel[card.draftStatus]} v${card.draftVersion ?? 1}', style: tt.labelSmall?.copyWith(color: b.info, decoration: TextDecoration.underline)),
                  ),
                if (card.conversationId != null)
                  GestureDetector(
                    onTap: () => context.push(Routes.thread(card.conversationId!)),
                    child: Icon(LucideIcons.messageCircle, size: 16, color: b.onSurfaceVariant, semanticLabel: 'Message ${card.name}'),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
