import '../core/models/models.dart';

class ConversationSummary {
  final String id;
  final String applicationId;
  final String applicationStatus;
  final String campaignId;
  final String campaignTitle;
  final String counterpartName;
  final String? counterpartHandle;
  final String? counterpartAvatarUrl;
  final String? lastMessage;
  final DateTime? lastMessageAt;
  final int unread;
  final bool blocked;
  final bool blockedByMe;
  final bool masked;
  final DateTime? counterpartLastReadAt;
  final bool counterpartTyping;
  final bool canSend;
  final bool canSendBrief;

  const ConversationSummary({
    required this.id,
    required this.applicationId,
    this.applicationStatus = 'shortlisted',
    this.campaignId = '',
    required this.campaignTitle,
    required this.counterpartName,
    this.counterpartHandle,
    this.counterpartAvatarUrl,
    this.lastMessage,
    this.lastMessageAt,
    this.unread = 0,
    this.blocked = false,
    this.blockedByMe = false,
    this.masked = true,
    this.counterpartLastReadAt,
    this.counterpartTyping = false,
    this.canSend = true,
    this.canSendBrief = false,
  });

  factory ConversationSummary.fromJson(Json j) => ConversationSummary(
    id: jStr(j, 'id'),
    applicationId: jStr(j, 'applicationId'),
    applicationStatus: jStr(j, 'applicationStatus', 'shortlisted'),
    campaignId: jStr(j, 'campaignId'),
    campaignTitle: jStr(j, 'campaignTitle'),
    counterpartName: jStr(j, 'counterpartName'),
    counterpartHandle: jStrN(j, 'counterpartHandle'),
    counterpartAvatarUrl: jStrN(j, 'counterpartAvatarUrl'),
    lastMessage: jStrN(j, 'lastMessage'),
    lastMessageAt: jDate(j, 'lastMessageAt'),
    unread: jInt(j, 'unread'),
    blocked: jBool(j, 'blocked'),
    blockedByMe: jBool(j, 'blockedByMe'),
    masked: jBool(j, 'masked', true),
    counterpartLastReadAt: jDate(j, 'counterpartLastReadAt'),
    counterpartTyping: jBool(j, 'counterpartTyping'),
    canSend: jBool(j, 'canSend', true),
    canSendBrief: jBool(j, 'canSendBrief'),
  );
}

class ChatMessage {
  final String id;
  final String side;
  final bool mine;
  final String kind;
  final String body;
  final bool masked;
  final String? attachmentUrl;
  final String? attachmentName;
  final String? attachmentType;
  final DateTime createdAt;

  const ChatMessage({
    required this.id,
    required this.side,
    required this.mine,
    this.kind = 'text',
    this.body = '',
    this.masked = false,
    this.attachmentUrl,
    this.attachmentName,
    this.attachmentType,
    required this.createdAt,
  });

  bool get isImage => kind == 'image' && attachmentUrl != null;

  factory ChatMessage.fromJson(Json j) => ChatMessage(
    id: jStr(j, 'id'),
    side: jStr(j, 'side'),
    mine: jBool(j, 'mine'),
    kind: jStr(j, 'kind', 'text'),
    body: jStr(j, 'body'),
    masked: jBool(j, 'masked'),
    attachmentUrl: jStrN(j, 'attachmentUrl'),
    attachmentName: jStrN(j, 'attachmentName'),
    attachmentType: jStrN(j, 'attachmentType'),
    createdAt: jDate(j, 'createdAt') ?? DateTime.now(),
  );
}

class MessagesPage {
  final List<ChatMessage> data;
  final DateTime? counterpartLastReadAt;
  final bool counterpartTyping;
  const MessagesPage({this.data = const [], this.counterpartLastReadAt, this.counterpartTyping = false});

  factory MessagesPage.fromJson(Json j) => MessagesPage(
    data: jList(j, 'data', ChatMessage.fromJson),
    counterpartLastReadAt: jDate(j, 'counterpartLastReadAt'),
    counterpartTyping: jBool(j, 'counterpartTyping'),
  );
}

class DraftNote {
  final String id;
  final String side;
  final bool mine;
  final String body;
  final double? timestampSec;
  final DateTime createdAt;
  const DraftNote({required this.id, required this.side, required this.mine, required this.body, this.timestampSec, required this.createdAt});

  factory DraftNote.fromJson(Json j) => DraftNote(
    id: jStr(j, 'id'),
    side: jStr(j, 'side'),
    mine: jBool(j, 'mine'),
    body: jStr(j, 'body'),
    timestampSec: jDoubleN(j, 'timestampSec'),
    createdAt: jDate(j, 'createdAt') ?? DateTime.now(),
  );
}

class DraftMedia {
  final String url;
  final String type;
  const DraftMedia({required this.url, required this.type});
  bool get isVideo => type.startsWith('video/');
  factory DraftMedia.fromJson(Json j) => DraftMedia(url: jStr(j, 'url'), type: jStr(j, 'type', 'image/jpeg'));
}

class ContentDraftItem {
  final String id;
  final String? deliverableId;
  final int version;
  final String caption;
  final String status;
  final DateTime createdAt;
  final List<DraftMedia> media;
  final List<DraftNote> comments;

  const ContentDraftItem({
    required this.id,
    this.deliverableId,
    required this.version,
    this.caption = '',
    required this.status,
    required this.createdAt,
    this.media = const [],
    this.comments = const [],
  });

  bool get open => status == 'in_review' || status == 'changes_requested';

  factory ContentDraftItem.fromJson(Json j) => ContentDraftItem(
    id: jStr(j, 'id'),
    deliverableId: jStrN(j, 'deliverableId'),
    version: jInt(j, 'version', 1),
    caption: jStr(j, 'caption'),
    status: jStr(j, 'status', 'in_review'),
    createdAt: jDate(j, 'createdAt') ?? DateTime.now(),
    media: jList(j, 'media', DraftMedia.fromJson),
    comments: jList(j, 'comments', DraftNote.fromJson),
  );
}

class DraftsBundle {
  final String applicationId;
  final String applicationStatus;
  final String campaignTitle;
  final List<({String id, String label})> deliverables;
  final bool canUpload;
  final List<ContentDraftItem> data;

  const DraftsBundle({
    required this.applicationId,
    required this.applicationStatus,
    required this.campaignTitle,
    this.deliverables = const [],
    this.canUpload = false,
    this.data = const [],
  });

  factory DraftsBundle.fromJson(Json j) => DraftsBundle(
    applicationId: jStr(j, 'applicationId'),
    applicationStatus: jStr(j, 'applicationStatus'),
    campaignTitle: jStr(j, 'campaignTitle'),
    deliverables: jList(j, 'deliverables', (d) => (id: jStr(d, 'id'), label: jStr(d, 'label'))),
    canUpload: jBool(j, 'canUpload'),
    data: jList(j, 'data', ContentDraftItem.fromJson),
  );
}

const boardColumns = ['applied', 'shortlisted', 'hired', 'content', 'done'];
const boardColumnLabels = {'applied': 'Applied', 'shortlisted': 'Shortlisted', 'hired': 'Hired', 'content': 'Content', 'done': 'Done'};
const boardDropTargets = {'shortlisted', 'hired'};

class BoardCardItem {
  final String applicationId;
  final String name;
  final String handle;
  final String? avatarUrl;
  final String tier;
  final String? city;
  final int followers;
  final String column;
  final String? draftStatus;
  final int? draftVersion;
  final String? conversationId;

  const BoardCardItem({
    required this.applicationId,
    required this.name,
    required this.handle,
    this.avatarUrl,
    this.tier = 'nano',
    this.city,
    this.followers = 0,
    required this.column,
    this.draftStatus,
    this.draftVersion,
    this.conversationId,
  });

  bool get draggable => column == 'applied' || column == 'shortlisted' || column == 'hired';

  factory BoardCardItem.fromJson(Json j) => BoardCardItem(
    applicationId: jStr(j, 'applicationId'),
    name: jStr(j, 'name'),
    handle: jStr(j, 'handle'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    tier: jStr(j, 'tier', 'nano'),
    city: jStrN(j, 'city'),
    followers: jInt(j, 'followers'),
    column: jStr(j, 'column', 'applied'),
    draftStatus: jStrN(j, 'draftStatus'),
    draftVersion: jIntN(j, 'draftVersion'),
    conversationId: jStrN(j, 'conversationId'),
  );
}

class BoardData {
  final String title;
  final int slots;
  final int slotsFilled;
  final Map<String, List<BoardCardItem>> columns;
  const BoardData({required this.title, this.slots = 0, this.slotsFilled = 0, required this.columns});

  factory BoardData.fromJson(Json j) {
    final c = jObj(j, 'campaign') ?? const {};
    final cols = jObj(j, 'columns') ?? const {};
    return BoardData(
      title: jStr(c, 'title'),
      slots: jInt(c, 'slots'),
      slotsFilled: jInt(c, 'slotsFilled'),
      columns: {for (final k in boardColumns) k: jList(cols, k, BoardCardItem.fromJson)},
    );
  }
}

class BoardMoveResult {
  final List<String> ok;
  final List<String> failedMessages;
  const BoardMoveResult({this.ok = const [], this.failedMessages = const []});
  factory BoardMoveResult.fromJson(Json j) => BoardMoveResult(
    ok: jStrList(j, 'ok'),
    failedMessages: jList(j, 'failed', (f) => jStr(f, 'message')),
  );
}
