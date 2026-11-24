import 'dart:typed_data';
import 'dart:ui';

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

  void dispose();
}
