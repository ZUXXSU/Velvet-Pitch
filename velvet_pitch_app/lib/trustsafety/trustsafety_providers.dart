import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/providers/session_controller.dart';
import 'trustsafety_models.dart';
import 'trustsafety_repository.dart';

final escrowSideProvider = Provider<String>((ref) => ref.watch(sessionProvider.select((s) => s.isBrand)) ? 'brand' : 'creator');

final audienceQualityProvider = FutureProvider.autoDispose.family<AudienceQuality, String>((ref, creatorId) {
  return ref.watch(trustSafetyRepositoryProvider).audienceQuality(creatorId);
});

final myAudienceQualityProvider = FutureProvider.autoDispose<AudienceQuality>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(trustSafetyRepositoryProvider).myAudienceQuality();
});

final escrowListProvider = FutureProvider.autoDispose<List<Escrow>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(trustSafetyRepositoryProvider).escrows(ref.watch(escrowSideProvider));
});

final escrowDetailProvider = FutureProvider.autoDispose.family<Escrow, String>((ref, id) {
  return ref.watch(trustSafetyRepositoryProvider).escrow(ref.watch(escrowSideProvider), id);
});

final campaignProtectionProvider = FutureProvider.autoDispose.family<CampaignProtection, String>((ref, campaignId) {
  return ref.watch(trustSafetyRepositoryProvider).protection(campaignId);
});

final brandVerificationProvider = FutureProvider.autoDispose<BrandVerificationStatus>((ref) {
  return ref.watch(trustSafetyRepositoryProvider).verification();
});
