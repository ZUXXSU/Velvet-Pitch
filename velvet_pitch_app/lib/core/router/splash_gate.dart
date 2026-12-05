import 'package:flutter/foundation.dart';

class SplashGate extends ChangeNotifier {
  bool _done = false;

  bool get done => _done;

  void reset() {
    _done = false;
  }

  void finish() {
    if (_done) return;
    _done = true;
    notifyListeners();
  }
}

final SplashGate splashGate = SplashGate();
