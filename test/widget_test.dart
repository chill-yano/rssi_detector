import 'package:flutter_test/flutter_test.dart';
import 'package:rssi_detection/src/rssi_app.dart';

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

    // Inspection viewport displays severity peek card and lesion chips
    expect(find.textContaining('Moderate RSSI'), findsWidgets);
    expect(find.textContaining('All ('), findsOneWidget);

    // Open clinical diagnosis sheet
    await tester.tap(find.byTooltip('Report & Export'));
    await tester.pumpAndSettle();

    expect(find.text('Sample: Moderate RSSI'), findsOneWidget);
    expect(find.text('Exact Foliar Union Coverage'), findsOneWidget);
    expect(find.text('Agronomic Prescription & Protocol'), findsOneWidget);
    expect(find.text('Copy Clinical Report'), findsOneWidget);
    expect(find.text('Copy JSON'), findsOneWidget);
  });
}
