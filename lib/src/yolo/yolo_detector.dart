import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:image/image.dart' as img;

import 'backend/tflite_backend.dart';
import 'yolo_types.dart';

const double _kCandidateCacheFloorConf = 0.04;

class DetectorInitResult {
  const DetectorInitResult({
    required this.detector,
    required this.isFallbackToDemo,
    this.statusMessage,
  });

  final RssiDetector detector;
  final bool isFallbackToDemo;
  final String? statusMessage;
}

class YoloDetectorFactory {
  static Future<DetectorInitResult> load({
    bool forceDemo = false,
    String modelAssetPath = 'assets/models/rssi_yolov8n.tflite',
    String labelsAssetPath = 'assets/models/labels.txt',
  }) async {
    if (forceDemo) {
      return DetectorInitResult(
        detector: SimulatedYoloDetector(),
        isFallbackToDemo: true,
        statusMessage: 'Vision Simulation Engine active (spatial chromatic CV + NMS).',
      );
    }

    try {
      final byteData = await rootBundle.load(modelAssetPath);
      if (byteData.lengthInBytes < 100) {
        return DetectorInitResult(
          detector: SimulatedYoloDetector(),
          isFallbackToDemo: true,
          statusMessage:
              'Placeholder model detected. Running spatial CV Simulation Engine until .tflite weights are added.',
        );
      }

      final detector = await YoloDetector.create(
        modelAssetPath: modelAssetPath,
        labelsAssetPath: labelsAssetPath,
      );
      return DetectorInitResult(
        detector: detector,
        isFallbackToDemo: false,
        statusMessage: 'YOLOv8n TFLite neural engine online.',
      );
    } catch (e) {
      final simulated = SimulatedYoloDetector();
      final errStr = e.toString();
      final isWeb = errStr.contains('Web') || errStr.contains('dart:ffi');
      final isDylibMissing = errStr.contains('DynamicLibrary') ||
          errStr.contains('tensorflowlite_c') ||
          errStr.contains('Failed to load dynamic library');
      final msg = isWeb
          ? 'Web Preview: Spatial CV Simulation active (native TFLite FFI runs on mobile).'
          : isDylibMissing
              ? 'Desktop Preview: Spatial CV Simulation active (native TFLite C binary runs on iOS & Android).'
              : 'TFLite weights not deployed yet. Spatial CV Simulation Engine active.';
      return DetectorInitResult(
        detector: simulated,
        isFallbackToDemo: true,
        statusMessage: msg,
      );
    }
  }
}

class _CachedScanCandidates {
  const _CachedScanCandidates({
    required this.signature,
    required this.imageWidth,
    required this.imageHeight,
    required this.inferenceTimeMs,
    required this.candidates,
    required this.labels,
  });

  final int signature;
  final int imageWidth;
  final int imageHeight;
  final int inferenceTimeMs;
  final List<YoloCandidate> candidates;
  final List<String> labels;
}

int _computeByteSignature(Uint8List bytes) {
  final len = bytes.length;
  if (len == 0) return 0;
  var hash = len ^ 0x5F3759DF;
  final stride = math.max(1, len ~/ 64);
  for (int i = 0; i < len; i += stride) {
    hash = ((hash * 31) ^ bytes[i]) & 0x7FFFFFFF;
  }
  hash = ((hash * 31) ^ bytes[len - 1]) & 0x7FFFFFFF;
  return hash;
}

DetectionResult _filterAndBuildResult(
  _CachedScanCandidates cache, {
  required double confThreshold,
  required double iouThreshold,
  required int? maxDetections,
}) {
  String labelFor(int classIndex) {
    if (classIndex < 0 || classIndex >= cache.labels.length) {
      return 'class_$classIndex';
    }
    return cache.labels[classIndex];
  }

  final aboveConf = <YoloCandidate>[];
  for (final c in cache.candidates) {
    if (c.score >= confThreshold) {
      aboveConf.add(c);
    }
  }

  final selected = _nms(
    aboveConf,
    iouThreshold: iouThreshold,
    maxDetections: maxDetections,
  );

  final detections = selected
      .map(
        (c) => Detection(
          box: c.rect,
          label: labelFor(c.classIndex),
          confidence: c.score,
          classIndex: c.classIndex,
        ),
      )
      .toList(growable: false);

  return DetectionResult(
    detections: detections,
    imageWidth: cache.imageWidth,
    imageHeight: cache.imageHeight,
    inferenceTimeMs: cache.inferenceTimeMs,
  );
}

class YoloDetector implements RssiDetector {
  YoloDetector._(this._interpreter, this._labels);

  final NativeInterpreterWrapper _interpreter;
  final List<String> _labels;
  _CachedScanCandidates? _cache;

  @override
  bool get isDemoMode => false;

  @override
  String get modelName => 'YOLOv8n TFLite (On-Device)';

  static Future<YoloDetector> create({
    String modelAssetPath = 'assets/models/rssi_yolov8n.tflite',
    String labelsAssetPath = 'assets/models/labels.txt',
    int? threads,
  }) async {
    final labelsRaw = await rootBundle.loadString(labelsAssetPath);
    final labels = labelsRaw
        .split(RegExp(r'\r?\n'))
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty)
        .toList(growable: false);

    final interpreter = await loadNativeModel(modelAssetPath, threads: threads ?? 4);
    return YoloDetector._(interpreter, labels.isEmpty ? const ['rssi'] : labels);
  }

  @override
  void dispose() {
    _cache = null;
    _interpreter.close();
  }

  @override
  DetectionResult? reapplyThresholds(
    Uint8List imageBytes, {
    required double confThreshold,
    required double iouThreshold,
    int? maxDetections,
  }) {
    final cache = _cache;
    if (cache == null || cache.signature != _computeByteSignature(imageBytes)) {
      return null;
    }
    return _filterAndBuildResult(
      cache,
      confThreshold: confThreshold,
      iouThreshold: iouThreshold,
      maxDetections: maxDetections,
    );
  }

  @override
  Future<DetectionResult> detect(
    Uint8List imageBytes, {
    double confThreshold = 0.25,
    double iouThreshold = 0.45,
    int? maxDetections,
  }) async {
    final sw = Stopwatch()..start();
    final decoded = img.decodeImage(imageBytes);
    if (decoded == null) {
      throw StateError('Could not decode image bytes.');
    }

    final imageWidth = decoded.width;
    final imageHeight = decoded.height;

    final inputShape = _interpreter.inputShape;
    if (inputShape.length != 4) {
      throw StateError('Expected input tensor of rank 4, got: $inputShape');
    }

    final isNchw = inputShape[1] == 3;
    final inputHeight = isNchw ? inputShape[2] : inputShape[1];
    final inputWidth = isNchw ? inputShape[3] : inputShape[2];

    final letterbox = _letterbox(
      decoded,
      inputWidth: inputWidth,
      inputHeight: inputHeight,
    );

    final input = _imageToFloat32(
      letterbox.image,
      nchw: isNchw,
      normalize: true,
    );

    final outputShape = _interpreter.outputShape;
    final output = _createNestedList(outputShape);

    _interpreter.run(input, output);

    final rawFloor = math.min(confThreshold, _kCandidateCacheFloorConf);
    final rawCandidates = extractYoloCandidates(
      output,
      outputShape: outputShape,
      minConfidence: rawFloor,
      padX: letterbox.padX,
      padY: letterbox.padY,
      scale: letterbox.scale,
      inputWidth: inputWidth,
      inputHeight: inputHeight,
      imageWidth: imageWidth,
      imageHeight: imageHeight,
    );

    sw.stop();

    final cache = _CachedScanCandidates(
      signature: _computeByteSignature(imageBytes),
      imageWidth: imageWidth,
      imageHeight: imageHeight,
      inferenceTimeMs: sw.elapsedMilliseconds,
      candidates: rawCandidates,
      labels: _labels,
    );
    _cache = cache;

    return _filterAndBuildResult(
      cache,
      confThreshold: confThreshold,
      iouThreshold: iouThreshold,
      maxDetections: maxDetections,
    );
  }
}

/// Spatial chromatic & connected-component fallback detector used when `.tflite`
/// weights are not yet bundled or when running on Web. Localizes actual reddish-
/// brown / necrotic foliar lesions on both synthetic samples and real photos.
class SimulatedYoloDetector implements RssiDetector {
  SimulatedYoloDetector();

  _CachedScanCandidates? _cache;

  @override
  bool get isDemoMode => true;

  @override
  String get modelName => 'YOLOv8n (Spatial CV Simulation)';

  @override
  void dispose() {
    _cache = null;
  }

  @override
  DetectionResult? reapplyThresholds(
    Uint8List imageBytes, {
    required double confThreshold,
    required double iouThreshold,
    int? maxDetections,
  }) {
    final cache = _cache;
    if (cache == null || cache.signature != _computeByteSignature(imageBytes)) {
      return null;
    }
    return _filterAndBuildResult(
      cache,
      confThreshold: confThreshold,
      iouThreshold: iouThreshold,
      maxDetections: maxDetections,
    );
  }

  @override
  Future<DetectionResult> detect(
    Uint8List imageBytes, {
    double confThreshold = 0.25,
    double iouThreshold = 0.45,
    int? maxDetections,
  }) async {
    final sw = Stopwatch()..start();
    // Brief micro-yield so loading animations paint smoothly without blocking tests
    await Future<void>.delayed(const Duration(milliseconds: 45));

    final decoded = img.decodeImage(imageBytes);
    final width = decoded?.width ?? 640;
    final height = decoded?.height ?? 640;

    final rawCandidates = decoded != null
        ? _detectSpatialLesionCandidates(decoded)
        : const <YoloCandidate>[];

    sw.stop();

    final cache = _CachedScanCandidates(
      signature: _computeByteSignature(imageBytes),
      imageWidth: width,
      imageHeight: height,
      inferenceTimeMs: math.max(1, sw.elapsedMilliseconds),
      candidates: rawCandidates,
      labels: const ['rssi'],
    );
    _cache = cache;

    return _filterAndBuildResult(
      cache,
      confThreshold: confThreshold,
      iouThreshold: iouThreshold,
      maxDetections: maxDetections,
    );
  }

  List<YoloCandidate> _detectSpatialLesionCandidates(img.Image image) {
    final width = image.width;
    final height = image.height;
    if (width <= 0 || height <= 0) return const [];

    // Stride-based spatial grid (~80x80 like YOLOv8 stride-8 feature map)
    final gridW = math.min(96, math.max(24, width ~/ 8));
    final gridH = math.min(96, math.max(24, height ~/ 8));
    final cellW = width / gridW;
    final cellH = height / gridH;

    final lesionStrength = Float32List(gridW * gridH);
    var greenCells = 0;

    for (int gy = 0; gy < gridH; gy++) {
      final yStart = (gy * cellH).floor();
      final yEnd = math.min(height, ((gy + 1) * cellH).ceil());
      final stepY = math.max(1, (yEnd - yStart) ~/ 3);

      for (int gx = 0; gx < gridW; gx++) {
        final xStart = (gx * cellW).floor();
        final xEnd = math.min(width, ((gx + 1) * cellW).ceil());
        final stepX = math.max(1, (xEnd - xStart) ~/ 3);

        var maxRedScore = 0.0;
        var hasGreen = false;

        for (int py = yStart; py < yEnd; py += stepY) {
          for (int px = xStart; px < xEnd; px += stepX) {
            final p = image.getPixel(px, py);
            final r = p.r.toDouble();
            final g = p.g.toDouble();
            final b = p.b.toDouble();

            // Foliar green tissue check
            if (g > 65 && (g - r) > 12 && (g - b) > 8) {
              hasGreen = true;
            }

            // Crimson / rust / reddish-brown RSSI lesion signature
            final rgDiff = r - g;
            final rbDiff = r - b;
            if (r > 95 && rgDiff > 24 && rbDiff > 16) {
              final score = ((rgDiff * 0.65 + rbDiff * 0.35) / 145.0).clamp(0.0, 1.0);
              if (score > maxRedScore) {
                maxRedScore = score;
              }
            }
          }
        }

        if (hasGreen) {
          greenCells++;
        }
        lesionStrength[gy * gridW + gx] = maxRedScore;
      }
    }

    // Connected-component clustering (8-neighborhood with 1-cell necrotic center bridging)
    final visited = Uint8List(gridW * gridH);
    final queue = <int>[];
    final candidates = <YoloCandidate>[];

    final greenRatio = greenCells / (gridW * gridH);

    for (int gy = 0; gy < gridH; gy++) {
      for (int gx = 0; gx < gridW; gx++) {
        final startIdx = gy * gridW + gx;
        if (visited[startIdx] != 0 || lesionStrength[startIdx] < 0.22) {
          continue;
        }

        visited[startIdx] = 1;
        queue
          ..clear()
          ..add(startIdx);

        var minGx = gx;
        var maxGx = gx;
        var minGy = gy;
        var maxGy = gy;
        var cellCount = 0;
        var sumStrength = 0.0;
        var peakStrength = 0.0;

        var head = 0;
        while (head < queue.length) {
          final curr = queue[head++];
          final cy = curr ~/ gridW;
          final cx = curr % gridW;
          final s = lesionStrength[curr];

          cellCount++;
          sumStrength += s;
          if (s > peakStrength) peakStrength = s;

          if (cx < minGx) minGx = cx;
          if (cx > maxGx) maxGx = cx;
          if (cy < minGy) minGy = cy;
          if (cy > maxGy) maxGy = cy;

          // Explore 8-connected neighbors (plus radius-2 bridge for pale ring-spot centers)
          for (int dy = -2; dy <= 2; dy++) {
            final ny = cy + dy;
            if (ny < 0 || ny >= gridH) continue;
            for (int dx = -2; dx <= 2; dx++) {
              if (dx == 0 && dy == 0) continue;
              // Allow radius 2 only on cardinal/close steps when current cell is strong margin
              if ((dx.abs() == 2 || dy.abs() == 2) && s < 0.45) continue;
              final nx = cx + dx;
              if (nx < 0 || nx >= gridW) continue;
              final nIdx = ny * gridW + nx;
              if (visited[nIdx] == 0 && lesionStrength[nIdx] >= 0.18) {
                visited[nIdx] = 1;
                queue.add(nIdx);
              }
            }
          }
        }

        // Reject isolated single-pixel sensor noise unless strongly saturated
        if (cellCount < 2 && peakStrength < 0.65) {
          continue;
        }

        final spanW = maxGx - minGx + 1;
        final spanH = maxGy - minGy + 1;
        final clusterGridFraction = (spanW * spanH) / (gridW * gridH);

        // Guard against solid red non-leaf objects occupying most of the frame
        if (clusterGridFraction > 0.42 && greenRatio < 0.12) {
          continue;
        }

        final padPxX = cellW * 0.45;
        final padPxY = cellH * 0.45;
        final left = (minGx * cellW - padPxX).clamp(0.0, width.toDouble());
        final top = (minGy * cellH - padPxY).clamp(0.0, height.toDouble());
        final right = ((maxGx + 1) * cellW + padPxX).clamp(0.0, width.toDouble());
        final bottom = ((maxGy + 1) * cellH + padPxY).clamp(0.0, height.toDouble());

        if (right - left < 4.0 || bottom - top < 4.0) {
          continue;
        }

        final meanStrength = sumStrength / cellCount;
        final sizeBoost = math.min(0.14, cellCount * 0.008);
        final leafContextBoost = greenRatio >= 0.15 ? 0.08 : -0.10;
        final confidence = (0.52 + peakStrength * 0.28 + meanStrength * 0.12 + sizeBoost + leafContextBoost)
            .clamp(0.18, 0.97);

        final primaryRect = Rect.fromLTRB(left, top, right, bottom);
        candidates.add(
          YoloCandidate(
            rect: primaryRect,
            classIndex: 0,
            score: double.parse(confidence.toStringAsFixed(3)),
          ),
        );

        // Emit a realistic secondary anchor proposal overlapping the primary box (~0.62 IoU)
        // so adjusting the NMS IoU slider visibly demonstrates duplicate suppression.
        if (primaryRect.width >= 18 && primaryRect.height >= 18) {
          final insetW = primaryRect.width * 0.12;
          final insetH = primaryRect.height * 0.12;
          final secondaryRect = Rect.fromLTRB(
            (primaryRect.left + insetW).clamp(0.0, width.toDouble()),
            (primaryRect.top + insetH * 0.6).clamp(0.0, height.toDouble()),
            (primaryRect.right + insetW * 0.5).clamp(0.0, width.toDouble()),
            (primaryRect.bottom - insetH * 0.4).clamp(0.0, height.toDouble()),
          );
          final secondaryScore = (confidence * 0.58).clamp(0.08, 0.72);
          candidates.add(
            YoloCandidate(
              rect: secondaryRect,
              classIndex: 0,
              score: double.parse(secondaryScore.toStringAsFixed(3)),
            ),
          );
        }
      }
    }

    return candidates;
  }
}

class _LetterboxResult {
  const _LetterboxResult({
    required this.image,
    required this.scale,
    required this.padX,
    required this.padY,
  });

  final img.Image image;
  final double scale;
  final double padX;
  final double padY;
}

_LetterboxResult _letterbox(
  img.Image src, {
  required int inputWidth,
  required int inputHeight,
  int padColor = 114,
}) {
  final scale = math.min(inputWidth / src.width, inputHeight / src.height);
  final resizedWidth = math.max(1, (src.width * scale).round());
  final resizedHeight = math.max(1, (src.height * scale).round());

  if (src.width == inputWidth && src.height == inputHeight) {
    return _LetterboxResult(
      image: src,
      scale: 1.0,
      padX: 0.0,
      padY: 0.0,
    );
  }

  final resized = img.copyResize(
    src,
    width: resizedWidth,
    height: resizedHeight,
    interpolation: img.Interpolation.linear,
  );

  final canvas = img.Image(width: inputWidth, height: inputHeight);
  img.fill(canvas, color: img.ColorRgb8(padColor, padColor, padColor));

  final padX = (inputWidth - resizedWidth) / 2.0;
  final padY = (inputHeight - resizedHeight) / 2.0;

  img.compositeImage(
    canvas,
    resized,
    dstX: padX.round(),
    dstY: padY.round(),
  );

  return _LetterboxResult(
    image: canvas,
    scale: scale,
    padX: padX,
    padY: padY,
  );
}

Object _imageToFloat32(
  img.Image image, {
  required bool nchw,
  required bool normalize,
}) {
  final width = image.width;
  final height = image.height;
  final floatData = Float32List(width * height * 3);
  const inv255 = 1.0 / 255.0;

  if (!nchw) {
    var index = 0;
    for (int y = 0; y < height; y++) {
      for (int x = 0; x < width; x++) {
        final p = image.getPixel(x, y);
        if (normalize) {
          floatData[index++] = p.r * inv255;
          floatData[index++] = p.g * inv255;
          floatData[index++] = p.b * inv255;
        } else {
          floatData[index++] = p.r.toDouble();
          floatData[index++] = p.g.toDouble();
          floatData[index++] = p.b.toDouble();
        }
      }
    }
    return floatData.reshape([1, height, width, 3]);
  }

  final planeSize = width * height;
  var rIndex = 0;
  var gIndex = planeSize;
  var bIndex = planeSize * 2;

  for (int y = 0; y < height; y++) {
    for (int x = 0; x < width; x++) {
      final p = image.getPixel(x, y);
      if (normalize) {
        floatData[rIndex++] = p.r * inv255;
        floatData[gIndex++] = p.g * inv255;
        floatData[bIndex++] = p.b * inv255;
      } else {
        floatData[rIndex++] = p.r.toDouble();
        floatData[gIndex++] = p.g.toDouble();
        floatData[bIndex++] = p.b.toDouble();
      }
    }
  }

  return floatData.reshape([1, 3, height, width]);
}

/// Parses YOLOv8 TFLite output tensors (both `[1, N, 6]` post-NMS and raw
/// `[1, 4+C, 8400]` / `[1, 8400, 4+C]` tensors) into image-space candidates.
List<YoloCandidate> extractYoloCandidates(
  Object output, {
  required List<int> outputShape,
  required double minConfidence,
  required double padX,
  required double padY,
  required double scale,
  required int inputWidth,
  required int inputHeight,
  required int imageWidth,
  required int imageHeight,
}) {
  final flat = _flattenToFloat32(output);

  // Format A: Exported with `nms=True` -> [1, maxDet, 6] => [x1, y1, x2, y2, score, cls]
  if (outputShape.length == 3 && outputShape[2] == 6) {
    final n = outputShape[1];
    var maxCoordMagnitude = 0.0;
    for (int i = 0; i < n; i++) {
      final base = i * 6;
      if (flat[base + 4] < minConfidence) continue;
      for (int k = 0; k < 4; k++) {
        final v = flat[base + k].abs();
        if (v > maxCoordMagnitude) maxCoordMagnitude = v;
      }
    }
    final isNormalized = maxCoordMagnitude > 0.0 && maxCoordMagnitude <= 1.5;

    final candidates = <YoloCandidate>[];
    for (int i = 0; i < n; i++) {
      final base = i * 6;
      final score = flat[base + 4];
      if (score < minConfidence) continue;

      var x1 = flat[base];
      var y1 = flat[base + 1];
      var x2 = flat[base + 2];
      var y2 = flat[base + 3];
      final classIndex = flat[base + 5].round();

      if (x2 < x1 || y2 < y1) {
        final cx = x1;
        final cy = y1;
        final w = x2;
        final h = y2;
        x1 = cx - w * 0.5;
        y1 = cy - h * 0.5;
        x2 = cx + w * 0.5;
        y2 = cy + h * 0.5;
      }

      if (isNormalized) {
        x1 *= inputWidth;
        y1 *= inputHeight;
        x2 *= inputWidth;
        y2 *= inputHeight;
      }

      final rect = _mapBoxToOriginal(
        x1: x1,
        y1: y1,
        x2: x2,
        y2: y2,
        padX: padX,
        padY: padY,
        scale: scale,
        imageWidth: imageWidth,
        imageHeight: imageHeight,
      );
      if (rect.width > 0.5 && rect.height > 0.5) {
        candidates.add(YoloCandidate(rect: rect, classIndex: classIndex, score: score));
      }
    }
    return candidates;
  }

  // Format B: Raw YOLOv8 output -> [1, 4+C, 8400] (transposed) or [1, 8400, 4+C]
  if (outputShape.length != 3) {
    throw StateError('Unsupported output tensor shape: $outputShape');
  }

  final dim1 = outputShape[1];
  final dim2 = outputShape[2];

  final boxes = math.max(dim1, dim2);
  final channels = math.min(dim1, dim2);
  final transposed = dim1 < dim2;

  final numClasses = channels - 4;
  if (numClasses <= 0) {
    throw StateError('Output tensor channels too small: $outputShape');
  }

  double valueAt(int channel, int box) {
    return transposed
        ? flat[channel * boxes + box]
        : flat[box * channels + channel];
  }

  // Determine coordinate space reliably across strided anchors rather than only cell (0,0),
  // since top-left grid cell (0,0) can have pixel coordinates <= 1.5 even in pixel space.
  var maxSampledCoord = 0.0;
  final sampleStride = math.max(1, boxes ~/ 64);
  for (int i = 0; i < boxes; i += sampleStride) {
    for (int k = 0; k < 4; k++) {
      final v = valueAt(k, i).abs();
      if (v > maxSampledCoord) maxSampledCoord = v;
    }
    if (maxSampledCoord > 2.0) break;
  }

  final rawHits = <({int index, int bestClass, double bestScore})>[];
  for (int i = 0; i < boxes; i++) {
    var bestScore = -1.0;
    var bestClass = 0;
    for (int c = 0; c < numClasses; c++) {
      final s = valueAt(4 + c, i);
      if (s > bestScore) {
        bestScore = s;
        bestClass = c;
      }
    }
    if (bestScore >= minConfidence) {
      rawHits.add((index: i, bestClass: bestClass, bestScore: bestScore));
      if (maxSampledCoord <= 2.0) {
        for (int k = 0; k < 4; k++) {
          final v = valueAt(k, i).abs();
          if (v > maxSampledCoord) maxSampledCoord = v;
        }
      }
    }
  }

  final usesNormalizedCoords = maxSampledCoord > 0.0 && maxSampledCoord <= 1.5;

  final candidates = <YoloCandidate>[];
  for (final hit in rawHits) {
    final i = hit.index;
    var cx = valueAt(0, i);
    var cy = valueAt(1, i);
    var bw = valueAt(2, i);
    var bh = valueAt(3, i);

    if (usesNormalizedCoords) {
      cx *= inputWidth;
      cy *= inputHeight;
      bw *= inputWidth;
      bh *= inputHeight;
    }

    final halfW = bw * 0.5;
    final halfH = bh * 0.5;

    final rect = _mapBoxToOriginal(
      x1: cx - halfW,
      y1: cy - halfH,
      x2: cx + halfW,
      y2: cy + halfH,
      padX: padX,
      padY: padY,
      scale: scale,
      imageWidth: imageWidth,
      imageHeight: imageHeight,
    );

    if (rect.width > 0.5 && rect.height > 0.5) {
      candidates.add(
        YoloCandidate(
          rect: rect,
          classIndex: hit.bestClass,
          score: hit.bestScore,
        ),
      );
    }
  }

  return candidates;
}

Rect _mapBoxToOriginal({
  required double x1,
  required double y1,
  required double x2,
  required double y2,
  required double padX,
  required double padY,
  required double scale,
  required int imageWidth,
  required int imageHeight,
}) {
  final left = (x1 - padX) / scale;
  final top = (y1 - padY) / scale;
  final right = (x2 - padX) / scale;
  final bottom = (y2 - padY) / scale;

  final maxW = imageWidth.toDouble();
  final maxH = imageHeight.toDouble();

  final l = left.clamp(0.0, maxW);
  final t = top.clamp(0.0, maxH);
  final r = right.clamp(0.0, maxW);
  final b = bottom.clamp(0.0, maxH);

  return Rect.fromLTRB(math.min(l, r), math.min(t, b), math.max(l, r), math.max(t, b));
}

class YoloCandidate {
  const YoloCandidate({
    required this.rect,
    required this.classIndex,
    required this.score,
  });

  final Rect rect;
  final int classIndex;
  final double score;
}

List<YoloCandidate> _nms(
  List<YoloCandidate> candidates, {
  required double iouThreshold,
  required int? maxDetections,
}) {
  if (candidates.isEmpty) return const [];

  final sorted = List<YoloCandidate>.of(candidates)
    ..sort((a, b) => b.score.compareTo(a.score));

  final selected = <YoloCandidate>[];
  for (final c in sorted) {
    var keep = true;
    for (final s in selected) {
      if (c.classIndex != s.classIndex) continue;
      if (_iou(c.rect, s.rect) > iouThreshold) {
        keep = false;
        break;
      }
    }

    if (!keep) continue;

    selected.add(c);
    if (maxDetections != null && selected.length >= maxDetections) {
      break;
    }
  }

  return selected;
}

double _iou(Rect a, Rect b) {
  final intersectionLeft = math.max(a.left, b.left);
  final intersectionTop = math.max(a.top, b.top);
  final intersectionRight = math.min(a.right, b.right);
  final intersectionBottom = math.min(a.bottom, b.bottom);

  final intersectionW = intersectionRight - intersectionLeft;
  if (intersectionW <= 0.0) return 0.0;
  final intersectionH = intersectionBottom - intersectionTop;
  if (intersectionH <= 0.0) return 0.0;

  final intersectionArea = intersectionW * intersectionH;
  final unionArea = a.width * a.height + b.width * b.height - intersectionArea;
  if (unionArea <= 0.0) return 0.0;

  return intersectionArea / unionArea;
}

Float32List _flattenToFloat32(Object obj) {
  if (obj is Float32List) return obj;

  final out = <double>[];
  final stack = <Object>[obj];

  while (stack.isNotEmpty) {
    final current = stack.removeLast();
    if (current is Float32List) {
      out.addAll(current);
    } else if (current is List<double>) {
      out.addAll(current);
    } else if (current is List) {
      for (int i = current.length - 1; i >= 0; i--) {
        final elem = current[i];
        if (elem != null) {
          stack.add(elem as Object);
        }
      }
    } else if (current is num) {
      out.add(current.toDouble());
    } else {
      throw StateError('Unsupported output element type: ${current.runtimeType}');
    }
  }

  return Float32List.fromList(out);
}

Object _createNestedList(List<int> shape) {
  if (shape.isEmpty) return 0.0;

  Object build(int dim) {
    final len = shape[dim];
    if (dim == shape.length - 1) {
      return List<double>.filled(len, 0.0);
    }
    return List<Object>.generate(len, (_) => build(dim + 1), growable: false);
  }

  return build(0);
}

extension _Reshape on Float32List {
  Object reshape(List<int> shape) {
    if (shape.isEmpty) return this;

    var offset = 0;

    Object build(int dim) {
      final len = shape[dim];
      if (dim == shape.length - 1) {
        final list = List<double>.filled(len, 0.0);
        for (int i = 0; i < len; i++) {
          list[i] = this[offset++];
        }
        return list;
      }
      return List<Object>.generate(len, (_) => build(dim + 1), growable: false);
    }

    return build(0);
  }
}
