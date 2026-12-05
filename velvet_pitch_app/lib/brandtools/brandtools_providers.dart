import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/providers/session_controller.dart';
import 'brandtools_models.dart';
import 'brandtools_repository.dart';

typedef TemplatesQuery = ({String scope, String? category});

final templatesProvider = FutureProvider.autoDispose.family<TemplatesPage, TemplatesQuery>((ref, q) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandToolsRepositoryProvider).templates(q.scope, category: q.category);
});

final brandRoiProvider = FutureProvider.autoDispose.family<RoiReport, String>((ref, range) {
  ref.watch(currentUserIdProvider);
  return ref.watch(brandToolsRepositoryProvider).brandRoi(range);
});

final campaignRoiProvider = FutureProvider.autoDispose.family<RoiReport, String>((ref, id) => ref.watch(brandToolsRepositoryProvider).campaignRoi(id));

final myBrandsProvider = FutureProvider.autoDispose<List<AgencyBrand>>((ref) {
  ref.watch(currentUserIdProvider);
  ref.watch(sessionProvider.select((s) => s.session?.activeBrand?.brandId));
  return ref.watch(brandToolsRepositoryProvider).myBrands();
});

final agencyGrantsProvider = FutureProvider.autoDispose<AgencyGrants>((ref) => ref.watch(brandToolsRepositoryProvider).grants());
