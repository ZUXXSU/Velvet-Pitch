import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/repositories/public_creator_repository.dart';
import 'feedback.dart';

Future<void> shareEntity(BuildContext context, WidgetRef ref, {required String kind, required String id, required String title}) async {
  final box = context.findRenderObject() as RenderBox?;
  final link = await ref.read(publicCreatorRepositoryProvider).share(kind, id);
  try {
    await SharePlus.instance.share(
      ShareParams(
        text: '$title ${link.url}',
        subject: title,
        sharePositionOrigin: box == null ? null : box.localToGlobal(Offset.zero) & box.size,
      ),
    );
  } catch (_) {
    await Clipboard.setData(ClipboardData(text: link.url));
    if (context.mounted) showSnack(context, 'Link copied');
  }
}
