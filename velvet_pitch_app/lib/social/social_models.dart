import '../core/models/models.dart';

const kReactionTypes = ['like', 'heart', 'fire', 'heart_eyes', 'clap', 'laugh'];
const kReactionPicker = ['heart', 'fire', 'heart_eyes', 'clap', 'laugh'];

String reactionEmoji(String type) => switch (type) {
  'heart' => '❤️',
  'fire' => '🔥',
  'heart_eyes' => '😍',
  'clap' => '👏',
  'laugh' => '😂',
  _ => '👍',
};

class PostAuthor {
  final String type;
  final String id;
  final String key;
  final String name;
  final String? avatarUrl;
  final AvatarFallback? avatarFallback;
  final bool verified;
  const PostAuthor({required this.type, required this.id, this.key = '', required this.name, this.avatarUrl, this.avatarFallback, this.verified = false});

  factory PostAuthor.fromJson(Json j) => PostAuthor(
    type: jStr(j, 'type', 'creator'),
    id: jStr(j, 'id'),
    key: jStr(j, 'key'),
    name: jStr(j, 'name'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    avatarFallback: AvatarFallback.fromJson(jObj(j, 'avatarFallback')),
    verified: jBool(j, 'verified'),
  );
}

class PostMedia {
  final String type;
  final String? url;
  final String key;
  const PostMedia({required this.type, this.url, required this.key});
  bool get isVideo => type == 'video';
  factory PostMedia.fromJson(Json j) => PostMedia(type: jStr(j, 'type', 'image'), url: jStrN(j, 'url'), key: jStr(j, 'key'));
}

class Mention {
  final String type;
  final String id;
  final String key;
  final String name;
  const Mention({required this.type, required this.id, required this.key, required this.name});
  factory Mention.fromJson(Json j) => Mention(type: jStr(j, 'type', 'creator'), id: jStr(j, 'id'), key: jStr(j, 'key'), name: jStr(j, 'name'));
}

class PostCampaign {
  final String id;
  final String title;
  final String? coverUrl;
  const PostCampaign({required this.id, required this.title, this.coverUrl});
  factory PostCampaign.fromJson(Json j) => PostCampaign(id: jStr(j, 'id'), title: jStr(j, 'title'), coverUrl: jStrN(j, 'coverUrl'));
}

class PostCounts {
  final int reactions;
  final int comments;
  final int shares;
  final Map<String, int> byType;
  const PostCounts({this.reactions = 0, this.comments = 0, this.shares = 0, this.byType = const {}});

  factory PostCounts.fromJson(Json j) {
    final by = jObj(j, 'byType') ?? const {};
    return PostCounts(
      reactions: jInt(j, 'reactions'),
      comments: jInt(j, 'comments'),
      shares: jInt(j, 'shares'),
      byType: {for (final k in by.keys) k: jInt(by, k)},
    );
  }

  PostCounts copyWith({int? reactions, int? comments, int? shares, Map<String, int>? byType}) => PostCounts(
    reactions: reactions ?? this.reactions,
    comments: comments ?? this.comments,
    shares: shares ?? this.shares,
    byType: byType ?? this.byType,
  );

  List<String> get topTypes {
    final list = byType.entries.where((e) => e.value > 0).toList()..sort((a, b) => b.value.compareTo(a.value));
    return list.take(3).map((e) => e.key).toList();
  }
}

class Post {
  final String id;
  final PostAuthor author;
  final String text;
  final List<PostMedia> media;
  final PostCampaign? campaign;
  final List<Mention> mentions;
  final PostCounts counts;
  final String? viewerReaction;
  final bool canEdit;
  final DateTime? createdAt;
  final DateTime? editedAt;

  const Post({
    required this.id,
    required this.author,
    this.text = '',
    this.media = const [],
    this.campaign,
    this.mentions = const [],
    this.counts = const PostCounts(),
    this.viewerReaction,
    this.canEdit = false,
    this.createdAt,
    this.editedAt,
  });

  factory Post.fromJson(Json j) {
    final viewer = jObj(j, 'viewer') ?? const {};
    final camp = jObj(j, 'campaign');
    return Post(
      id: jStr(j, 'id'),
      author: PostAuthor.fromJson(jObj(j, 'author') ?? const {}),
      text: jStr(j, 'text'),
      media: jList(j, 'media', PostMedia.fromJson),
      campaign: camp == null ? null : PostCampaign.fromJson(camp),
      mentions: jList(j, 'mentions', Mention.fromJson),
      counts: PostCounts.fromJson(jObj(j, 'counts') ?? const {}),
      viewerReaction: jStrN(viewer, 'reaction'),
      canEdit: jBool(viewer, 'canEdit'),
      createdAt: jDate(j, 'createdAt'),
      editedAt: jDate(j, 'editedAt'),
    );
  }

  Post copyWith({String? text, List<PostMedia>? media, PostCampaign? campaign, bool clearCampaign = false, PostCounts? counts, String? viewerReaction, bool clearReaction = false, DateTime? editedAt}) => Post(
    id: id,
    author: author,
    text: text ?? this.text,
    media: media ?? this.media,
    campaign: clearCampaign ? null : (campaign ?? this.campaign),
    mentions: mentions,
    counts: counts ?? this.counts,
    viewerReaction: clearReaction ? null : (viewerReaction ?? this.viewerReaction),
    canEdit: canEdit,
    createdAt: createdAt,
    editedAt: editedAt ?? this.editedAt,
  );
}

class PostComment {
  final String id;
  final String postId;
  final String? parentId;
  final PostAuthor author;
  final String text;
  final List<Mention> mentions;
  final int repliesCount;
  final List<PostComment> replies;
  final bool canDelete;
  final DateTime? createdAt;

  const PostComment({
    required this.id,
    required this.postId,
    this.parentId,
    required this.author,
    required this.text,
    this.mentions = const [],
    this.repliesCount = 0,
    this.replies = const [],
    this.canDelete = false,
    this.createdAt,
  });

  factory PostComment.fromJson(Json j) => PostComment(
    id: jStr(j, 'id'),
    postId: jStr(j, 'postId'),
    parentId: jStrN(j, 'parentId'),
    author: PostAuthor.fromJson(jObj(j, 'author') ?? const {}),
    text: jStr(j, 'text'),
    mentions: jList(j, 'mentions', Mention.fromJson),
    repliesCount: jInt(j, 'repliesCount'),
    replies: jList(j, 'replies', PostComment.fromJson),
    canDelete: jBool(jObj(j, 'viewer') ?? const {}, 'canDelete'),
    createdAt: jDate(j, 'createdAt'),
  );

  PostComment copyWith({List<PostComment>? replies, int? repliesCount}) => PostComment(
    id: id,
    postId: postId,
    parentId: parentId,
    author: author,
    text: text,
    mentions: mentions,
    repliesCount: repliesCount ?? this.repliesCount,
    replies: replies ?? this.replies,
    canDelete: canDelete,
    createdAt: createdAt,
  );
}

class MentionSuggestion {
  final String type;
  final String id;
  final String key;
  final String name;
  final String? avatarUrl;
  final bool verified;
  const MentionSuggestion({required this.type, required this.id, required this.key, required this.name, this.avatarUrl, this.verified = false});
  factory MentionSuggestion.fromJson(Json j) => MentionSuggestion(
    type: jStr(j, 'type', 'creator'),
    id: jStr(j, 'id'),
    key: jStr(j, 'key'),
    name: jStr(j, 'name'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    verified: jBool(j, 'verified'),
  );
}

class ReactionResult {
  final String? reaction;
  final PostCounts counts;
  const ReactionResult({this.reaction, required this.counts});
  factory ReactionResult.fromJson(Json j) =>
      ReactionResult(reaction: jStrN(j, 'reaction'), counts: PostCounts.fromJson(jObj(j, 'counts') ?? const {}));
}

class PostDraft {
  final String? asPageId;
  final String text;
  final List<String> mediaKeys;
  final String? campaignId;
  const PostDraft({this.asPageId, this.text = '', this.mediaKeys = const [], this.campaignId});
}
