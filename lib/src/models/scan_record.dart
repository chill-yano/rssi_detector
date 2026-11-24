import 'dart:typed_data';
import 'rssi_assessment.dart';
import '../yolo/yolo_types.dart';

class ScanRecord {
  ScanRecord({
    required this.timestamp,
    required this.imageBytes,
    required this.result,
    required this.assessment,
    required this.sourceLabel,
  });

  final DateTime timestamp;
  final Uint8List imageBytes;
  final DetectionResult result;
  final RssiAssessment assessment;
  final String sourceLabel;
}
