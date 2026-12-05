import 'package:flutter_test/flutter_test.dart';

import '../integration_test/flows.dart';

void main() {
  testWidgets('login bifurcation: dual user chooses brand', loginBifurcationFlow);
  testWidgets('login bifurcation: creator goes straight to the feed', creatorOnlyLoginFlow);
  testWidgets('feed to brand page to opportunity', feedToPageFlow);
}
