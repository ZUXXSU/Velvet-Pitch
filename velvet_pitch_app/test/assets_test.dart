import 'dart:io';

import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_test/flutter_test.dart';

List<String> _appImagePaths() {
  final src = File('lib/shared/assets/app_images.dart').readAsStringSync();
  final base = RegExp(r"_base\s*=\s*'([^']+)'").firstMatch(src)!.group(1)!;
  return RegExp(r"'\$_base/([^']+)'").allMatches(src).map((m) => '$base/${m.group(1)}').toList();
}

List<String> _declared() {
  final pubspec = File('pubspec.yaml').readAsStringSync();
  return RegExp(r'^\s+- (assets/\S+)', multiLine: true).allMatches(pubspec).map((m) => m.group(1)!).toList();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final paths = _appImagePaths();
  final declared = _declared();

  test('AppImages lists a meaningful number of assets', () {
    expect(paths.length, greaterThan(40));
    expect(paths.toSet().length, paths.length);
  });

  test('every AppImages asset exists on disk', () {
    final missing = paths.where((p) => !File(p).existsSync()).toList();
    expect(missing, isEmpty);
  });

  test('every AppImages asset is covered by a pubspec asset declaration', () {
    final uncovered = paths.where((p) => !declared.any((d) => p == d || (d.endsWith('/') && p.startsWith(d)))).toList();
    expect(uncovered, isEmpty);
  });

  test('every pubspec asset declaration exists on disk', () {
    final missing = declared.where((d) => d.endsWith('/') ? !Directory(d).existsSync() : !File(d).existsSync()).toList();
    expect(missing, isEmpty);
  });

  test('every AppImages asset loads from the bundle and is a PNG', () async {
    for (final p in paths) {
      final data = await rootBundle.load(p);
      expect(data.lengthInBytes, greaterThan(8), reason: p);
      expect(data.getUint8(1), 0x50, reason: p);
      expect(data.getUint8(2), 0x4E, reason: p);
      expect(data.getUint8(3), 0x47, reason: p);
    }
  });

  test('every mock JSON declared in pubspec loads', () async {
    for (final d in declared.where((d) => d.endsWith('.json'))) {
      final text = await rootBundle.loadString(d);
      expect(text.trim(), isNotEmpty, reason: d);
    }
  });
}
