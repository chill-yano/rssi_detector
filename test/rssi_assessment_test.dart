import 'dart:convert';
import 'dart:ui';
import 'package:flutter_test/flutter_test.dart';
import 'package:rssi_detection/src/models/rssi_assessment.dart';
import 'package:rssi_detection/src/models/scan_record.dart';
import 'package:rssi_detection/src/widgets/sample_images.dart';
import 'package:rssi_detection/src/yolo/yolo_detector.dart';
import 'package:rssi_detection/src/yolo/yolo_types.dart';

void main() {
  group('RssiAssessment & Geometry Tests', () {
    test('Empty detections evaluates to healthy with zero risk', () {
      final assessment = RssiAssessment.fromDetections(
        [],
        imageWidth: 640,
        imageHeight: 640,
      );

      expect(assessment.severity, SeverityLevel.healthy);
      expect(assessment.lesionCount, 0);
      expect(assessment.riskIndex, 0);
      expect(assessment.maxConfidence, 0.0);
      expect(assessment.recommendations, isNotEmpty);
    });

    test('1 to 3 lesions evaluates to mild RSSI and classifies morphotypes', () {
      final detections = [
        const Detection(
          box: Rect.fromLTWH(100, 100, 18, 48), // Elongated -> Red Stripe
          label: 'rssi',
          confidence: 0.88,
          classIndex: 0,
        ),
        const Detection(
          box: Rect.fromLTWH(200, 200, 34, 30), // Compact -> Ring Spot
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
      expect(assessment.stripeCount, 1);
      expect(assessment.ringSpotCount, 1);
      expect(assessment.maxConfidence, 0.92);
      expect(assessment.avgConfidence, 0.90);
      expect(assessment.riskIndex, greaterThan(0));
    });

    test('4 to 8 lesions evaluates to moderate RSSI', () {
      final detections = List.generate(
        5,
        (i) => Detection(
          box: Rect.fromLTWH(60.0 * i, 50.0 * i, 40, 30),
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

    test('Exact union area avoids double-counting overlapping bounding boxes', () {
      const boxA = Rect.fromLTWH(100, 100, 100, 100); // 10,000
      const boxB = Rect.fromLTWH(150, 100, 100, 100); // 10,000, overlap = 50x100 = 5,000

      final union = RssiAssessment.computeExactUnionArea([boxA, boxB]);
      expect(union, closeTo(15000.0, 0.01));

      final identicalUnion = RssiAssessment.computeExactUnionArea([boxA, boxA]);
      expect(identicalUnion, closeTo(10000.0, 0.01));
    });

    test('Text and JSON reports contain clinical diagnosis and telemetry', () {
      const detections = [
        Detection(
          box: Rect.fromLTWH(100, 100, 50, 25),
          label: 'rssi',
          confidence: 0.94,
          classIndex: 0,
        ),
      ];
      final assessment = RssiAssessment.fromDetections(
        detections,
        imageWidth: 640,
        imageHeight: 640,
      );

      final report = assessment.formatReport(
        scanTitle: 'Block A Test',
        fieldNote: 'Co 86032',
        inferenceTimeMs: 28,
      );
      expect(report.contains('DIAGNOSIS: Mild RSSI'), isTrue);
      expect(report.contains('Lesions Detected: 1'), isTrue);
      expect(report.contains('Co 86032'), isTrue);
      expect(report.contains('RECOMMENDED ACTIONS:'), isTrue);

      final jsonRaw = assessment.toJsonReport(
        scanTitle: 'Block A Test',
        fieldNote: 'Co 86032',
        detections: detections,
      );
      final parsed = jsonDecode(jsonRaw) as Map<String, dynamic>;
      expect(parsed['severity'], 'mild');
      expect(parsed['lesionCount'], 1);
      expect(parsed['fieldNote'], 'Co 86032');
      expect((parsed['detections'] as List).length, 1);
    });

    test('SessionSummary aggregates incidence rate and exports valid CSV', () {
      final bytes = SampleLeafGenerator.createPreset(SampleLeafPreset.healthy);
      final healthyAssessment = RssiAssessment.fromDetections(
        [],
        imageWidth: 640,
        imageHeight: 640,
      );
      final infectedAssessment = RssiAssessment.fromDetections(
        const [
          Detection(
            box: Rect.fromLTWH(80, 90, 20, 45),
            label: 'rssi',
            confidence: 0.91,
            classIndex: 0,
          ),
        ],
        imageWidth: 640,
        imageHeight: 640,
      );

      final records = [
        ScanRecord(
          timestamp: DateTime(2026, 11, 27, 9, 30),
          imageBytes: bytes,
          result: const DetectionResult(detections: [], imageWidth: 640, imageHeight: 640),
          assessment: healthyAssessment,
          sourceLabel: 'Row 1',
        ),
        ScanRecord(
          timestamp: DateTime(2026, 11, 27, 9, 35),
          imageBytes: bytes,
          result: const DetectionResult(detections: [], imageWidth: 640, imageHeight: 640),
          assessment: infectedAssessment,
          sourceLabel: 'Row 2',
          fieldNote: 'Block B, East',
        ),
      ];

      final summary = SessionSummary.fromRecords(records);
      expect(summary.totalScans, 2);
      expect(summary.infectedScans, 1);
      expect(summary.incidenceRatePct, 50.0);

      final csv = SessionSummary.exportCsv(records);
      expect(csv.contains('timestamp,source,severity'), isTrue);
      expect(csv.contains('"Block B, East"'), isTrue);
    });
  });

  group('4-Stage Sample Leaves & Spatial CV Detector Tests', () {
    test('Generates valid JPEG byte arrays across all 4 presets', () {
      for (final preset in SampleLeafPreset.values) {
        final bytes = SampleLeafGenerator.createPreset(preset);
        expect(bytes, isNotEmpty);
        expect(bytes[0], 0xFF);
        expect(bytes[1], 0xD8);
      }
    });

    test('Spatial CV detector accurately stages Healthy, Mild, Moderate, and Severe presets', () async {
      final detector = SimulatedYoloDetector();

      final healthyRes = await detector.detect(
        SampleLeafGenerator.createPreset(SampleLeafPreset.healthy),
      );
      expect(healthyRes.detections, isEmpty);

      final mildRes = await detector.detect(
        SampleLeafGenerator.createPreset(SampleLeafPreset.mild),
      );
      final mildAssess = RssiAssessment.fromDetections(
        mildRes.detections,
        imageWidth: mildRes.imageWidth,
        imageHeight: mildRes.imageHeight,
      );
      expect(mildAssess.severity, SeverityLevel.mild);

      final modRes = await detector.detect(
        SampleLeafGenerator.createPreset(SampleLeafPreset.moderate),
      );
      final modAssess = RssiAssessment.fromDetections(
        modRes.detections,
        imageWidth: modRes.imageWidth,
        imageHeight: modRes.imageHeight,
      );
      expect(modAssess.severity, SeverityLevel.moderate);

      final sevRes = await detector.detect(
        SampleLeafGenerator.createPreset(SampleLeafPreset.severe),
      );
      final sevAssess = RssiAssessment.fromDetections(
        sevRes.detections,
        imageWidth: sevRes.imageWidth,
        imageHeight: sevRes.imageHeight,
      );
      expect(sevAssess.severity, SeverityLevel.severe);
    });

    test('Instant candidate cache re-filters thresholds without re-decoding', () async {
      final detector = SimulatedYoloDetector();
      final bytes = SampleLeafGenerator.createPreset(SampleLeafPreset.moderate);

      final initial = await detector.detect(bytes, confThreshold: 0.25, iouThreshold: 0.45);
      final strict = detector.reapplyThresholds(
        bytes,
        confThreshold: 0.92,
        iouThreshold: 0.45,
      );

      expect(strict, isNotNull);
      expect(strict!.detections.length, lessThanOrEqualTo(initial.detections.length));
    });

    test('YOLOv8 raw tensor parser handles pixel coords when anchor 0 is near origin', () {
      // Simulate [1, 5, 8] transposed raw YOLOv8 output where anchor 0 has tiny pixel coords <= 1.5
      // and anchor 2 has a confident detection at (320, 240, 80, 40) in 640x640 pixel space.
      final output = [
        [
          [1.0, 4.0, 320.0, 500.0, 120.0, 200.0, 300.0, 400.0], // cx
          [1.0, 4.0, 240.0, 500.0, 120.0, 200.0, 300.0, 400.0], // cy
          [1.2, 8.0, 80.0, 40.0, 20.0, 20.0, 20.0, 20.0], // bw
          [1.2, 8.0, 40.0, 40.0, 20.0, 20.0, 20.0, 20.0], // bh
          [0.01, 0.02, 0.91, 0.03, 0.01, 0.01, 0.01, 0.01], // class 0 score
        ],
      ];

      final candidates = extractYoloCandidates(
        output,
        outputShape: const [1, 5, 8],
        minConfidence: 0.25,
        padX: 0.0,
        padY: 0.0,
        scale: 1.0,
        inputWidth: 640,
        inputHeight: 640,
        imageWidth: 640,
        imageHeight: 640,
      );

      expect(candidates.length, 1);
      expect(candidates.first.rect.center.dx, closeTo(320.0, 0.1));
      expect(candidates.first.rect.center.dy, closeTo(240.0, 0.1));
      expect(candidates.first.rect.width, closeTo(80.0, 0.1));
      expect(candidates.first.rect.height, closeTo(40.0, 0.1));
    });
  });
}
