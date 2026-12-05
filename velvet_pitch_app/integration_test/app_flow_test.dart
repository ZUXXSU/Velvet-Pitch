import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

import 'flows.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  group('unified login', () {
    testWidgets('dual-role user signs in once, picks brand, lands in brand shell', loginBifurcationFlow);
    testWidgets('creator-only user skips the chooser and lands on the feed', creatorOnlyLoginFlow);
  });

  testWidgets('feed card opens the brand page, follow, then an opportunity', feedToPageFlow);
}
