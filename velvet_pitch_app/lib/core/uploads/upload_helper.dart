import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../shared/util/feedback.dart';
import '../providers/providers.dart';

enum UploadSource { gallery, camera, file }

class UploadedFile {
  final String key;
  final String name;
  final Uint8List bytes;
  final String contentType;
  const UploadedFile({required this.key, required this.name, required this.bytes, required this.contentType});
}

String _contentTypeFor(String name, [String? fallback]) {
  final ext = name.split('.').last.toLowerCase();
  return switch (ext) {
    'jpg' || 'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
    'heic' => 'image/heic',
    'pdf' => 'application/pdf',
    _ => fallback ?? 'application/octet-stream',
  };
}

Future<UploadedFile?> pickAndUpload(
  BuildContext context,
  WidgetRef ref, {
  required String purpose,
  UploadSource source = UploadSource.gallery,
  List<String> allowedExtensions = const ['jpg', 'jpeg', 'png', 'pdf'],
  void Function(double progress)? onProgress,
}) async {
  try {
    String name;
    Uint8List bytes;
    String? mime;
    if (source == UploadSource.file) {
      final res = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: allowedExtensions);
      final f = res.firstOrNull;
      if (f == null) return null;
      name = f.name;
      bytes = await f.readAsBytes();
    } else {
      final x = await ImagePicker().pickImage(
        source: source == UploadSource.camera ? ImageSource.camera : ImageSource.gallery,
        maxWidth: 2048,
        imageQuality: 85,
      );
      if (x == null) return null;
      name = x.name;
      bytes = await x.readAsBytes();
      mime = x.mimeType;
    }
    final contentType = mime ?? _contentTypeFor(name);
    final uploads = ref.read(uploadsRepositoryProvider);
    final target = await uploads.presign(purpose: purpose, contentType: contentType, sizeBytes: bytes.length);
    final key = await uploads.upload(target, bytes, onProgress: onProgress);
    return UploadedFile(key: key, name: name, bytes: bytes, contentType: contentType);
  } catch (e) {
    if (context.mounted) showError(context, e);
    return null;
  }
}

Future<UploadedFile?> chooseAndUpload(
  BuildContext context,
  WidgetRef ref, {
  required String purpose,
  bool allowFiles = false,
  List<String> allowedExtensions = const ['jpg', 'jpeg', 'png', 'pdf'],
}) async {
  final source = await showModalBottomSheet<UploadSource>(
    context: context,
    builder: (c) => SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
            leading: const Icon(Icons.photo_camera_outlined),
            title: const Text('Take photo'),
            onTap: () => Navigator.pop(c, UploadSource.camera),
          ),
          ListTile(
            leading: const Icon(Icons.photo_library_outlined),
            title: const Text('Choose from gallery'),
            onTap: () => Navigator.pop(c, UploadSource.gallery),
          ),
          if (allowFiles)
            ListTile(
              leading: const Icon(Icons.description_outlined),
              title: const Text('Upload a file (PDF / image)'),
              onTap: () => Navigator.pop(c, UploadSource.file),
            ),
          const SizedBox(height: 12),
        ],
      ),
    ),
  );
  if (source == null || !context.mounted) return null;
  return pickAndUpload(context, ref, purpose: purpose, source: source, allowedExtensions: allowedExtensions);
}
