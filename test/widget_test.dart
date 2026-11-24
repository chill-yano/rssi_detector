import 'package:flutter_test/flutter_test.dart';
import 'package:rssi_detection/src/rssi_app.dart';

void main() {
  testWidgets('App boots to scan screen with scanner actions', (tester) async {
    await tester.pumpWidget(const RssiApp());
    await tester.pumpAndSettle();

    expect(find.text('RSSI Leaf Scanner'), findsOneWidget);
    expect(find.text('Camera'), findsOneWidget);
    expect(find.text('Gallery'), findsOneWidget);
    expect(find.text('Instant Test on Sample Leaves'), findsOneWidget);
  });
}
