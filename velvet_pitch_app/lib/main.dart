import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:sentry_flutter/sentry_flutter.dart';

import 'core/config/env.dart';
import 'core/providers/providers.dart';
import 'core/push/push_service.dart';
import 'core/router/app_router.dart';
import 'core/telemetry/error_reporter.dart';
import 'l10n/app_localizations.dart';
import 'shared/widgets/offline_banner.dart';
import 'shared/settings/app_settings.dart';
import 'shared/settings/app_settings_scope.dart';
import 'shared/widgets/velvet/header_scroll.dart';

void main() => ErrorReporter.runGuarded(_boot);

Future<void> _boot() async {
  WidgetsFlutterBinding.ensureInitialized();
  ErrorReporter.install();
  final settings = await AppSettings.load();
  await PushService.initFirebase();
  final app = ProviderScope(child: VelvetApp(settings: settings));
  if (Env.sentryDsn.isEmpty) {
    runApp(app);
  } else {
    await SentryFlutter.init((o) {
      o.dsn = Env.sentryDsn;
      o.environment = Env.appEnv;
      o.tracesSampleRate = Env.isProd ? 0.1 : 1.0;
      o.sendDefaultPii = false;
    }, appRunner: () => runApp(app));
  }
}

class VelvetApp extends ConsumerStatefulWidget {
  final AppSettings settings;
  const VelvetApp({super.key, required this.settings});

  @override
  ConsumerState<VelvetApp> createState() => _VelvetAppState();
}

class _VelvetAppState extends ConsumerState<VelvetApp> {
  @override
  void initState() {
    super.initState();
    final push = ref.read(pushServiceProvider);
    push.start().then((_) {
      if (!mounted) return;
      ref.listenManual<SessionState>(sessionProvider, (_, next) => push.onSession(next), fireImmediately: true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final settings = widget.settings;
    final router = ref.watch(routerProvider);
    return AppSettingsScope(
      settings: settings,
      child: ListenableBuilder(
        listenable: settings,
        builder: (context, _) {
          return MaterialApp.router(
            title: 'Velvet Pitch',
            debugShowCheckedModeBanner: false,
            theme: settings.lightTheme,
            darkTheme: settings.darkTheme,
            themeMode: settings.themeMode,
            themeAnimationDuration: settings.reduceMotion ? Duration.zero : kThemeAnimationDuration,
            scaffoldMessengerKey: scaffoldMessengerKey,
            routerConfig: router,
            locale: settings.locale,
            supportedLocales: AppLocalizations.supportedLocales,
            localizationsDelegates: const [
              AppLocalizations.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            builder: (context, child) {
              final mq = MediaQuery.of(context);
              final resolvedBrightness = settings.themeMode == ThemeMode.system
                  ? mq.platformBrightness
                  : (settings.themeMode == ThemeMode.dark ? Brightness.dark : Brightness.light);
              return MediaQuery(
                data: mq.copyWith(
                  textScaler: TextScaler.linear(mq.textScaler.scale(1) * settings.textScale),
                  disableAnimations: mq.disableAnimations || settings.reduceMotion,
                ),
                child: AnnotatedRegion<SystemUiOverlayStyle>(
                  value: resolvedBrightness == Brightness.dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
                  child: HeaderScrollRelay(child: OfflineBanner(child: child!)),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
