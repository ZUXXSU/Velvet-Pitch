import 'json.dart';

class Me {
  final String id;
  final String kind;
  final String name;
  final String? avatarUrl;
  final String? creatorId;
  final String? brandId;
  final String? brandRole;
  final List<String> adminRoles;
  final List<String> permissions;
  final String? onboardingStage;

  const Me({
    required this.id,
    required this.kind,
    required this.name,
    this.avatarUrl,
    this.creatorId,
    this.brandId,
    this.brandRole,
    this.adminRoles = const [],
    this.permissions = const [],
    this.onboardingStage,
  });

  bool get isCreator => kind == 'creator';
  bool get isBrand => kind == 'brand_member';
  bool can(String permission) => permissions.contains(permission);

  factory Me.fromJson(Json j) => Me(
    id: jStr(j, 'id'),
    kind: jStr(j, 'kind', 'creator'),
    name: jStr(j, 'name'),
    avatarUrl: jStrN(j, 'avatarUrl'),
    creatorId: jStrN(j, 'creatorId'),
    brandId: jStrN(j, 'brandId'),
    brandRole: jStrN(j, 'brandRole'),
    adminRoles: jStrList(j, 'adminRoles'),
    permissions: jStrList(j, 'permissions'),
    onboardingStage: jStrN(j, 'onboardingStage'),
  );

  Json toJson() => compact({
    'id': id,
    'kind': kind,
    'name': name,
    'avatarUrl': avatarUrl,
    'creatorId': creatorId,
    'brandId': brandId,
    'brandRole': brandRole,
    'adminRoles': adminRoles,
    'permissions': permissions,
    'onboardingStage': onboardingStage,
  });
}

class AuthTokens {
  final String accessToken;
  final String refreshToken;
  final int expiresIn;
  final Me user;
  final bool isNewUser;

  const AuthTokens({
    required this.accessToken,
    required this.refreshToken,
    required this.expiresIn,
    required this.user,
    this.isNewUser = false,
  });

  factory AuthTokens.fromJson(Json j) => AuthTokens(
    accessToken: jStr(j, 'accessToken'),
    refreshToken: jStr(j, 'refreshToken'),
    expiresIn: jInt(j, 'expiresIn', 900),
    user: Me.fromJson(jObj(j, 'user') ?? const {}),
    isNewUser: jBool(j, 'isNewUser'),
  );

  Json toJson() => {
    'accessToken': accessToken,
    'refreshToken': refreshToken,
    'expiresIn': expiresIn,
    'user': user.toJson(),
    'isNewUser': isNewUser,
  };
}

class OtpSent {
  final String otpId;
  final String maskedTarget;
  final String channel;
  final int resendAfterSec;
  final int expiresInSec;

  const OtpSent({
    required this.otpId,
    required this.maskedTarget,
    required this.channel,
    this.resendAfterSec = 30,
    this.expiresInSec = 300,
  });

  factory OtpSent.fromJson(Json j) => OtpSent(
    otpId: jStr(j, 'otpId'),
    maskedTarget: jStr(j, 'maskedTarget'),
    channel: jStr(j, 'channel', 'whatsapp'),
    resendAfterSec: jInt(j, 'resendAfterSec', 30),
    expiresInSec: jInt(j, 'expiresInSec', 300),
  );

  Json toJson() => {
    'otpId': otpId,
    'maskedTarget': maskedTarget,
    'channel': channel,
    'resendAfterSec': resendAfterSec,
    'expiresInSec': expiresInSec,
  };
}

class InviteAcceptResult {
  final String brandId;
  final String brandName;
  final String role;
  final String userId;
  final String nextStep;
  final String? setPasswordToken;
  final DateTime? setPasswordExpiresAt;
  const InviteAcceptResult({
    required this.brandId,
    required this.brandName,
    required this.role,
    required this.userId,
    required this.nextStep,
    this.setPasswordToken,
    this.setPasswordExpiresAt,
  });

  factory InviteAcceptResult.fromJson(Json j) => InviteAcceptResult(
    brandId: jStr(j, 'brandId'),
    brandName: jStr(j, 'brandName'),
    role: jStr(j, 'role', 'analyst'),
    userId: jStr(j, 'userId'),
    nextStep: jStr(j, 'nextStep', 'sign_in'),
    setPasswordToken: jStrN(j, 'setPasswordToken'),
    setPasswordExpiresAt: jDate(j, 'setPasswordExpiresAt'),
  );

  Json toJson() => compact({
    'brandId': brandId,
    'brandName': brandName,
    'role': role,
    'userId': userId,
    'nextStep': nextStep,
    'setPasswordToken': setPasswordToken,
    'setPasswordExpiresAt': tsOut(setPasswordExpiresAt),
  });
}

class LoginResult {
  final AuthTokens? tokens;
  final String? mfaToken;
  const LoginResult({this.tokens, this.mfaToken});
  bool get mfaRequired => mfaToken != null;

  factory LoginResult.fromJson(Json j) =>
      jBool(j, 'mfaRequired') ? LoginResult(mfaToken: jStr(j, 'mfaToken')) : LoginResult(tokens: AuthTokens.fromJson(j));
}

class CreatorSignup {
  final String name;
  final String instagram;
  final String? youtube;
  final String email;
  final String whatsapp;
  final int yearsExperience;
  const CreatorSignup({
    required this.name,
    required this.instagram,
    this.youtube,
    required this.email,
    required this.whatsapp,
    required this.yearsExperience,
  });
  Json toJson() => compact({
    'name': name,
    'instagram': instagram,
    'youtube': youtube,
    'email': email,
    'whatsapp': whatsapp,
    'yearsExperience': yearsExperience,
  });
}

class BrandSignup {
  final String companyName;
  final String gstin;
  final String workEmail;
  final String phone;
  final String password;
  const BrandSignup({required this.companyName, required this.gstin, required this.workEmail, required this.phone, required this.password});
  Json toJson() => {'companyName': companyName, 'gstin': gstin, 'workEmail': workEmail, 'phone': phone, 'password': password};
}
