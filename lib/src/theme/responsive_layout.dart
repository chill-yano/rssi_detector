import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import 'app_theme.dart';

/// Mobile-first viewport boundaries so the application scales responsively
/// across phone/tablet dimensions while preventing unconstrained shrinking
/// or ultra-wide desktop stretching.
abstract final class AppViewportBounds {
  static const double minWidth = 360.0;
  static const double minHeight = 620.0;

  static const double defaultMobileWidth = 430.0;
  static const double defaultMobileHeight = 840.0;

  /// Maximum interactive width of the mobile app container on wide screens
  /// (macOS, Web, Windows, Linux, iPad landscape).
  static const double maxMobileWidth = 520.0;
  static const double maxMobileHeight = 1040.0;
}

/// Adaptive layout metrics derived from the active bounded viewport.
class ResponsiveSpec {
  const ResponsiveSpec._({
    required this.width,
    required this.height,
  });

  final double width;
  final double height;

  factory ResponsiveSpec.of(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    return ResponsiveSpec._(width: size.width, height: size.height);
  }

  bool get isCompactWidth => width < 390.0;
  bool get isCompactHeight => height < 700.0;
  bool get isTallHeight => height >= 820.0;

  double get horizontalPadding => isCompactWidth ? 14.0 : 18.0;
  double get verticalPadding => isCompactHeight ? 8.0 : 12.0;
  double get sectionGap => isCompactHeight ? 10.0 : (isTallHeight ? 18.0 : 14.0);
  double get heroDiameter => isCompactHeight ? 96.0 : (isTallHeight ? 132.0 : 114.0);
  double get actionCardPadding => isCompactWidth ? 13.0 : 16.0;
}

/// Wraps the root [Navigator] inside a responsive mobile-bounded shell:
/// 1. Prevents UI crushing if a host window/browser shrinks below [AppViewportBounds.minWidth] x [AppViewportBounds.minHeight].
/// 2. Constrains wide desktop/tablet viewports to [AppViewportBounds.maxMobileWidth] with a sleek mobile frame.
class MobileBoundedFrame extends StatelessWidget {
  const MobileBoundedFrame({
    super.key,
    required this.child,
  });

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final rawW = mq.size.width;
    final rawH = mq.size.height;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    // Effective app dimensions clamped to mobile min & max limits
    final targetW = rawW.clamp(
      AppViewportBounds.minWidth,
      AppViewportBounds.maxMobileWidth,
    );
    final targetH = rawH.clamp(
      AppViewportBounds.minHeight,
      AppViewportBounds.maxMobileHeight,
    );

    final isFramedDesktop = rawW > AppViewportBounds.maxMobileWidth + 24 ||
        rawH > AppViewportBounds.maxMobileHeight + 24;
    final needsHorizontalFloor = rawW < AppViewportBounds.minWidth;
    final needsVerticalFloor = rawH < AppViewportBounds.minHeight;

    // Clamp text scaler subtly so extreme accessibility/OS scaling doesn't break HUD pills
    final clampedTextScaler = mq.textScaler.clamp(
      minScaleFactor: 0.85,
      maxScaleFactor: 1.2,
    );

    final innerMq = mq.copyWith(
      size: Size(targetW, targetH),
      textScaler: clampedTextScaler,
    );

    Widget appViewport = MediaQuery(
      data: innerMq,
      child: isFramedDesktop
          ? DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(28),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: isDark ? 0.55 : 0.12),
                    blurRadius: 36,
                    offset: const Offset(0, 14),
                  ),
                ],
              ),
              child: Container(
                width: targetW,
                height: targetH,
                foregroundDecoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(28),
                  border: Border.all(
                    color: isDark
                        ? AppPalette.darkBorder.withValues(alpha: 0.9)
                        : AppPalette.lightBorder,
                    width: 1.5,
                  ),
                ),
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(28),
                ),
                child: child,
              ),
            )
          : SizedBox(
              width: targetW,
              height: targetH,
              child: child,
            ),
    );

    // Guard against environments (e.g. narrow browser tabs) smaller than minimum mobile bounds
    if (needsHorizontalFloor) {
      appViewport = SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        physics: const ClampingScrollPhysics(),
        child: appViewport,
      );
    }
    if (needsVerticalFloor) {
      appViewport = SingleChildScrollView(
        scrollDirection: Axis.vertical,
        physics: const ClampingScrollPhysics(),
        child: appViewport,
      );
    }

    if (!isFramedDesktop && !needsHorizontalFloor && !needsVerticalFloor) {
      return appViewport;
    }

    return ColoredBox(
      color: isDark ? const Color(0xFF050A07) : const Color(0xFFE6EFE9),
      child: Center(
        child: Padding(
          padding: EdgeInsets.symmetric(
            vertical: isFramedDesktop
                ? math.max(0.0, math.min(20.0, (rawH - targetH) * 0.5))
                : 0.0,
          ),
          child: appViewport,
        ),
      ),
    );
  }
}
