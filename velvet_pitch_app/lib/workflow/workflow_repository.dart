import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/models/models.dart';
import '../core/network/api_client.dart';
import '../core/providers/repository_providers.dart';
import 'workflow_models.dart';

Json _o(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

abstract interface class WorkflowRepository {
  Future<List<ConversationSummary>> inbox(String side);
  Future<int> unread(String side);
  Future<ConversationSummary> conversation(String side, String id);
  Future<MessagesPage> messages(String side, String id, {DateTime? after, int limit = 60});
  Future<ChatMessage> send(String side, String id, {String? body, String? attachmentKey, String? attachmentName});
  Future<void> read(String side, String id);
  Future<void> typing(String side, String id);
  Future<void> block(String side, String id, bool blocked);
  Future<void> report(String side, String id, {required String reason, String? details});
  Future<ChatMessage> brief(String id);
  Future<DraftsBundle> drafts(String side, String applicationId);
  Future<void> createDraft(String applicationId, {String? deliverableId, required String caption, required List<String> mediaKeys});
  Future<void> comment(String side, String draftId, {required String body, double? timestampSec});
  Future<void> requestChanges(String draftId, String note);
  Future<void> approve(String draftId);
  Future<BoardData> board(String campaignId, {String? q, String? tier, String? city});
  Future<BoardMoveResult> move(List<String> applicationIds, String to);
}

class HttpWorkflowRepository implements WorkflowRepository {
  HttpWorkflowRepository(this._api);
  final ApiClient _api;

  String _c(String side, String id) => '/$side/conversations/${Uri.encodeComponent(id)}';

  @override
  Future<List<ConversationSummary>> inbox(String side) async => jList(_o(await _api.get('/$side/conversations')), 'data', ConversationSummary.fromJson);

  @override
  Future<int> unread(String side) async => jInt(_o(await _api.get('/$side/conversations/unread')), 'count');

  @override
  Future<ConversationSummary> conversation(String side, String id) async => ConversationSummary.fromJson(_o(await _api.get(_c(side, id))));

  @override
  Future<MessagesPage> messages(String side, String id, {DateTime? after, int limit = 60}) async =>
      MessagesPage.fromJson(_o(await _api.get('${_c(side, id)}/messages', query: compact({'after': tsOut(after), 'limit': limit}))));

  @override
  Future<ChatMessage> send(String side, String id, {String? body, String? attachmentKey, String? attachmentName}) async => ChatMessage.fromJson(
    _o(await _api.post('${_c(side, id)}/messages', body: compact({'body': body, 'attachmentKey': attachmentKey, 'attachmentName': attachmentName}))),
  );

  @override
  Future<void> read(String side, String id) async => _api.post('${_c(side, id)}/read');

  @override
  Future<void> typing(String side, String id) async => _api.post('${_c(side, id)}/typing');

  @override
  Future<void> block(String side, String id, bool blocked) async => _api.post('${_c(side, id)}/block', body: {'blocked': blocked});

  @override
  Future<void> report(String side, String id, {required String reason, String? details}) async =>
      _api.post('${_c(side, id)}/report', body: compact({'reason': reason, 'details': details}));

  @override
  Future<ChatMessage> brief(String id) async => ChatMessage.fromJson(_o(await _api.post('${_c('brand', id)}/brief')));

  @override
  Future<DraftsBundle> drafts(String side, String applicationId) async =>
      DraftsBundle.fromJson(_o(await _api.get('/$side/applications/${Uri.encodeComponent(applicationId)}/drafts')));

  @override
  Future<void> createDraft(String applicationId, {String? deliverableId, required String caption, required List<String> mediaKeys}) async => _api.post(
    '/creator/applications/${Uri.encodeComponent(applicationId)}/drafts',
    body: compact({'deliverableId': deliverableId, 'caption': caption, 'mediaKeys': mediaKeys}),
  );

  @override
  Future<void> comment(String side, String draftId, {required String body, double? timestampSec}) async =>
      _api.post('/$side/drafts/${Uri.encodeComponent(draftId)}/comments', body: compact({'body': body, 'timestampSec': timestampSec}));

  @override
  Future<void> requestChanges(String draftId, String note) async => _api.post('/brand/drafts/${Uri.encodeComponent(draftId)}/request-changes', body: {'note': note});

  @override
  Future<void> approve(String draftId) async => _api.post('/brand/drafts/${Uri.encodeComponent(draftId)}/approve');

  @override
  Future<BoardData> board(String campaignId, {String? q, String? tier, String? city}) async => BoardData.fromJson(
    _o(await _api.get('/brand/campaigns/${Uri.encodeComponent(campaignId)}/board', query: compact({'q': q, 'tier': tier, 'city': city}))),
  );

  @override
  Future<BoardMoveResult> move(List<String> applicationIds, String to) async =>
      BoardMoveResult.fromJson(_o(await _api.post('/brand/board/move', body: {'applicationIds': applicationIds, 'to': to})));
}

class MockWorkflowRepository implements WorkflowRepository {
  final List<ChatMessage> _messages = [
    ChatMessage(id: 'm1', side: 'brand', mine: false, body: 'Hi! Loved your profile — excited to collaborate.', createdAt: DateTime.now().subtract(const Duration(hours: 3))),
    ChatMessage(id: 'm2', side: 'creator', mine: true, body: 'Thank you! Any must-have shots?', createdAt: DateTime.now().subtract(const Duration(hours: 2))),
  ];
  final List<ContentDraftItem> _drafts = [
    ContentDraftItem(id: 'd1', version: 1, caption: 'First cut ✨', status: 'in_review', createdAt: DateTime.now().subtract(const Duration(hours: 1))),
  ];
  final Map<String, String> _columns = {'a1': 'applied', 'a2': 'shortlisted', 'a3': 'hired'};

  ConversationSummary get _conv => ConversationSummary(
    id: 'c1',
    applicationId: 'a1',
    campaignTitle: 'Glow Serum Launch',
    counterpartName: 'Glow Studio',
    lastMessage: _messages.last.body,
    lastMessageAt: _messages.last.createdAt,
    canSendBrief: true,
  );

  @override
  Future<List<ConversationSummary>> inbox(String side) async => [_conv];
  @override
  Future<int> unread(String side) async => 0;
  @override
  Future<ConversationSummary> conversation(String side, String id) async => _conv;
  @override
  Future<MessagesPage> messages(String side, String id, {DateTime? after, int limit = 60}) async =>
      MessagesPage(data: after == null ? List.of(_messages) : _messages.where((m) => m.createdAt.isAfter(after)).toList());
  @override
  Future<ChatMessage> send(String side, String id, {String? body, String? attachmentKey, String? attachmentName}) async {
    final m = ChatMessage(id: 'm${_messages.length + 1}', side: side, mine: true, body: body ?? '', attachmentName: attachmentName, createdAt: DateTime.now());
    _messages.add(m);
    return m;
  }

  @override
  Future<void> read(String side, String id) async {}
  @override
  Future<void> typing(String side, String id) async {}
  @override
  Future<void> block(String side, String id, bool blocked) async {}
  @override
  Future<void> report(String side, String id, {required String reason, String? details}) async {}
  @override
  Future<ChatMessage> brief(String id) => send('brand', id, body: 'Brief: hero product in natural light.');
  @override
  Future<DraftsBundle> drafts(String side, String applicationId) async =>
      DraftsBundle(applicationId: applicationId, applicationStatus: 'shortlisted', campaignTitle: 'Glow Serum Launch', canUpload: side == 'creator', data: List.of(_drafts));
  @override
  Future<void> createDraft(String applicationId, {String? deliverableId, required String caption, required List<String> mediaKeys}) async =>
      _drafts.insert(0, ContentDraftItem(id: 'd${_drafts.length + 1}', version: _drafts.length + 1, caption: caption, status: 'in_review', createdAt: DateTime.now()));
  @override
  Future<void> comment(String side, String draftId, {required String body, double? timestampSec}) async {}
  @override
  Future<void> requestChanges(String draftId, String note) async {}
  @override
  Future<void> approve(String draftId) async {}
  @override
  Future<BoardData> board(String campaignId, {String? q, String? tier, String? city}) async => BoardData(
    title: 'Glow Serum Launch',
    slots: 5,
    slotsFilled: 2,
    columns: {
      for (final k in boardColumns)
        k: [
          for (final e in _columns.entries)
            if (e.value == k) BoardCardItem(applicationId: e.key, name: 'Creator ${e.key}', handle: 'creator.${e.key}', column: k),
        ],
    },
  );
  @override
  Future<BoardMoveResult> move(List<String> applicationIds, String to) async {
    for (final id in applicationIds) {
      if (to == 'rejected') {
        _columns.remove(id);
      } else {
        _columns[id] = to;
      }
    }
    return BoardMoveResult(ok: applicationIds);
  }
}

final workflowRepositoryProvider = Provider<WorkflowRepository>(
  (ref) => ref.watch(useMockProvider) ? MockWorkflowRepository() : HttpWorkflowRepository(ref.watch(apiClientProvider)),
);
