import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';
import 'core/theme.dart';
import 'state/app_state.dart';
import 'screens/splash.dart';

void main() {
  runApp(ChangeNotifierProvider(
      create: (_) => AppState(), child: const MonjazApp()));
}

class MonjazApp extends StatelessWidget {
  const MonjazApp({super.key});
  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'مُنجَز',
      debugShowCheckedModeBanner: false,
      theme: monjazTheme(),
      locale: const Locale('ar'),
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: const SplashScreen(),
    );
  }
}
