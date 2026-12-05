import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'feedback.dart';

Future<bool> openExternal(BuildContext context, String url) async {
  final uri = Uri.tryParse(url);
  if (uri == null) {
    showSnack(context, 'Invalid link');
    return false;
  }
  try {
    final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!ok && context.mounted) showSnack(context, "Couldn't open $url");
    return ok;
  } catch (_) {
    if (context.mounted) showSnack(context, "Couldn't open $url");
    return false;
  }
}
