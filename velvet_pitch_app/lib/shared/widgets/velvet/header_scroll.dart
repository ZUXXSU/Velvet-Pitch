import 'package:flutter/widgets.dart';

class HeaderScrollBus {
  HeaderScrollBus._();

  static final ValueNotifier<ScrollNotification?> latest = ValueNotifier<ScrollNotification?>(null);

  static bool handle(ScrollNotification n) {
    if (n.metrics.axis == Axis.vertical) latest.value = n;
    return false;
  }
}

class HeaderScrollRelay extends StatelessWidget {
  final Widget child;
  const HeaderScrollRelay({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return NotificationListener<ScrollNotification>(onNotification: HeaderScrollBus.handle, child: child);
  }
}
