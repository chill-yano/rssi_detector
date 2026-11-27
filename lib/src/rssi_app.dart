import 'package:material_ui/material_ui.dart';

import 'scan/scan_page.dart';
import 'theme/app_theme.dart';
import 'theme/responsive_layout.dart';

class RssiApp extends StatefulWidget {
  const RssiApp({super.key, this.initialThemeMode = ThemeMode.system});

  final ThemeMode initialThemeMode;

  @override
  State<RssiApp> createState() => _RssiAppState();
}

class _RssiAppState extends State<RssiApp> {
  late ThemeMode _themeMode = widget.initialThemeMode;

  @override
  Widget build(BuildContext context) {
    return ThemeControllerScope(
      themeMode: _themeMode,
      onThemeModeChanged: (mode) {
        setState(() => _themeMode = mode);
      },
      child: MaterialApp(
        title: 'RSSI Sugarcane Leaf Scanner',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light(),
        darkTheme: AppTheme.dark(),
        themeMode: _themeMode,
        builder: (context, navigator) {
          if (navigator == null) return const SizedBox.shrink();
          return MobileBoundedFrame(child: navigator);
        },
        home: const ScanPage(),
      ),
    );
  }
}
