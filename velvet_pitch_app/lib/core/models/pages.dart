import 'creator.dart';
import 'json.dart';
import 'trust.dart';

class PageSocials {
  final String? instagram;
  final String? youtube;
  final String? x;
  final String? linkedin;
  final String? facebook;

  const PageSocials({this.instagram, this.youtube, this.x, this.linkedin, this.facebook});

  factory PageSocials.fromJson(Json j) => PageSocials(
    instagram: jStrN(j, 'instagram'),
    youtube: jStrN(j, 'youtube'),
    x: jStrN(j, 'x'),
    linkedin: jStrN(j, 'linkedin'),
    facebook: jStrN(j, 'facebook'),
  );

  Json toJson() => compact({'instagram': instagram, 'youtube': youtube, 'x': x, 'linkedin': linkedin, 'facebook': facebook});

  Map<String, String> get entries => {
    if (instagram != null) 'Instagram': instagram!,
    if (youtube != null) 'YouTube': youtube!,
    if (x != null) 'X': x!,
    if (linkedin != null) 'LinkedIn': linkedin!,
    if (facebook != null) 'Facebook': facebook!,
  };
}

class PageSummary {
  final String id;
  final String slug;
  final String name;
  final String? logoUrl;
  final String categoryKey;
  final bool verified;
  final int followersCount;
  final String kind;
  final String? parentPageId;
  final String? tier;
  final RatingAggregate? rating;
  final AvatarFallback? avatarFallback;

  const PageSummary({
    required this.id,
    required this.slug,
    required this.name,
    this.logoUrl,
    this.categoryKey = '',
    this.verified = false,
    this.followersCount = 0,
    this.kind = 'independent',
    this.parentPageId,
    this.tier,
    this.rating,
    this.avatarFallback,
  });

  bool get isMaster => kind == 'master';
  bool get isBranch => kind == 'branch';

  PageSummary withFollowers(int n) => PageSummary(
    id: id,
    slug: slug,
    name: name,
    logoUrl: logoUrl,
    categoryKey: categoryKey,
    verified: verified,
    followersCount: n,
    kind: kind,
    parentPageId: parentPageId,
    tier: tier,
    rating: rating,
    avatarFallback: avatarFallback,
  );

  factory PageSummary.fromJson(Json j) => PageSummary(
    id: jStr(j, 'id'),
    slug: jStr(j, 'slug'),
    name: jStr(j, 'name'),
    logoUrl: jStrN(j, 'logoUrl'),
    categoryKey: jStr(j, 'categoryKey'),
    verified: jBool(j, 'verified'),
    followersCount: jInt(j, 'followersCount'),
    kind: jStr(j, 'kind', 'independent'),
    parentPageId: jStrN(j, 'parentPageId'),
    tier: jStrN(j, 'tier'),
    rating: RatingAggregate.fromJson(jObj(j, 'rating')),
    avatarFallback: AvatarFallback.fromJson(jObj(j, 'avatarFallback')),
  );

  Json toJson() => compact({
    'id': id,
    'slug': slug,
    'name': name,
    'logoUrl': logoUrl,
    'categoryKey': categoryKey,
    'verified': verified,
    'followersCount': followersCount,
    'kind': kind,
    'parentPageId': parentPageId,
    'tier': tier,
    'rating': rating?.toJson(),
    'avatarFallback': avatarFallback?.toJson(),
  });
}

class PageBrand {
  final String id;
  final String name;
  final String? logoUrl;
  final bool verified;
  const PageBrand({required this.id, required this.name, this.logoUrl, this.verified = false});

  factory PageBrand.fromJson(Json j) =>
      PageBrand(id: jStr(j, 'id'), name: jStr(j, 'name'), logoUrl: jStrN(j, 'logoUrl'), verified: jBool(j, 'verified'));

  Json toJson() => compact({'id': id, 'name': name, 'logoUrl': logoUrl, 'verified': verified});
}

class PageAccount {
  final String brandId;
  final String name;
  final String? logoUrl;
  final String role;
  final DateTime? addedAt;
  const PageAccount({required this.brandId, required this.name, this.logoUrl, this.role = 'editor', this.addedAt});

  bool get isOwner => role == 'owner';

  factory PageAccount.fromJson(Json j) => PageAccount(
    brandId: jStr(j, 'brandId'),
    name: jStr(j, 'name'),
    logoUrl: jStrN(j, 'logoUrl'),
    role: jStr(j, 'role', 'editor'),
    addedAt: jDate(j, 'addedAt'),
  );

  Json toJson() => compact({'brandId': brandId, 'name': name, 'logoUrl': logoUrl, 'role': role, 'addedAt': tsOut(addedAt)});
}

class BrandPage {
  final PageSummary summary;
  final String? coverUrl;
  final String? bio;
  final String? website;
  final PageSocials socials;
  final int campaignsCount;
  final bool following;
  final List<PageBrand> brands;
  final DateTime? createdAt;
  final String? myRole;
  final List<PageAccount> accounts;
  final PageSummary? parent;
  final int branchesCount;
  final String status;

  const BrandPage({
    required this.summary,
    this.coverUrl,
    this.bio,
    this.website,
    this.socials = const PageSocials(),
    this.campaignsCount = 0,
    this.following = false,
    this.brands = const [],
    this.createdAt,
    this.myRole,
    this.accounts = const [],
    this.parent,
    this.branchesCount = 0,
    this.status = 'active',
  });

  String get id => summary.id;
  String get kind => summary.kind;
  bool get isMaster => summary.isMaster;
  bool get isBranch => summary.isBranch;
  String? get tier => summary.tier;
  RatingAggregate? get rating => summary.rating;
  bool get isRestricted => status == 'suspended' || status == 'terminated';
  String get slug => summary.slug;
  String get name => summary.name;
  String? get logoUrl => summary.logoUrl;
  bool get verified => summary.verified;
  int get followersCount => summary.followersCount;
  String get categoryKey => summary.categoryKey;
  bool get isOwner => myRole == 'owner';

  factory BrandPage.fromJson(Json j) => BrandPage(
    summary: PageSummary.fromJson(j),
    coverUrl: jStrN(j, 'coverUrl'),
    bio: jStrN(j, 'bio'),
    website: jStrN(j, 'website'),
    socials: PageSocials.fromJson(jObj(j, 'socials') ?? const {}),
    campaignsCount: jInt(j, 'campaignsCount'),
    following: jBool(j, 'following'),
    brands: jList(j, 'brands', PageBrand.fromJson),
    createdAt: jDate(j, 'createdAt'),
    myRole: jStrN(j, 'myRole'),
    accounts: jList(j, 'accounts', PageAccount.fromJson),
    parent: jObj(j, 'parent') == null ? null : PageSummary.fromJson(jObj(j, 'parent')!),
    branchesCount: jInt(j, 'branchesCount'),
    status: jStr(j, 'status', 'active'),
  );

  Json toJson() => compact({
    ...summary.toJson(),
    'coverUrl': coverUrl,
    'bio': bio,
    'website': website,
    'socials': socials.toJson(),
    'campaignsCount': campaignsCount,
    'following': following,
    'brands': brands.map((e) => e.toJson()).toList(),
    'createdAt': tsOut(createdAt),
    'myRole': myRole,
    'accounts': accounts.map((e) => e.toJson()).toList(),
  });

  BrandPage copyWith({bool? following, int? followersCount, List<PageAccount>? accounts}) => BrandPage(
    summary: followersCount == null ? summary : summary.withFollowers(followersCount),
    coverUrl: coverUrl,
    bio: bio,
    website: website,
    socials: socials,
    campaignsCount: campaignsCount,
    following: following ?? this.following,
    brands: brands,
    createdAt: createdAt,
    myRole: myRole,
    accounts: accounts ?? this.accounts,
    parent: parent,
    branchesCount: branchesCount,
    status: status,
  );
}

class PageDraft {
  final String name;
  final String? slug;
  final String categoryKey;
  final String? bio;
  final String? website;
  final PageSocials socials;
  final String? logoKey;
  final String? coverKey;

  const PageDraft({
    required this.name,
    this.slug,
    required this.categoryKey,
    this.bio,
    this.website,
    this.socials = const PageSocials(),
    this.logoKey,
    this.coverKey,
  });

  Json toJson() => compact({
    'name': name,
    'slug': slug,
    'categoryKey': categoryKey,
    'bio': bio,
    'website': website,
    'socials': socials.toJson(),
    'logoKey': logoKey,
    'coverKey': coverKey,
  });
}

class FeedItem {
  final String id;
  final String title;
  final String? coverUrl;
  final String type;
  final String contentType;
  final int? budgetPaise;
  final int? productValuePaise;
  final List<String> deliverables;
  final int slots;
  final int slotsFilled;
  final int applicantsCount;
  final DateTime? deadline;
  final String? categoryKey;
  final DateTime? publishedAt;
  final int creditCost;
  final PageSummary? page;
  final PageBrand brand;
  final bool saved;
  final bool hasApplied;
  final bool sponsored;
  final String? boostId;
  final bool urgent;
  final bool featured;
  final String? label;

  const FeedItem({
    required this.id,
    required this.title,
    this.coverUrl,
    this.type = 'paid',
    this.contentType = 'reel',
    this.budgetPaise,
    this.productValuePaise,
    this.deliverables = const [],
    this.slots = 0,
    this.slotsFilled = 0,
    this.applicantsCount = 0,
    this.deadline,
    this.categoryKey,
    this.publishedAt,
    this.creditCost = 0,
    this.page,
    required this.brand,
    this.saved = false,
    this.hasApplied = false,
    this.sponsored = false,
    this.boostId,
    this.urgent = false,
    this.featured = false,
    this.label,
  });

  bool get isPaid => type == 'paid';
  int get valuePaise => (isPaid ? budgetPaise : productValuePaise) ?? 0;
  String get authorName => page?.name ?? brand.name;
  String? get authorLogo => page?.logoUrl ?? brand.logoUrl;
  bool get authorVerified => page?.verified ?? brand.verified;

  factory FeedItem.fromJson(Json j) => FeedItem(
    id: jStr(j, 'id'),
    title: jStr(j, 'title'),
    coverUrl: jStrN(j, 'coverUrl'),
    type: jStr(j, 'type', 'paid'),
    contentType: jStr(j, 'contentType', 'reel'),
    budgetPaise: jIntN(j, 'budgetPaise'),
    productValuePaise: jIntN(j, 'productValuePaise'),
    deliverables: jStrList(j, 'deliverables'),
    slots: jInt(j, 'slots'),
    slotsFilled: jInt(j, 'slotsFilled'),
    applicantsCount: jInt(j, 'applicantsCount'),
    deadline: jDate(j, 'deadline'),
    categoryKey: jStrN(j, 'categoryKey'),
    publishedAt: jDate(j, 'publishedAt'),
    creditCost: jInt(j, 'creditCost'),
    page: jObj(j, 'page') == null ? null : PageSummary.fromJson(jObj(j, 'page')!),
    brand: PageBrand.fromJson(jObj(j, 'brand') ?? const {}),
    saved: jBool(j, 'saved'),
    hasApplied: jBool(j, 'hasApplied'),
    sponsored: jBool(j, 'sponsored'),
    boostId: jStrN(j, 'boostId'),
    urgent: jBool(j, 'urgent'),
    featured: jBool(j, 'featured'),
    label: jStrN(j, 'label'),
  );

  Json toJson() => compact({
    'id': id,
    'title': title,
    'coverUrl': coverUrl,
    'type': type,
    'contentType': contentType,
    'budgetPaise': budgetPaise,
    'productValuePaise': productValuePaise,
    'deliverables': deliverables,
    'slots': slots,
    'slotsFilled': slotsFilled,
    'applicantsCount': applicantsCount,
    'deadline': dayOut(deadline),
    'categoryKey': categoryKey,
    'publishedAt': tsOut(publishedAt),
    'creditCost': creditCost,
    'page': page?.toJson(),
    'brand': brand.toJson(),
    'saved': saved,
    'hasApplied': hasApplied,
    'sponsored': sponsored,
    'boostId': boostId,
    'urgent': urgent,
    'featured': featured,
    'label': label,
  });

  FeedItem copyWith({bool? saved}) => FeedItem(
    id: id,
    title: title,
    coverUrl: coverUrl,
    type: type,
    contentType: contentType,
    budgetPaise: budgetPaise,
    productValuePaise: productValuePaise,
    deliverables: deliverables,
    slots: slots,
    slotsFilled: slotsFilled,
    applicantsCount: applicantsCount,
    deadline: deadline,
    categoryKey: categoryKey,
    publishedAt: publishedAt,
    creditCost: creditCost,
    page: page,
    brand: brand,
    saved: saved ?? this.saved,
    hasApplied: hasApplied,
    sponsored: sponsored,
    boostId: boostId,
    urgent: urgent,
    featured: featured,
    label: label,
  );
}

class CursorList<T> {
  final List<T> data;
  final String? nextCursor;
  final int limit;
  const CursorList({required this.data, this.nextCursor, this.limit = 20});

  bool get hasMore => nextCursor != null;

  factory CursorList.fromJson(Json j, T Function(Json) f) {
    final meta = jObj(j, 'meta') ?? const {};
    return CursorList(data: jList(j, 'data', f), nextCursor: jStrN(meta, 'nextCursor'), limit: jInt(meta, 'limit', 20));
  }
}

class SearchResults {
  final List<PageSummary> pages;
  final List<FeedItem> campaigns;
  final List<CreatorPublic> creators;
  const SearchResults({this.pages = const [], this.campaigns = const [], this.creators = const []});

  bool get isEmpty => pages.isEmpty && campaigns.isEmpty && creators.isEmpty;

  factory SearchResults.fromJson(Json j) => SearchResults(
    pages: jList(j, 'pages', PageSummary.fromJson),
    campaigns: jList(j, 'campaigns', FeedItem.fromJson),
    creators: jList(j, 'creators', CreatorPublic.fromJson),
  );
}

class FollowResult {
  final bool following;
  final int followersCount;
  const FollowResult({required this.following, required this.followersCount});

  factory FollowResult.fromJson(Json j) => FollowResult(following: jBool(j, 'following'), followersCount: jInt(j, 'followersCount'));
}

class SessionUser {
  final String id;
  final String kind;
  final String name;
  final String? avatarUrl;
  final String? email;
  final String? phone;
  const SessionUser({required this.id, required this.kind, required this.name, this.avatarUrl, this.email, this.phone});

  factory SessionUser.fromJson(Json j) => SessionUser(
    id: jStr(j, 'id'),
    kind: jStr(j, 'kind', 'creator'),
    name: jStr(j, 'name'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    email: jStrN(j, 'email'),
    phone: jStrN(j, 'phone'),
  );
}

class SessionCreator {
  final String id;
  final String name;
  final String? handle;
  final String? avatarUrl;
  final String? onboardingStage;
  final String? tier;
  const SessionCreator({required this.id, required this.name, this.handle, this.avatarUrl, this.onboardingStage, this.tier});

  factory SessionCreator.fromJson(Json j) => SessionCreator(
    id: jStr(j, 'id'),
    name: jStr(j, 'name'),
    handle: jStrN(j, 'handle'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    onboardingStage: jStrN(j, 'onboardingStage'),
    tier: jStrN(j, 'tier'),
  );
}

class MembershipPage {
  final String id;
  final String slug;
  final String name;
  final String? logoUrl;
  final bool verified;
  final String role;
  const MembershipPage({
    required this.id,
    required this.slug,
    required this.name,
    this.logoUrl,
    this.verified = false,
    this.role = 'editor',
  });

  factory MembershipPage.fromJson(Json j) => MembershipPage(
    id: jStr(j, 'id'),
    slug: jStr(j, 'slug'),
    name: jStr(j, 'name'),
    logoUrl: jStrN(j, 'logoUrl'),
    verified: jBool(j, 'verified'),
    role: jStr(j, 'role', 'editor'),
  );
}

class BrandMembership {
  final String brandId;
  final String name;
  final String? logoUrl;
  final String role;
  final String status;
  final bool active;
  final List<MembershipPage> pages;
  const BrandMembership({
    required this.brandId,
    required this.name,
    this.logoUrl,
    this.role = 'owner',
    this.status = 'active',
    this.active = false,
    this.pages = const [],
  });

  factory BrandMembership.fromJson(Json j) => BrandMembership(
    brandId: jStr(j, 'brandId'),
    name: jStr(j, 'name'),
    logoUrl: jStrN(j, 'logoUrl'),
    role: jStr(j, 'role', 'owner'),
    status: jStr(j, 'status', 'active'),
    active: jBool(j, 'active'),
    pages: jList(j, 'pages', MembershipPage.fromJson),
  );
}

class AppSession {
  final SessionUser user;
  final List<String> roles;
  final String primaryRole;
  final SessionCreator? creator;
  final List<BrandMembership> brandMemberships;
  final String? onboardingStage;
  final List<String> permissions;

  const AppSession({
    required this.user,
    this.roles = const [],
    this.primaryRole = 'creator',
    this.creator,
    this.brandMemberships = const [],
    this.onboardingStage,
    this.permissions = const [],
  });

  bool get hasCreator => roles.contains('creator');
  bool get hasBrand => roles.contains('brand');
  bool get needsChoice => (hasCreator && hasBrand) || brandMemberships.length > 1;
  BrandMembership? get activeBrand {
    for (final m in brandMemberships) {
      if (m.active) return m;
    }
    return brandMemberships.isEmpty ? null : brandMemberships.first;
  }

  factory AppSession.fromJson(Json j) => AppSession(
    user: SessionUser.fromJson(jObj(j, 'user') ?? const {}),
    roles: jStrList(j, 'roles'),
    primaryRole: jStr(j, 'primaryRole', 'creator'),
    creator: jObj(j, 'creator') == null ? null : SessionCreator.fromJson(jObj(j, 'creator')!),
    brandMemberships: jList(j, 'brandMemberships', BrandMembership.fromJson),
    onboardingStage: jStrN(j, 'onboardingStage'),
    permissions: jStrList(j, 'permissions'),
  );
}

typedef FeedQuery = ({String? q, String? category, String? type});

const FeedQuery kFeedAll = (q: null, category: null, type: null);
