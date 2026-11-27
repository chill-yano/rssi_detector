import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:rssi_detection/src/rssi_app.dart';
import 'package:rssi_detection/src/scan/scan_page.dart';
import 'package:rssi_detection/src/theme/responsive_layout.dart';

void main() {
  testWidgets('App boots to dashboard with scanner actions and 4 sample presets', (tester) async {
    await tester.pumpWidget(const RssiApp());
    await tester.pumpAndSettle();

    expect(find.text('RSSI Leaf Scanner'), findsOneWidget);
    expect(find.text('Camera'), findsOneWidget);
    expect(find.text('Gallery'), findsOneWidget);
    expect(find.text('Instant Test on Sample Leaves'), findsOneWidget);
    expect(find.text('Healthy Leaf'), findsOneWidget);
    expect(find.text('Mild RSSI'), findsOneWidget);
    expect(find.text('Moderate RSSI'), findsOneWidget);
    expect(find.text('Severe RSSI'), findsOneWidget);
  });

  testWidgets('Running a sample leaf preset opens interactive inspection viewport and diagnosis', (tester) async {
    await tester.pumpWidget(const RssiApp());
    await tester.pumpAndSettle();

    final moderatePreset = find.text('Moderate RSSI');
    await tester.ensureVisible(moderatePreset);
    await tester.pumpAndSettle();
    await tester.tap(moderatePreset);
    await tester.pumpAndSettle();

    expect(find.textContaining('Moderate RSSI'), findsWidgets);
    expect(find.textContaining('All ('), findsOneWidget);

    await tester.tap(find.byTooltip('Report & Export'));
    await tester.pumpAndSettle();

    expect(find.text('Sample: Moderate RSSI'), findsOneWidget);
    expect(find.text('Exact Foliar Union Coverage'), findsOneWidget);
    expect(find.text('Agronomic Prescription & Protocol'), findsOneWidget);
    expect(find.text('Copy Clinical Report'), findsOneWidget);
    expect(find.text('Copy JSON'), findsOneWidget);
  });

  testWidgets('MobileBoundedFrame enforces minimum floor on tiny viewports and max mobile width on desktop', (tester) async {
    // 1. Sub-minimum viewport (240x420) clamps inner MediaQuery to 360x620 with zero overflow
    tester.view.physicalSize = const Size(240, 420);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(const RssiApp());
    await tester.pumpAndSettle();

    final tinyScanSize = tester.getSize(find.byType(ScanPage));
    expect(tinyScanSize.width, AppViewportBounds.minWidth);
    expect(tinyScanSize.height, AppViewportBounds.minHeight);

    // 2. Wide desktop viewport (1280x900) bounds inner ScanPage width to 520px mobile limit
    tester.view.physicalSize = const Size(1280, 900);
    await tester.pumpAndSettle();

    final wideScanSize = tester.getSize(find.byType(ScanPage));
    expect(wideScanSize.width, AppViewportBounds.maxMobileWidth);
    expect(wideScanSize.height, 900.0);
  });

  testWidgets('macOS platform gracefully presents fallback sheet when Camera is tapped', (tester) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.macOS;
    try {
      await tester.pumpWidget(const RssiApp());
      await tester.pumpAndSettle();

      await tester.tap(find.text('Camera'));
      await tester.pumpAndSettle();

      expect(find.text('Camera Hardware Unavailable'), findsOneWidget);
      expect(find.text('Import Leaf Photo Instead'), findsOneWidget);
    } finally {
      debugDefaultTargetPlatformOverride = null;
    }
  });
}
