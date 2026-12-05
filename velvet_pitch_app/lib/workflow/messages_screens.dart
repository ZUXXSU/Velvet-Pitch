import 'dart:async';

import '../core/push/push_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/router/routes.dart';
import '../core/uploads/upload_helper.dart';
import '../shared/theme/velvet_tokens.dart';
import '../shared/util/feedback.dart';
import '../shared/util/links.dart';
import '../shared/widgets/async_view.dart';
import '../shared/widgets/common.dart';
import '../shared/widgets/velvet/velvet.dart';
import 'workflow_models.dart';
import 'workflow_providers.dart';
import 'workflow_repository.dart';

String chatTime(DateTime d) {
  final l = d.toLocal();
  final now = DateTime.now();
  final hh = '${l.hour.toString().padLeft(2, '0')}:${l.minute.toString().padLeft(2, '0')}';
  if (l.year == now.year && l.month == now.month && l.day == now.day) return hh;
  return '${l.day}/${l.month} $hh';
}

class InboxScreen extends ConsumerStatefulWidget {
  const InboxScreen({super.key});
  @override
  ConsumerState<InboxScreen> createState() => _InboxScreenState();
}

class _InboxScreenState extends ConsumerState<InboxScreen> {
  final _q = TextEditingController();
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _poll = Timer.periodic(const Duration(seconds: 15), (_) => ref.invalidate(inboxProvider));
  }

  @override
  void dispose() {
    _poll?.cancel();
    _q.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(inboxProvider);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Messages'),
      body: AsyncView<List<ConversationSummary>>(
        value: value,
        onRetry: () => ref.invalidate(inboxProvider),
        builder: (rows) {
          final needle = _q.text.trim().toLowerCase();
          final list = needle.isEmpty ? rows : rows.where((c) => '${c.counterpartName} ${c.campaignTitle}'.toLowerCase().contains(needle)).toList();
          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(inboxProvider),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 120),
              children: [
                PillInput(controller: _q, hint: 'Search by name or campaign', leadingIcon: LucideIcons.search, onChanged: (_) => setState(() {})),
                const SizedBox(height: 12),
                if (list.isEmpty)
                  const Padding(
                    padding: EdgeInsets.only(top: 48),
                    child: EmptyState(icon: LucideIcons.messageCircle, title: 'No conversations yet', subtitle: 'A private chat opens once a collaboration is shortlisted.'),
                  )
                else
                  ...StaggerIn.list([for (final c in list) _InboxTile(c: c)]),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _InboxTile extends StatelessWidget {
  final ConversationSummary c;
  const _InboxTile({required this.c});
  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: GlassCard(
        padding: const EdgeInsets.all(12),
        radius: 24,
        onTap: () => context.push(Routes.thread(c.id)),
        child: Row(
          children: [
            Avatar(url: c.counterpartAvatarUrl, radius: 24),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(c.counterpartName, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall?.copyWith(fontWeight: c.unread > 0 ? FontWeight.w800 : FontWeight.w600)),
                      ),
                      if (c.blocked) ...[const SizedBox(width: 4), Icon(LucideIcons.ban, size: 14, color: Theme.of(context).colorScheme.error)],
                      if (!c.masked) ...[const SizedBox(width: 4), Icon(LucideIcons.shieldCheck, size: 14, color: b.success)],
                    ],
                  ),
                  Text(c.campaignTitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                  Text(
                    c.lastMessage ?? 'Say hello 👋',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: tt.bodyMedium?.copyWith(color: c.unread > 0 ? b.onSurface : b.onSurfaceVariant),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                if (c.lastMessageAt != null) Text(chatTime(c.lastMessageAt!), style: tt.labelSmall?.copyWith(color: b.onSurfaceVariant)),
                const SizedBox(height: 4),
                if (c.unread > 0)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                    decoration: BoxDecoration(color: b.badgeBg, borderRadius: BorderRadius.circular(99)),
                    child: Text(c.unread > 99 ? '99+' : '${c.unread}', style: tt.labelSmall?.copyWith(color: b.badgeFg, fontWeight: FontWeight.w700)),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class ThreadScreen extends ConsumerStatefulWidget {
  final String id;
  const ThreadScreen({super.key, required this.id});
  @override
  ConsumerState<ThreadScreen> createState() => _ThreadScreenState();
}

class _ThreadScreenState extends ConsumerState<ThreadScreen> {
  final _text = TextEditingController();
  final _scroll = ScrollController();
  final List<ChatMessage> _messages = [];
  ConversationSummary? _conv;
  DateTime? _theirRead;
  bool _typing = false;
  bool _sending = false;
  bool _loading = true;
  Object? _error;
  Timer? _poll;
  DateTime _lastTyping = DateTime.fromMillisecondsSinceEpoch(0);

  WorkflowRepository get _repo => ref.read(workflowRepositoryProvider);
  String get _side => ref.read(workflowSideProvider);

  @override
  void initState() {
    super.initState();
    _load();
    _poll = Timer.periodic(const Duration(seconds: 4), (_) => _tick());
  }

  @override
  void dispose() {
    _poll?.cancel();
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _merge(List<ChatMessage> incoming) {
    final map = {for (final m in _messages) m.id: m};
    for (final m in incoming) {
      map[m.id] = m;
    }
    _messages
      ..clear()
      ..addAll(map.values.toList()..sort((a, b) => a.createdAt.compareTo(b.createdAt)));
  }

  void _toBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 280), curve: Curves.easeOutCubic);
    });
  }

  Future<void> _markRead() async {
    try {
      await _repo.read(_side, widget.id);
      ref.invalidate(unreadMessagesProvider);
    } catch (_) {}
  }

  Future<void> _load() async {
    try {
      final conv = await _repo.conversation(_side, widget.id);
      final page = await _repo.messages(_side, widget.id);
      if (!mounted) return;
      setState(() {
        _conv = conv;
        _merge(page.data);
        _theirRead = page.counterpartLastReadAt;
        _typing = page.counterpartTyping;
        _loading = false;
      });
      _toBottom();
      _markRead();
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e;
          _loading = false;
        });
      }
    }
  }

  Future<void> _tick() async {
    if (_loading || _error != null) return;
    try {
      final after = _messages.isEmpty ? null : _messages.last.createdAt;
      final page = await _repo.messages(_side, widget.id, after: after);
      if (!mounted) return;
      final fresh = page.data.isNotEmpty;
      setState(() {
        _merge(page.data);
        _theirRead = page.counterpartLastReadAt;
        _typing = page.counterpartTyping;
      });
      if (fresh) {
        _toBottom();
        if (page.data.any((m) => !m.mine)) _markRead();
      }
    } catch (_) {}
  }

  void _onChanged(String _) {
    final now = DateTime.now();
    if (now.difference(_lastTyping).inSeconds >= 3) {
      _lastTyping = now;
      _repo.typing(_side, widget.id).catchError((_) {});
    }
  }

  Future<void> _send({String? body, String? key, String? name}) async {
    setState(() => _sending = true);
    try {
      final m = await _repo.send(_side, widget.id, body: body, attachmentKey: key, attachmentName: name);
      if (!mounted) return;
      setState(() => _merge([m]));
      _toBottom();
      if (m.masked) showSnack(context, 'Contact details were hidden until the creator is hired');
      ref.invalidate(inboxProvider);
      ref.read(pushServiceProvider).maybePromptAfterAction(context);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _submit() async {
    final body = _text.text.trim();
    if (body.isEmpty) return;
    _text.clear();
    await _send(body: body);
  }

  Future<void> _attach() async {
    final f = await chooseAndUpload(context, ref, purpose: 'message_attachment', allowFiles: true, allowedExtensions: const ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'mp4']);
    if (f == null) return;
    await _send(key: f.key, name: f.name);
  }

  Future<void> _brief() async {
    try {
      final m = await _repo.brief(widget.id);
      if (!mounted) return;
      setState(() => _merge([m]));
      _toBottom();
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _block() async {
    final c = _conv;
    if (c == null) return;
    final unblock = c.blockedByMe;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => ConfirmSheet(
        title: unblock ? 'Unblock conversation?' : 'Block conversation?',
        body: unblock ? 'You will both be able to message again.' : 'Neither side can send new messages until you unblock.',
        confirmLabel: unblock ? 'Unblock' : 'Block',
        onConfirm: () async {
          Navigator.pop(ctx);
          try {
            await _repo.block(_side, widget.id, !unblock);
            final fresh = await _repo.conversation(_side, widget.id);
            if (mounted) setState(() => _conv = fresh);
          } catch (e) {
            if (mounted) showError(context, e);
          }
        },
      ),
    );
  }

  Future<void> _report() async {
    await showModalBottomSheet<void>(context: context, isScrollControlled: true, builder: (_) => _ReportSheet(side: _side, id: widget.id));
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final c = _conv;
    final isBrand = _side == 'brand';
    return GradientScaffold(
      resizeToAvoidBottomInset: true,
      appBar: VelvetAppBar(
        centerTitle: false,
        titleWidget: c == null
            ? null
            : Row(
                children: [
                  Avatar(url: c.counterpartAvatarUrl, radius: 18),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(c.counterpartName, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium),
                        AnimatedSwitcher(
                          duration: const Duration(milliseconds: 200),
                          child: Text(
                            _typing ? 'typing…' : c.campaignTitle,
                            key: ValueKey(_typing),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: tt.bodySmall?.copyWith(color: _typing ? b.accent : b.onSurfaceVariant),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
        actions: [
          PopupMenuButton<String>(
            icon: const Icon(LucideIcons.ellipsis),
            onSelected: (v) {
              final conv = _conv;
              if (v == 'drafts' && conv != null) context.push(Routes.drafts(conv.applicationId));
              if (v == 'app' && conv != null) context.push(isBrand ? Routes.brandApplication(conv.applicationId) : Routes.creatorApplication(conv.applicationId));
              if (v == 'block') _block();
              if (v == 'report') _report();
            },
            itemBuilder: (_) => [
              const PopupMenuItem(value: 'app', child: Text('View application')),
              const PopupMenuItem(value: 'drafts', child: Text('Content drafts')),
              PopupMenuItem(value: 'block', child: Text(c?.blockedByMe == true ? 'Unblock' : 'Block')),
              const PopupMenuItem(value: 'report', child: Text('Report')),
            ],
          ),
        ],
      ),
      body: _loading
          ? const SkeletonList(count: 4, itemHeight: 64)
          : _error != null
          ? ErrorView(error: _error!, onRetry: () {
              setState(() {
                _error = null;
                _loading = true;
              });
              _load();
            })
          : Column(
              children: [
                if (c?.masked == true)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
                    child: GlassCard(
                      padding: const EdgeInsets.all(12),
                      radius: 20,
                      child: Row(
                        children: [
                          Icon(LucideIcons.shieldAlert, size: 18, color: b.info),
                          const SizedBox(width: 10),
                          Expanded(child: Text('Phone numbers and emails are hidden until the creator is hired.', style: tt.bodySmall)),
                        ],
                      ),
                    ),
                  ),
                Expanded(
                  child: _messages.isEmpty
                      ? const EmptyState(icon: LucideIcons.messageCircle, title: 'Start the conversation', subtitle: 'Say hello or share the brief.')
                      : ListView.builder(
                          controller: _scroll,
                          padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                          itemCount: _messages.length + (_typing ? 1 : 0),
                          itemBuilder: (_, i) {
                            if (i == _messages.length) return const _TypingDots();
                            final m = _messages[i];
                            final read = _theirRead != null && !_theirRead!.isBefore(m.createdAt);
                            return _Bubble(m: m, read: read);
                          },
                        ),
                ),
                SafeArea(
                  top: false,
                  child: c != null && !c.canSend
                      ? Padding(
                          padding: const EdgeInsets.all(16),
                          child: Text(c.blocked ? 'This conversation is blocked.' : 'This collaboration is closed.', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                        )
                      : Padding(
                          padding: const EdgeInsets.fromLTRB(8, 4, 8, 8),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              GlassIconButton(icon: LucideIcons.paperclip, size: 44, iconSize: 20, tooltip: 'Attach', onPressed: _sending ? null : _attach),
                              if (c?.canSendBrief == true) ...[
                                const SizedBox(width: 6),
                                GlassIconButton(icon: LucideIcons.scrollText, size: 44, iconSize: 20, tooltip: 'Send brief', onPressed: _brief),
                              ],
                              const SizedBox(width: 6),
                              Expanded(
                                child: PillInput(
                                  controller: _text,
                                  hint: 'Write a message',
                                  maxLines: 4,
                                  maxLength: 4000,
                                  textCapitalization: TextCapitalization.sentences,
                                  onChanged: _onChanged,
                                  onSubmitted: (_) => _submit(),
                                ),
                              ),
                              const SizedBox(width: 6),
                              GlassIconButton(icon: LucideIcons.send, rose: true, size: 44, iconSize: 20, tooltip: 'Send', onPressed: _sending ? null : _submit),
                            ],
                          ),
                        ),
                ),
              ],
            ),
    );
  }
}

class _Bubble extends StatelessWidget {
  final ChatMessage m;
  final bool read;
  const _Bubble({required this.m, required this.read});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final brief = m.kind == 'brief';
    final fg = m.mine && !brief ? b.onPrimary : b.onSurface;
    final max = MediaQuery.sizeOf(context).width * 0.78;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0.92, end: 1),
      duration: const Duration(milliseconds: 220),
      curve: Curves.easeOutBack,
      builder: (_, s, child) => Transform.scale(scale: s, alignment: m.mine ? Alignment.centerRight : Alignment.centerLeft, child: child),
      child: Align(
        alignment: m.mine ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(
          constraints: BoxConstraints(maxWidth: max),
          margin: const EdgeInsets.symmetric(vertical: 4),
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
          decoration: BoxDecoration(
            color: brief ? b.accentSoft : (m.mine ? b.primary : b.surfaceSolid),
            borderRadius: BorderRadius.circular(20),
            border: brief ? Border.all(color: b.accent.withValues(alpha: 0.4)) : null,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (brief)
                Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(LucideIcons.scrollText, size: 14, color: b.accent),
                    const SizedBox(width: 6),
                    Text('Campaign brief', style: tt.labelMedium?.copyWith(color: b.accent, fontWeight: FontWeight.w700)),
                  ]),
                ),
              if (m.isImage)
                GestureDetector(
                  onTap: () => openExternal(context, m.attachmentUrl!),
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: VelvetImage(url: m.attachmentUrl, fallback: '', height: 200, width: max - 28, borderRadius: BorderRadius.circular(14)),
                  ),
                )
              else if (m.attachmentUrl != null)
                InkWell(
                  onTap: () => openExternal(context, m.attachmentUrl!),
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Icon(LucideIcons.fileText, size: 16, color: fg),
                      const SizedBox(width: 6),
                      Flexible(child: Text(m.attachmentName ?? 'Attachment', maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.bodyMedium?.copyWith(color: fg, decoration: TextDecoration.underline))),
                    ]),
                  ),
                ),
              if (m.body.isNotEmpty) Text(m.body, style: tt.bodyMedium?.copyWith(color: fg)),
              const SizedBox(height: 2),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (m.masked) ...[Icon(LucideIcons.shieldAlert, size: 11, color: fg.withValues(alpha: 0.7)), const SizedBox(width: 3)],
                  Text(chatTime(m.createdAt), style: tt.labelSmall?.copyWith(color: fg.withValues(alpha: 0.7))),
                  if (m.mine) ...[const SizedBox(width: 4), Icon(read ? LucideIcons.checkCheck : LucideIcons.check, size: 13, color: fg.withValues(alpha: 0.8))],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TypingDots extends StatefulWidget {
  const _TypingDots();
  @override
  State<_TypingDots> createState() => _TypingDotsState();
}

class _TypingDotsState extends State<_TypingDots> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(color: b.surfaceSolid, borderRadius: BorderRadius.circular(20)),
        child: AnimatedBuilder(
          animation: _c,
          builder: (_, __) => Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (var i = 0; i < 3; i++)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 2),
                  child: Transform.translate(
                    offset: Offset(0, -3 * (1 - ((_c.value * 3 - i) % 3 - 0.5).abs().clamp(0, 1)).toDouble()),
                    child: Container(width: 6, height: 6, decoration: BoxDecoration(color: b.onSurfaceVariant, shape: BoxShape.circle)),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReportSheet extends ConsumerStatefulWidget {
  final String side;
  final String id;
  const _ReportSheet({required this.side, required this.id});
  @override
  ConsumerState<_ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends ConsumerState<_ReportSheet> {
  static const _reasons = {'harassment': 'Harassment', 'spam': 'Spam', 'fraud': 'Fraud or scam', 'contact_leak': 'Asking to move off-platform', 'other': 'Something else'};
  String _reason = 'harassment';
  final _details = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      await ref.read(workflowRepositoryProvider).report(widget.side, widget.id, reason: _reason, details: _details.text.trim().isEmpty ? null : _details.text.trim());
      if (!mounted) return;
      Navigator.pop(context);
      showSnack(context, 'Report sent. Our trust team will review it.');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return VelvetSheet(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Report conversation', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final e in _reasons.entries) GlassChip(label: e.value, selected: _reason == e.key, onTap: () => setState(() => _reason = e.key))],
          ),
          const SizedBox(height: 12),
          PillInput(controller: _details, hint: 'Details (optional)', maxLines: 3, maxLength: 2000),
          const SizedBox(height: 16),
          PillButton(label: 'Send report', loading: _busy, onPressed: _busy ? null : _send, trailingIcon: LucideIcons.flag),
        ],
      ),
    );
  }
}

class MessagesNavButton extends ConsumerWidget {
  const MessagesNavButton({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(unreadMessagesProvider).value ?? 0;
    final b = context.velvet;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        GlassIconButton(icon: LucideIcons.messageCircle, tooltip: 'Messages', onPressed: () => context.push(Routes.messages)),
        if (count > 0)
          Positioned(
            right: -2,
            top: -2,
            child: IgnorePointer(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                decoration: BoxDecoration(color: b.badgeBg, borderRadius: BorderRadius.circular(99)),
                child: Text(count > 99 ? '99+' : '$count', style: Theme.of(context).textTheme.labelSmall?.copyWith(color: b.badgeFg, fontWeight: FontWeight.w700)),
              ),
            ),
          ),
      ],
    );
  }
}
