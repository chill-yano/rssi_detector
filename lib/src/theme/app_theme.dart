import 'package:material_ui/material_ui.dart';

/// Semantic color tokens and Material 3 theme definitions for the
/// Sugarcane RSSI Leaf Scanner precision-agronomy interface.
abstract final class AppPalette {
  // Brand botanical greens
  static const Color emeraldPrimary = Color(0xFF0F6848);
  static const Color emeraldDeep = Color(0xFF094831);
  static const Color emeraldBright = Color(0xFF10B981);
  static const Color chlorophyllMint = Color(0xFF00E676);

  // Light mode neutral & botanical surfaces
  static const Color lightBackground = Color(0xFFF4F8F5);
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightSurfaceAlt = Color(0xFFECF3EE);
  static const Color lightBorder = Color(0xFFDCE7DF);
  static const Color lightInk = Color(0xFF10231A);
  static const Color lightMuted = Color(0xFF52685C);

  // Dark mode obsidian canopy surfaces
  static const Color darkBackground = Color(0xFF09110D);
  static const Color darkSurface = Color(0xFF111D16);
  static const Color darkSurfaceAlt = Color(0xFF17271E);
  static const Color darkBorder = Color(0xFF23382C);
  static const Color darkInk = Color(0xFFF1F7F3);
  static const Color darkMuted = Color(0xFF94AC9E);

  // Viewport obsidian backdrop
  static const Color viewportObsidian = Color(0xFF060C09);
  static const Color hudGlass = Color(0xE00C1611);
}

abstract final class AppTheme {
  static ThemeData light() {
    final scheme = ColorScheme.fromSeed(
      seedColor: AppPalette.emeraldPrimary,
      brightness: Brightness.light,
      primary: AppPalette.emeraldPrimary,
      secondary: AppPalette.emeraldBright,
      surface: AppPalette.lightSurface,
      onSurface: AppPalette.lightInk,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: AppPalette.lightBackground,
      colorScheme: scheme,
      dividerColor: AppPalette.lightBorder,
      appBarTheme: const AppBarTheme(
        elevation: 0,
        scrolledUnderElevation: 0.5,
        backgroundColor: AppPalette.lightBackground,
        surfaceTintColor: Colors.transparent,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: AppPalette.lightInk,
          fontSize: 19,
          fontWeight: FontWeight.w800,
          letterSpacing: -0.4,
        ),
        iconTheme: IconThemeData(color: AppPalette.lightInk),
      ),
      cardTheme: CardThemeData(
        color: AppPalette.lightSurface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: const BorderSide(color: AppPalette.lightBorder, width: 1),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: AppPalette.emeraldPrimary,
          foregroundColor: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          textStyle: const TextStyle(
            fontWeight: FontWeight.w700,
            fontSize: 14.5,
            letterSpacing: 0.1,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppPalette.lightInk,
          side: const BorderSide(color: AppPalette.lightBorder),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5),
        ),
      ),
      sliderTheme: SliderThemeData(
        activeTrackColor: AppPalette.emeraldPrimary,
        thumbColor: AppPalette.emeraldPrimary,
        inactiveTrackColor: AppPalette.emeraldPrimary.withValues(alpha: 0.16),
        overlayColor: AppPalette.emeraldPrimary.withValues(alpha: 0.12),
        trackHeight: 5,
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    );
  }

  static ThemeData dark() {
    final scheme = ColorScheme.fromSeed(
      seedColor: AppPalette.emeraldPrimary,
      brightness: Brightness.dark,
      primary: AppPalette.emeraldBright,
      secondary: AppPalette.chlorophyllMint,
      surface: AppPalette.darkSurface,
      onSurface: AppPalette.darkInk,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: AppPalette.darkBackground,
      colorScheme: scheme,
      dividerColor: AppPalette.darkBorder,
      appBarTheme: const AppBarTheme(
        elevation: 0,
        scrolledUnderElevation: 0.5,
        backgroundColor: AppPalette.darkBackground,
        surfaceTintColor: Colors.transparent,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: AppPalette.darkInk,
          fontSize: 19,
          fontWeight: FontWeight.w800,
          letterSpacing: -0.4,
        ),
        iconTheme: IconThemeData(color: AppPalette.darkInk),
      ),
      cardTheme: CardThemeData(
        color: AppPalette.darkSurface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: const BorderSide(color: AppPalette.darkBorder, width: 1),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: const Color(0xFF128055),
          foregroundColor: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          textStyle: const TextStyle(
            fontWeight: FontWeight.w700,
            fontSize: 14.5,
            letterSpacing: 0.1,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppPalette.darkInk,
          side: const BorderSide(color: AppPalette.darkBorder),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5),
        ),
      ),
      sliderTheme: SliderThemeData(
        activeTrackColor: AppPalette.emeraldBright,
        thumbColor: AppPalette.emeraldBright,
        inactiveTrackColor: AppPalette.emeraldBright.withValues(alpha: 0.2),
        overlayColor: AppPalette.emeraldBright.withValues(alpha: 0.14),
        trackHeight: 5,
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    );
  }
}

/// Inherited controller enabling instant Light / Dark / System switching
/// anywhere in the widget tree (e.g. bright field sunlight vs indoor lab).
class ThemeControllerScope extends InheritedWidget {
  const ThemeControllerScope({
    super.key,
    required this.themeMode,
    required this.onThemeModeChanged,
    required super.child,
  });

  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeModeChanged;

  static ThemeControllerScope? maybeOf(BuildContext context) {
    return context.dependOnInheritedWidgetOfExactType<ThemeControllerScope>();
  }

  void cycleThemeMode() {
    final next = switch (themeMode) {
      ThemeMode.system => ThemeMode.light,
      ThemeMode.light => ThemeMode.dark,
      ThemeMode.dark => ThemeMode.system,
    };
    onThemeModeChanged(next);
  }

  @override
  bool updateShouldNotify(ThemeControllerScope oldWidget) {
    return oldWidget.themeMode != themeMode;
  }
}
