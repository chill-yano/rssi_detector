import 'dart:ui';
import 'package:flutter_test/flutter_test.dart';
import 'package:rssi_detection/src/models/rssi_assessment.dart';
import 'package:rssi_detection/src/widgets/sample_images.dart';
import 'package:rssi_detection/src/yolo/yolo_detector.dart';
import 'package:rssi_detection/src/yolo/yolo_types.dart';

void main() {
  group('RssiAssessment Tests', () {
    test('Empty detections evaluates to healthy', () {
      final assessment = RssiAssessment.fromDetections(
        [],
        imageWidth: 640,
        imageHeight: 640,
      );

      expect(assessment.severity, SeverityLevel.healthy);
      expect(assessment.lesionCount, 0);
      expect(assessment.maxConfidence, 0.0);
      expect(assessment.recommendations, isNotEmpty);
    });

    test('1 to 3 lesions evaluates to mild RSSI', () {
      final detections = [
        const Detection(
          box: Rect.fromLTWH(100, 100, 30, 20),
          label: 'rssi',
          confidence: 0.88,
          classIndex: 0,
        ),
        const Detection(
          box: Rect.fromLTWH(150, 200, 30, 20),
          label: 'rssi',
          confidence: 0.92,
          classIndex: 0,
        ),
      ];

      final assessment = RssiAssessment.fromDetections(
        detections,
        imageWidth: 640,
        imageHeight: 640,
      );

      expect(assessment.severity, SeverityLevel.mild);
      expect(assessment.lesionCount, 2);
      expect(assessment.maxConfidence, 0.92);
      expect(assessment.avgConfidence, 0.90);
    });

    test('4 to 8 lesions evaluates to moderate RSSI', () {
      final detections = List.generate(
        5,
        (i) => Detection(
          box: Rect.fromLTWH(50.0 * i, 50.0 * i, 40, 30),
          label: 'rssi',
          confidence: 0.80 + i * 0.02,
          classIndex: 0,
        ),
      );

      final assessment = RssiAssessment.fromDetections(
        detections,
        imageWidth: 640,
        imageHeight: 640,
      );

      expect(assessment.severity, SeverityLevel.moderate);
      expect(assessment.lesionCount, 5);
      expect(assessment.recommendations, isNotEmpty);
    });

    test('Report generation contains diagnosis and recommendations', () {
      final assessment = RssiAssessment.fromDetections(
        [
          const Detection(
            box: Rect.fromLTWH(100, 100, 50, 50),
            label: 'rssi',
            confidence: 0.94,
            classIndex: 0,
          ),
        ],
        imageWidth: 640,
        imageHeight: 640,
      );

      final report = assessment.formatReport();
      expect(report.contains('DIAGNOSIS: Mild RSSI'), isTrue);
      expect(report.contains('Lesions Detected: 1'), isTrue);
      expect(report.contains('RECOMMENDED ACTIONS:'), isTrue);
    });
  });

  group('Sample Leaf & Simulated YOLO Tests', () {
    test('Generates valid JPEG byte arrays for sample leaves', () {
      final infectedBytes = SampleLeafGenerator.createSugarcaneLeafImage(infected: true);
      final healthyBytes = SampleLeafGenerator.createSugarcaneLeafImage(infected: false);

      expect(infectedBytes, isNotEmpty);
      expect(healthyBytes, isNotEmpty);
      // Valid JPEG starts with 0xFF 0xD8
      expect(infectedBytes[0], 0xFF);
      expect(infectedBytes[1], 0xD8);
      expect(healthyBytes[0], 0xFF);
      expect(healthyBytes[1], 0xD8);
    });

    test('Simulated YOLO detects lesions on infected sample', () async {
      final detector = SimulatedYoloDetector();
      final infectedBytes = SampleLeafGenerator.createSugarcaneLeafImage(infected: true);

      final result = await detector.detect(infectedBytes);
      expect(result.detections, isNotEmpty);
      expect(result.detections.first.label, 'rssi');
      expect(result.imageWidth, 640);
      expect(result.imageHeight, 640);
    });
  });
}
