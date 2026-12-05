import 'package:flutter/material.dart';

import '../../core/network/api_exception.dart';
import '../widgets/velvet/glass/glass_controls.dart';

export '../widgets/velvet/glass/motion.dart' show showSuccess;

void showSnack(BuildContext context, String message) => showGlassToast(context, message);

String errorMessage(Object e) => ApiException.from(e).message;

void showError(BuildContext context, Object e) => showGlassToast(context, errorMessage(e), error: true);
