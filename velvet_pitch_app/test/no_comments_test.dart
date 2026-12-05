import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

class _Scanner {
  _Scanner(this.s);

  final String s;
  int i = 0;
  final List<int> commentLines = [];

  int get _line => '\n'.allMatches(s.substring(0, i)).length + 1;

  void run() {
    while (i < s.length) {
      _code(stopAtBrace: false);
    }
  }

  void _code({required bool stopAtBrace}) {
    var depth = 0;
    while (i < s.length) {
      final c = s[i];
      if (c == '/' && i + 1 < s.length && (s[i + 1] == '/' || s[i + 1] == '*')) {
        commentLines.add(_line);
        i += 2;
        continue;
      }
      if (c == '{') depth++;
      if (c == '}') {
        if (stopAtBrace && depth == 0) return;
        depth--;
      }
      if (c == "'" || c == '"') {
        _string();
        continue;
      }
      i++;
    }
  }

  void _string() {
    final q = s[i];
    final raw = i > 0 && s[i - 1] == 'r';
    final triple = s.startsWith(q * 3, i);
    i += triple ? 3 : 1;
    while (i < s.length) {
      final c = s[i];
      if (c == r'\' && !raw) {
        i += 2;
        continue;
      }
      if (triple ? s.startsWith(q * 3, i) : c == q) {
        i += triple ? 3 : 1;
        return;
      }
      if (c == r'$' && !raw && i + 1 < s.length && s[i + 1] == '{') {
        i += 2;
        _code(stopAtBrace: true);
        i++;
        continue;
      }
      i++;
    }
  }
}

List<File> _dartFiles(String dir) =>
    Directory(dir).listSync(recursive: true).whereType<File>().where((f) => f.path.endsWith('.dart')).toList();

void main() {
  for (final dir in ['lib', 'test']) {
    test('$dir contains zero comments', () {
      final offenders = <String>[];
      for (final f in _dartFiles(dir)) {
        final sc = _Scanner(f.readAsStringSync())..run();
        offenders.addAll(sc.commentLines.map((l) => '${f.path}:$l'));
      }
      expect(offenders, isEmpty);
    });
  }

  test('scanner ignores URLs in strings and flags real comments', () {
    expect((_Scanner("final a = 'https://x.y';")..run()).commentLines, isEmpty);
    expect((_Scanner("final a = '\${m['u']}//';")..run()).commentLines, isEmpty);
    expect((_Scanner('final a = 1; // note')..run()).commentLines, [1]);
    expect((_Scanner('/* x */ final a = 1;')..run()).commentLines, [1]);
  });

  test('yaml and json config contain zero comments', () {
    for (final path in ['pubspec.yaml', 'analysis_options.yaml']) {
      final offending = File(path).readAsLinesSync().where((l) => RegExp(r'(^|\s)#').hasMatch(l)).toList();
      expect(offending, isEmpty, reason: path);
    }
    for (final f in Directory('config').listSync().whereType<File>()) {
      expect(RegExp(r'^\s*(//|/\*)', multiLine: true).hasMatch(f.readAsStringSync()), isFalse, reason: f.path);
    }
  });
}
