import 'application.dart';
import 'json.dart';

class BrandProfile {
  final String id;
  final String name;
  final String? logoUrl;
  final String? coverUrl;
  final String category;
  final String city;
  final bool verified;
  final double? rating;
  final String? gstin;
  final String? website;
  final String? about;
  final int campaignsCount;

  const BrandProfile({
    required this.id,
    required this.name,
    this.logoUrl,
    this.coverUrl,
    this.category = '',
    this.city = '',
    this.verified = false,
    this.rating,
    this.gstin,
    this.website,
    this.about,
    this.campaignsCount = 0,
  });

  factory BrandProfile.fromJson(Json j) => BrandProfile(
    id: jStr(j, 'id'),
    name: jStr(j, 'name'),
    logoUrl: jStrN(j, 'logoUrl'),
    coverUrl: jStrN(j, 'coverUrl'),
    category: jStr(j, 'category'),
    city: jStr(j, 'city'),
    verified: jBool(j, 'verified'),
    rating: jDoubleN(j, 'rating'),
    gstin: jStrN(j, 'gstin'),
    website: jStrN(j, 'website'),
    about: jStrN(j, 'about'),
    campaignsCount: jInt(j, 'campaignsCount'),
  );

  Json toJson() => compact({
    'id': id,
    'name': name,
    'logoUrl': logoUrl,
    'coverUrl': coverUrl,
    'category': category,
    'city': city,
    'verified': verified,
    'rating': rating,
    'gstin': gstin,
    'website': website,
    'about': about,
    'campaignsCount': campaignsCount,
  });
}

class BrandKpis {
  final int liveCampaigns;
  final int totalApplicants;
  final int activeCreators;
  final int totalReach;
  final int totalEngagement;
  final int spendMtdPaise;
  const BrandKpis({
    this.liveCampaigns = 0,
    this.totalApplicants = 0,
    this.activeCreators = 0,
    this.totalReach = 0,
    this.totalEngagement = 0,
    this.spendMtdPaise = 0,
  });
  factory BrandKpis.fromJson(Json j) => BrandKpis(
    liveCampaigns: jInt(j, 'liveCampaigns'),
    totalApplicants: jInt(j, 'totalApplicants'),
    activeCreators: jInt(j, 'activeCreators'),
    totalReach: jInt(j, 'totalReach'),
    totalEngagement: jInt(j, 'totalEngagement'),
    spendMtdPaise: jInt(j, 'spendMtdPaise'),
  );
  Json toJson() => {
    'liveCampaigns': liveCampaigns,
    'totalApplicants': totalApplicants,
    'activeCreators': activeCreators,
    'totalReach': totalReach,
    'totalEngagement': totalEngagement,
    'spendMtdPaise': spendMtdPaise,
  };
}

class BrandDashboard {
  final BrandKpis kpis;
  final List<({String day, int value})> weeklyReach;
  const BrandDashboard({required this.kpis, this.weeklyReach = const []});
  factory BrandDashboard.fromJson(Json j) => BrandDashboard(
    kpis: BrandKpis.fromJson(jObj(j, 'kpis') ?? const {}),
    weeklyReach: jList(j, 'weeklyReach', (d) => (day: jStr(d, 'day'), value: jInt(d, 'value'))),
  );
  Json toJson() => {
    'kpis': kpis.toJson(),
    'weeklyReach': [
      for (final d in weeklyReach) {'day': d.day, 'value': d.value},
    ],
  };
}

class CampaignReport {
  final String campaignId;
  final String title;
  final int reach;
  final int engagement;
  final double ctr;
  final int posts;
  final int cpePaise;
  const CampaignReport({
    required this.campaignId,
    required this.title,
    this.reach = 0,
    this.engagement = 0,
    this.ctr = 0,
    this.posts = 0,
    this.cpePaise = 0,
  });
  factory CampaignReport.fromJson(Json j) => CampaignReport(
    campaignId: jStr(j, 'campaignId'),
    title: jStr(j, 'title'),
    reach: jInt(j, 'reach'),
    engagement: jInt(j, 'engagement'),
    ctr: jDouble(j, 'ctr'),
    posts: jInt(j, 'posts'),
    cpePaise: jInt(j, 'cpePaise'),
  );
  Json toJson() => {
    'campaignId': campaignId,
    'title': title,
    'reach': reach,
    'engagement': engagement,
    'ctr': ctr,
    'posts': posts,
    'cpePaise': cpePaise,
  };
}

class TrackedPost {
  final String id;
  final String? applicationId;
  final String creatorId;
  final String creatorName;
  final String creatorHandle;
  final String? creatorAvatarUrl;
  final String? creatorCoverUrl;
  final String? creatorCategory;
  final String platform;
  final String url;
  final String status;
  final DateTime? postedAt;
  final PostMetrics? metrics;
  const TrackedPost({
    required this.id,
    this.applicationId,
    required this.creatorId,
    required this.creatorName,
    this.creatorHandle = '',
    this.creatorAvatarUrl,
    this.creatorCoverUrl,
    this.creatorCategory,
    this.platform = 'instagram',
    this.url = '',
    this.status = 'pending',
    this.postedAt,
    this.metrics,
  });
  factory TrackedPost.fromJson(Json j) => TrackedPost(
    id: jStr(j, 'id'),
    applicationId: jStrN(j, 'applicationId'),
    creatorId: jStr(j, 'creatorId'),
    creatorName: jStr(j, 'creatorName'),
    creatorHandle: jStr(j, 'creatorHandle'),
    creatorAvatarUrl: jStrN(j, 'creatorAvatarUrl'),
    creatorCoverUrl: jStrN(j, 'creatorCoverUrl'),
    creatorCategory: jStrN(j, 'creatorCategory'),
    platform: jStr(j, 'platform', 'instagram'),
    url: jStr(j, 'url'),
    status: jStr(j, 'status', 'pending'),
    postedAt: jDate(j, 'postedAt'),
    metrics: jObj(j, 'metrics') == null ? null : PostMetrics.fromJson(jObj(j, 'metrics')!),
  );
  Json toJson() => compact({
    'id': id,
    'applicationId': applicationId,
    'creatorId': creatorId,
    'creatorName': creatorName,
    'creatorHandle': creatorHandle,
    'creatorAvatarUrl': creatorAvatarUrl,
    'creatorCoverUrl': creatorCoverUrl,
    'creatorCategory': creatorCategory,
    'platform': platform,
    'url': url,
    'status': status,
    'postedAt': tsOut(postedAt),
    'metrics': metrics?.toJson(),
  });
}

class TeamMember {
  final String id;
  final String userId;
  final String name;
  final String email;
  final String role;
  final String? avatarUrl;
  final DateTime? lastActiveAt;
  const TeamMember({
    required this.id,
    required this.userId,
    required this.name,
    required this.email,
    required this.role,
    this.avatarUrl,
    this.lastActiveAt,
  });
  factory TeamMember.fromJson(Json j) => TeamMember(
    id: jStr(j, 'id'),
    userId: jStr(j, 'userId'),
    name: jStr(j, 'name'),
    email: jStr(j, 'email'),
    role: jStr(j, 'role', 'analyst'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    lastActiveAt: jDate(j, 'lastActiveAt'),
  );
  Json toJson() => compact({
    'id': id,
    'userId': userId,
    'name': name,
    'email': email,
    'role': role,
    'avatarUrl': avatarUrl,
    'lastActiveAt': tsOut(lastActiveAt),
  });
}

class TeamInvite {
  final String id;
  final String email;
  final String role;
  final DateTime? sentAt;
  final DateTime? expiresAt;
  const TeamInvite({required this.id, required this.email, required this.role, this.sentAt, this.expiresAt});
  factory TeamInvite.fromJson(Json j) => TeamInvite(
    id: jStr(j, 'id'),
    email: jStr(j, 'email'),
    role: jStr(j, 'role', 'analyst'),
    sentAt: jDate(j, 'sentAt'),
    expiresAt: jDate(j, 'expiresAt'),
  );
  Json toJson() => compact({'id': id, 'email': email, 'role': role, 'sentAt': tsOut(sentAt), 'expiresAt': tsOut(expiresAt)});
}

class Team {
  final List<TeamMember> members;
  final List<TeamInvite> invites;
  const Team({this.members = const [], this.invites = const []});
  factory Team.fromJson(Json j) => Team(
    members: jList(j, j.containsKey('members') ? 'members' : 'data', TeamMember.fromJson),
    invites: jList(j, 'invites', TeamInvite.fromJson),
  );
  Json toJson() => {'members': members.map((e) => e.toJson()).toList(), 'invites': invites.map((e) => e.toJson()).toList()};
}

class DelegationRules {
  final bool delegateToVelvet;
  final bool autoApprove;
  final double? minEngagement;
  final int? minFollowers;
  final int? minTrustScore;
  const DelegationRules({
    this.delegateToVelvet = false,
    this.autoApprove = false,
    this.minEngagement,
    this.minFollowers,
    this.minTrustScore,
  });
  factory DelegationRules.fromJson(Json j) => DelegationRules(
    delegateToVelvet: jBool(j, 'delegateToVelvet'),
    autoApprove: jBool(j, 'autoApprove'),
    minEngagement: jDoubleN(j, 'minEngagement'),
    minFollowers: jIntN(j, 'minFollowers'),
    minTrustScore: jIntN(j, 'minTrustScore'),
  );
  Json toJson() => {
    'delegateToVelvet': delegateToVelvet,
    'autoApprove': autoApprove,
    'minEngagement': minEngagement,
    'minFollowers': minFollowers,
    'minTrustScore': minTrustScore,
  };
}

const brandRoleLabels = <String, String>{
  'owner': 'Owner',
  'campaign_manager': 'Campaign Manager',
  'analyst': 'Analyst',
  'finance': 'Finance',
};
