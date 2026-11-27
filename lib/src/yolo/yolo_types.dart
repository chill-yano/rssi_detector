import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui';

/// Geometric morphotype classification of a foliar RSSI lesion.
enum LesionMorphotype {
  redStripe(
    label: 'Red Stripe',
    shortLabel: 'Stripe',
    description: 'Elongated vascular lesion running parallel to leaf veins.',
  ),
  ringSpot(
    label: 'Ring Spot',
    shortLabel: 'Spot',
    description: 'Ovoid necrotic lesion with dark reddish-brown margin.',
  );

  const LesionMorphotype({
    required this.label,
    required this.shortLabel,
    required this.description,
  });

  final String label;
  final String shortLabel;
  final String description;
}

class Detection {
  const Detection({
    required this.box,
    required this.label,
    required this.confidence,
    required this.classIndex,
  });

  final Rect box;
  final String label;
  final double confidence;
  final int classIndex;

  double get area => math.max(0.0, box.width) * math.max(0.0, box.height);

  double get aspectRatio {
    final w = box.width.abs();
    final h = box.height.abs();
    final minDim = math.min(w, h);
    final maxDim = math.max(w, h);
    if (minDim <= 0.0) return 1.0;
    return maxDim / minDim;
  }

  LesionMorphotype get morphotype =>
      aspectRatio >= 1.55 ? LesionMorphotype.redStripe : LesionMorphotype.ringSpot;

  double areaPercentageOf(int imageWidth, int imageHeight) {
    if (imageWidth <= 0 || imageHeight <= 0) return 0.0;
    return ((area / (imageWidth * imageHeight)) * 100.0).clamp(0.0, 100.0);
  }
}

class DetectionResult {
  const DetectionResult({
    required this.detections,
    required this.imageWidth,
    required this.imageHeight,
    this.inferenceTimeMs = 0,
  });

  final List<Detection> detections;
  final int imageWidth;
  final int imageHeight;
  final int inferenceTimeMs;
}

abstract class RssiDetector {
  bool get isDemoMode;
  String get modelName;

  Future<DetectionResult> detect(
    Uint8List imageBytes, {
    double confThreshold = 0.25,
    double iouThreshold = 0.45,
    int? maxDetections,
  });

  /// Re-applies confidence filtering and Non-Maximum Suppression to the most
  /// recently analyzed image without re-decoding pixels or re-running TFLite.
  /// Returns `null` if no cached candidates match [imageBytes].
  DetectionResult? reapplyThresholds(
    Uint8List imageBytes, {
    required double confThreshold,
    required double iouThreshold,
    int? maxDetections,
  }) =>
      null;

  void dispose();
}
