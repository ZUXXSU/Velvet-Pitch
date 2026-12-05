import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:velvet_pitch_app/shared/theme/theme_catalog.dart';

ThemeData velvetTheme(Brightness brightness) {
  final spec = ThemeCatalog.of(ThemeCatalog.defaultId);
  return ThemeData(useMaterial3: true, colorScheme: spec.scheme(brightness), extensions: [spec.tokens(brightness)]);
}

Future<void> pumpVelvet(WidgetTester tester, Widget child, {Brightness brightness = Brightness.light}) {
  return tester.pumpWidget(
    MaterialApp(
      theme: velvetTheme(brightness),
      home: Scaffold(body: Center(child: child)),
    ),
  );
}

void mockImageCachePlugins() {
  final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  final dir = Directory.systemTemp.createTempSync('velvet_test_');
  messenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), (call) async => dir.path);
  messenger.setMockMethodCallHandler(const MethodChannel('com.tekartik.sqflite'), (call) async {
    switch (call.method) {
      case 'getDatabasesPath':
        return dir.path;
      case 'openDatabase':
        return 1;
      case 'query':
        return {'columns': <String>[], 'rows': <List<Object?>>[]};
      case 'insert':
        return 1;
      case 'update':
      case 'delete':
        return 0;
      default:
        return null;
    }
  });
}
