import 'json.dart';

class SocialAccount {
  final String platform;
  final String username;
  final bool connected;
  final String status;
  final int? followers;
  final DateTime? lastSyncedAt;

  const SocialAccount({
    required this.platform,
    required this.username,
    this.connected = false,
    this.status = 'disconnected',
    this.followers,
    this.lastSyncedAt,
  });

  factory SocialAccount.fromJson(Json j) => SocialAccount(
    platform: jStr(j, 'platform'),
    username: jStr(j, 'username'),
    connected: jBool(j, 'connected'),
    status: jStr(j, 'status', 'disconnected'),
    followers: jIntN(j, 'followers'),
    lastSyncedAt: jDate(j, 'lastSyncedAt'),
  );

  Json toJson() => compact({
    'platform': platform,
    'username': username,
    'connected': connected,
    'status': status,
    'followers': followers,
    'lastSyncedAt': tsOut(lastSyncedAt),
  });
}

class PortfolioItem {
  final String id;
  final String brandName;
  final String title;
  final String type;
  final String? coverUrl;
  final String link;
  final int? views;
  final int? likes;
  final int position;

  const PortfolioItem({
    required this.id,
    required this.brandName,
    required this.title,
    this.type = 'reel',
    this.coverUrl,
    this.link = '',
    this.views,
    this.likes,
    this.position = 0,
  });

  factory PortfolioItem.fromJson(Json j) => PortfolioItem(
    id: jStr(j, 'id'),
    brandName: jStr(j, 'brandName'),
    title: jStr(j, 'title'),
    type: jStr(j, 'type', 'reel'),
    coverUrl: jStrN(j, 'coverUrl'),
    link: jStr(j, 'link'),
    views: jIntN(j, 'views'),
    likes: jIntN(j, 'likes'),
    position: jInt(j, 'position'),
  );

  Json toJson() => compact({
    'id': id,
    'brandName': brandName,
    'title': title,
    'type': type,
    'coverUrl': coverUrl,
    'link': link,
    'views': views,
    'likes': likes,
    'position': position,
  });
}

class PortfolioDraft {
  final String brandName;
  final String title;
  final String type;
  final String link;
  final String? coverKey;
  const PortfolioDraft({required this.brandName, required this.title, required this.type, required this.link, this.coverKey});
  Json toJson() => compact({'brandName': brandName, 'title': title, 'type': type, 'link': link, 'coverKey': coverKey});
}

class CreatorPublic {
  final String id;
  final String name;
  final String handle;
  final String? avatarUrl;
  final String? coverUrl;
  final String category;
  final String tier;
  final String city;
  final String? state;
  final List<String> languages;
  final int followers;
  final double engagementRate;
  final int avgViews;
  final int trustScore;
  final String trustBand;
  final bool premium;
  final int yearsExperience;
  final List<PortfolioItem>? portfolio;

  const CreatorPublic({
    required this.id,
    required this.name,
    required this.handle,
    this.avatarUrl,
    this.coverUrl,
    this.category = '',
    this.tier = 'nano',
    this.city = '',
    this.state,
    this.languages = const [],
    this.followers = 0,
    this.engagementRate = 0,
    this.avgViews = 0,
    this.trustScore = 0,
    this.trustBand = 'unverified',
    this.premium = false,
    this.yearsExperience = 0,
    this.portfolio,
  });

  factory CreatorPublic.fromJson(Json j) => CreatorPublic(
    id: jStr(j, 'id'),
    name: jStr(j, 'name'),
    handle: jStr(j, 'handle'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    coverUrl: jStrN(j, 'coverUrl'),
    category: jStr(j, 'category'),
    tier: jStr(j, 'tier', 'nano'),
    city: jStr(j, 'city'),
    state: jStrN(j, 'state'),
    languages: jStrList(j, 'languages'),
    followers: jInt(j, 'followers'),
    engagementRate: jDouble(j, 'engagementRate'),
    avgViews: jInt(j, 'avgViews'),
    trustScore: jInt(j, 'trustScore'),
    trustBand: jStr(j, 'trustBand', 'unverified'),
    premium: jBool(j, 'premium'),
    yearsExperience: jInt(j, 'yearsExperience'),
    portfolio: j['portfolio'] is List ? jList(j, 'portfolio', PortfolioItem.fromJson) : null,
  );

  Json toJson() => compact({
    'id': id,
    'name': name,
    'handle': handle,
    'avatarUrl': avatarUrl,
    'coverUrl': coverUrl,
    'category': category,
    'tier': tier,
    'city': city,
    'state': state,
    'languages': languages,
    'followers': followers,
    'engagementRate': engagementRate,
    'avgViews': avgViews,
    'trustScore': trustScore,
    'trustBand': trustBand,
    'premium': premium,
    'yearsExperience': yearsExperience,
    'portfolio': portfolio?.map((e) => e.toJson()).toList(),
  });
}

class CreatorProfile extends CreatorPublic {
  final String? bio;
  final int? ratePaise;
  final String email;
  final String whatsapp;
  final List<SocialAccount> socials;
  final String kycStatus;

  const CreatorProfile({
    required super.id,
    required super.name,
    required super.handle,
    super.avatarUrl,
    super.coverUrl,
    super.category,
    super.tier,
    super.city,
    super.state,
    super.languages,
    super.followers,
    super.engagementRate,
    super.avgViews,
    super.trustScore,
    super.trustBand,
    super.premium,
    super.yearsExperience,
    super.portfolio,
    this.bio,
    this.ratePaise,
    this.email = '',
    this.whatsapp = '',
    this.socials = const [],
    this.kycStatus = 'not_started',
  });

  factory CreatorProfile.fromJson(Json j) {
    final p = CreatorPublic.fromJson(j);
    return CreatorProfile(
      id: p.id,
      name: p.name,
      handle: p.handle,
      avatarUrl: p.avatarUrl,
      coverUrl: p.coverUrl,
      category: p.category,
      tier: p.tier,
      city: p.city,
      state: p.state,
      languages: p.languages,
      followers: p.followers,
      engagementRate: p.engagementRate,
      avgViews: p.avgViews,
      trustScore: p.trustScore,
      trustBand: p.trustBand,
      premium: p.premium,
      yearsExperience: p.yearsExperience,
      portfolio: p.portfolio,
      bio: jStrN(j, 'bio'),
      ratePaise: jIntN(j, 'ratePaise'),
      email: jStr(j, 'email'),
      whatsapp: jStr(j, 'whatsapp'),
      socials: jList(j, 'socials', SocialAccount.fromJson),
      kycStatus: jStr(j, 'kycStatus', 'not_started'),
    );
  }

  @override
  Json toJson() => compact({
    ...super.toJson(),
    'bio': bio,
    'ratePaise': ratePaise,
    'email': email,
    'whatsapp': whatsapp,
    'socials': socials.map((e) => e.toJson()).toList(),
    'kycStatus': kycStatus,
  });
}

class CreatorProfilePatch {
  final String? name;
  final String? bio;
  final String? category;
  final String? city;
  final String? state;
  final List<String>? languages;
  final int? ratePaise;
  final String? avatarKey;
  final String? coverKey;
  const CreatorProfilePatch({
    this.name,
    this.bio,
    this.category,
    this.city,
    this.state,
    this.languages,
    this.ratePaise,
    this.avatarKey,
    this.coverKey,
  });
  Json toJson() => compact({
    'name': name,
    'bio': bio,
    'category': category,
    'city': city,
    'state': state,
    'languages': languages,
    'ratePaise': ratePaise,
    'avatarKey': avatarKey,
    'coverKey': coverKey,
  });
}

class PortfolioTemplate {
  final String id;
  final String name;
  final String? previewUrl;
  final String accent;
  final String layout;
  const PortfolioTemplate({required this.id, required this.name, this.previewUrl, this.accent = '#111827', this.layout = 'grid-2'});
  factory PortfolioTemplate.fromJson(Json j) => PortfolioTemplate(
    id: jStr(j, 'key', jStr(j, 'id')),
    name: jStr(j, 'name'),
    previewUrl: jStrN(j, 'previewUrl'),
    accent: jStr(j, 'accent', '#111827'),
    layout: jStr(j, 'layout', 'grid-2'),
  );
  Json toJson() => compact({'id': id, 'name': name, 'previewUrl': previewUrl, 'accent': accent, 'layout': layout});
}

class TrustComponent {
  final String key;
  final String label;
  final double score;
  final double weight;
  final double? peerMedian;
  final double? value;
  final String reason;
  const TrustComponent({
    required this.key,
    required this.label,
    required this.score,
    required this.weight,
    this.peerMedian,
    this.value,
    this.reason = '',
  });
  factory TrustComponent.fromJson(Json j) => TrustComponent(
    key: jStr(j, 'key'),
    label: jStr(j, 'label'),
    score: jDouble(j, 'score'),
    weight: jDouble(j, 'weight'),
    peerMedian: jDoubleN(j, 'peerMedian'),
    value: jDoubleN(j, 'value'),
    reason: jStr(j, 'reason'),
  );
  Json toJson() =>
      compact({'key': key, 'label': label, 'score': score, 'weight': weight, 'peerMedian': peerMedian, 'value': value, 'reason': reason});
}

class TrustBreakdown {
  final int score;
  final String band;
  final double confidence;
  final List<TrustComponent> components;
  final List<String> caps;
  final DateTime? computedAt;
  const TrustBreakdown({
    required this.score,
    required this.band,
    this.confidence = 0,
    this.components = const [],
    this.caps = const [],
    this.computedAt,
  });
  factory TrustBreakdown.fromJson(Json j) => TrustBreakdown(
    score: jInt(j, 'score'),
    band: jStr(j, 'band', 'unverified'),
    confidence: jDouble(j, 'confidence'),
    components: jList(j, 'components', TrustComponent.fromJson),
    caps: jStrList(j, 'caps'),
    computedAt: jDate(j, 'computedAt'),
  );
  Json toJson() => compact({
    'score': score,
    'band': band,
    'confidence': confidence,
    'components': components.map((e) => e.toJson()).toList(),
    'caps': caps,
    'computedAt': tsOut(computedAt),
  });
}
