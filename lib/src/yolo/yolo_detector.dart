import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:image/image.dart' as img;

import 'backend/tflite_backend.dart';
import 'yolo_types.dart';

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
        statusMessage: 'Manual Demo Mode active.',
      );
    }

    try {
      final byteData = await rootBundle.load(modelAssetPath);
      if (byteData.lengthInBytes < 100) {
        return DetectorInitResult(
          detector: SimulatedYoloDetector(),
          isFallbackToDemo: true,
          statusMessage: 'Model file in assets is empty. Running in Demo Mode.',
        );
      }

      final detector = await YoloDetector.create(
        modelAssetPath: modelAssetPath,
        labelsAssetPath: labelsAssetPath,
      );
      return DetectorInitResult(
        detector: detector,
        isFallbackToDemo: false,
        statusMessage: 'YOLOv8n TFLite model loaded successfully.',
      );
    } catch (e) {
      final simulated = SimulatedYoloDetector();
      final errStr = e.toString();
      final isWeb = errStr.contains('Web') || errStr.contains('dart:ffi');
      final msg = isWeb
          ? 'Web Preview: Simulated YOLOv8n active (TFLite dart:ffi is for mobile platforms).'
          : 'TFLite model not deployed or empty. Running in Demo Mode.';
      return DetectorInitResult(
        detector: simulated,
        isFallbackToDemo: true,
        statusMessage: msg,
      );
    }
  }
}

class YoloDetector implements RssiDetector {
  YoloDetector._(this._interpreter, this._labels);

  final NativeInterpreterWrapper _interpreter;
  final List<String> _labels;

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

    final interpreter = await loadNativeModel(modelAssetPath, threads: threads);
    return YoloDetector._(interpreter, labels);
  }

  @override
  void dispose() {
    _interpreter.close();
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
      throw StateError('Could not decode image.');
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

    final letterbox = _letterbox(decoded, inputWidth: inputWidth, inputHeight: inputHeight);

    final input = _imageToFloat32(
      letterbox.image,
      nchw: isNchw,
      normalize: true,
    );

    final outputShape = _interpreter.outputShape;
    final output = _createNestedList(outputShape);

    _interpreter.run(input, output);

    final detections = _postprocess(
      output,
      outputShape: outputShape,
      labels: _labels,
      confThreshold: confThreshold,
      iouThreshold: iouThreshold,
      padX: letterbox.padX,
      padY: letterbox.padY,
      scale: letterbox.scale,
      inputWidth: inputWidth,
      inputHeight: inputHeight,
      imageWidth: imageWidth,
      imageHeight: imageHeight,
      maxDetections: maxDetections,
    );

    sw.stop();
    return DetectionResult(
      detections: detections,
      imageWidth: imageWidth,
      imageHeight: imageHeight,
      inferenceTimeMs: sw.elapsedMilliseconds,
    );
  }
}

class SimulatedYoloDetector implements RssiDetector {
  SimulatedYoloDetector();

  @override
  bool get isDemoMode => true;

  @override
  String get modelName => 'YOLOv8n (Simulation / Demo Mode)';

  @override
  void dispose() {}

  @override
  Future<DetectionResult> detect(
    Uint8List imageBytes, {
    double confThreshold = 0.25,
    double iouThreshold = 0.45,
    int? maxDetections,
  }) async {
    final sw = Stopwatch()..start();
    await Future<void>.delayed(const Duration(milliseconds: 120));

    final decoded = img.decodeImage(imageBytes);
    final width = decoded?.width ?? 640;
    final height = decoded?.height ?? 640;

    var redLesionPixels = 0;
    var totalSampled = 0;

    if (decoded != null) {
      final stepX = math.max(1, width ~/ 50);
      final stepY = math.max(1, height ~/ 50);
      for (int y = 0; y < height; y += stepY) {
        for (int x = 0; x < width; x += stepX) {
          final p = decoded.getPixel(x, y);
          totalSampled++;
          if (p.r > 100 && (p.r - p.g) > 25 && (p.r - p.b) > 25) {
            redLesionPixels++;
          }
        }
      }
    }

    final redRatio = totalSampled > 0 ? (redLesionPixels / totalSampled) : 0.05;

    final candidates = <_Candidate>[];

    if (redRatio >= 0.01 || (decoded != null && redRatio > 0.005)) {
      final baseBoxes = <Rect>[
        Rect.fromLTWH(width * 0.38, height * 0.22, width * 0.18, height * 0.12),
        Rect.fromLTWH(width * 0.45, height * 0.40, width * 0.16, height * 0.15),
        Rect.fromLTWH(width * 0.32, height * 0.58, width * 0.22, height * 0.14),
        Rect.fromLTWH(width * 0.50, height * 0.72, width * 0.15, height * 0.10),
      ];

      final confs = [0.93, 0.89, 0.86, 0.78];

      for (int i = 0; i < baseBoxes.length; i++) {
        if (confs[i] >= confThreshold) {
          candidates.add(_Candidate(
            rect: baseBoxes[i],
            classIndex: 0,
            score: confs[i],
          ));
        }
      }
    } else if (redRatio == 0.0 && totalSampled > 200) {
      candidates.clear();
    } else {
      final confs = [0.88, 0.81];
      final boxes = [
        Rect.fromLTWH(width * 0.35, height * 0.30, width * 0.20, height * 0.16),
        Rect.fromLTWH(width * 0.42, height * 0.55, width * 0.18, height * 0.13),
      ];
      for (int i = 0; i < boxes.length; i++) {
        if (confs[i] >= confThreshold) {
          candidates.add(_Candidate(
            rect: boxes[i],
            classIndex: 0,
            score: confs[i],
          ));
        }
      }
    }

    final selected = _nms(candidates, iouThreshold: iouThreshold, maxDetections: maxDetections);
    final detections = selected
        .map(
          (c) => Detection(
            box: c.rect,
            label: 'rssi',
            confidence: c.score,
            classIndex: c.classIndex,
          ),
        )
        .toList(growable: false);

    sw.stop();
    return DetectionResult(
      detections: detections,
      imageWidth: width,
      imageHeight: height,
      inferenceTimeMs: sw.elapsedMilliseconds,
    );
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

  if (!nchw) {
    var index = 0;
    for (int y = 0; y < height; y++) {
      for (int x = 0; x < width; x++) {
        final p = image.getPixel(x, y);
        final r = p.r.toDouble();
        final g = p.g.toDouble();
        final b = p.b.toDouble();

        if (normalize) {
          floatData[index++] = r / 255.0;
          floatData[index++] = g / 255.0;
          floatData[index++] = b / 255.0;
        } else {
          floatData[index++] = r;
          floatData[index++] = g;
          floatData[index++] = b;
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
      final r = p.r.toDouble();
      final g = p.g.toDouble();
      final b = p.b.toDouble();

      if (normalize) {
        floatData[rIndex++] = r / 255.0;
        floatData[gIndex++] = g / 255.0;
        floatData[bIndex++] = b / 255.0;
      } else {
        floatData[rIndex++] = r;
        floatData[gIndex++] = g;
        floatData[bIndex++] = b;
      }
    }
  }

  return floatData.reshape([1, 3, height, width]);
}

List<Detection> _postprocess(
  Object output, {
  required List<int> outputShape,
  required List<String> labels,
  required double confThreshold,
  required double iouThreshold,
  required double padX,
  required double padY,
  required double scale,
  required int inputWidth,
  required int inputHeight,
  required int imageWidth,
  required int imageHeight,
  required int? maxDetections,
}) {
  final flat = _flattenToDoubles(output);

  String labelFor(int classIndex) {
    if (classIndex < 0 || classIndex >= labels.length) {
      return 'class_$classIndex';
    }
    return labels[classIndex];
  }

  if (outputShape.length == 3 && outputShape[2] == 6) {
    final n = outputShape[1];

    bool? normalized;
    if (n > 0) {
      final x = flat[0];
      final y = flat[1];
      normalized = _looksNormalized(x, y);
    }

    final candidates = <_Candidate>[];
    for (int i = 0; i < n; i++) {
      final base = i * 6;
      var x1 = flat[base];
      var y1 = flat[base + 1];
      var x2 = flat[base + 2];
      var y2 = flat[base + 3];
      final score = flat[base + 4];
      final classIndex = flat[base + 5].round();

      if (score < confThreshold) {
        continue;
      }

      if (x2 < x1 || y2 < y1) {
        final cx = x1;
        final cy = y1;
        final w = x2;
        final h = y2;
        x1 = cx - w / 2.0;
        y1 = cy - h / 2.0;
        x2 = cx + w / 2.0;
        y2 = cy + h / 2.0;
      }

      if (normalized == true) {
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
      candidates.add(_Candidate(rect: rect, classIndex: classIndex, score: score));
    }

    final selected = _nms(candidates, iouThreshold: iouThreshold, maxDetections: maxDetections);
    return selected
        .map(
          (c) => Detection(
            box: c.rect,
            label: labelFor(c.classIndex),
            confidence: c.score,
            classIndex: c.classIndex,
          ),
        )
        .toList(growable: false);
  }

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
    if (transposed) {
      return flat[channel * boxes + box];
    }
    return flat[box * channels + channel];
  }

  final usesNormalizedCoords = _looksNormalized(valueAt(0, 0), valueAt(1, 0));

  final candidates = <_Candidate>[];
  for (int i = 0; i < boxes; i++) {
    var cx = valueAt(0, i);
    var cy = valueAt(1, i);
    var bw = valueAt(2, i);
    var bh = valueAt(3, i);

    var bestScore = -1.0;
    var bestClass = 0;
    for (int c = 0; c < numClasses; c++) {
      final s = valueAt(4 + c, i);
      if (s > bestScore) {
        bestScore = s;
        bestClass = c;
      }
    }

    if (bestScore < confThreshold) {
      continue;
    }

    if (usesNormalizedCoords) {
      cx *= inputWidth;
      cy *= inputHeight;
      bw *= inputWidth;
      bh *= inputHeight;
    }

    final x1 = cx - bw / 2.0;
    final y1 = cy - bh / 2.0;
    final x2 = cx + bw / 2.0;
    final y2 = cy + bh / 2.0;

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

    candidates.add(_Candidate(rect: rect, classIndex: bestClass, score: bestScore));
  }

  final selected = _nms(candidates, iouThreshold: iouThreshold, maxDetections: maxDetections);
  return selected
      .map(
        (c) => Detection(
          box: c.rect,
          label: labelFor(c.classIndex),
          confidence: c.score,
          classIndex: c.classIndex,
        ),
      )
      .toList(growable: false);
}

bool _looksNormalized(double x, double y) {
  return x >= 0.0 && x <= 1.5 && y >= 0.0 && y <= 1.5;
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

  final l = left.clamp(0.0, imageWidth.toDouble());
  final t = top.clamp(0.0, imageHeight.toDouble());
  final r = right.clamp(0.0, imageWidth.toDouble());
  final b = bottom.clamp(0.0, imageHeight.toDouble());

  return Rect.fromLTRB(l, t, r, b);
}

class _Candidate {
  const _Candidate({required this.rect, required this.classIndex, required this.score});

  final Rect rect;
  final int classIndex;
  final double score;
}

List<_Candidate> _nms(
  List<_Candidate> candidates, {
  required double iouThreshold,
  required int? maxDetections,
}) {
  final sorted = [...candidates]..sort((a, b) => b.score.compareTo(a.score));

  final selected = <_Candidate>[];
  for (final c in sorted) {
    var keep = true;
    for (final s in selected) {
      if (c.classIndex != s.classIndex) {
        continue;
      }
      if (_iou(c.rect, s.rect) > iouThreshold) {
        keep = false;
        break;
      }
    }

    if (!keep) {
      continue;
    }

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

  final intersectionW = math.max(0.0, intersectionRight - intersectionLeft);
  final intersectionH = math.max(0.0, intersectionBottom - intersectionTop);
  final intersectionArea = intersectionW * intersectionH;
  if (intersectionArea <= 0.0) {
    return 0.0;
  }

  final unionArea = a.width * a.height + b.width * b.height - intersectionArea;
  if (unionArea <= 0.0) {
    return 0.0;
  }

  return intersectionArea / unionArea;
}

List<double> _flattenToDoubles(Object obj) {
  final out = <double>[];

  void walk(Object x) {
    if (x is List) {
      for (final e in x) {
        walk(e as Object);
      }
      return;
    }
    if (x is Float32List) {
      for (final v in x) {
        out.add(v);
      }
      return;
    }
    if (x is double) {
      out.add(x);
      return;
    }
    if (x is int) {
      out.add(x.toDouble());
      return;
    }
    throw StateError('Unsupported output element type: ${x.runtimeType}');
  }

  walk(obj);
  return out;
}

Object _createNestedList(List<int> shape) {
  if (shape.isEmpty) {
    return 0.0;
  }

  Object build(int dim) {
    final len = shape[dim];
    if (dim == shape.length - 1) {
      return List<double>.filled(len, 0.0);
    }
    return List<Object>.generate(len, (_) => build(dim + 1));
  }

  return build(0);
}

extension _Reshape on Float32List {
  Object reshape(List<int> shape) {
    if (shape.isEmpty) {
      return this;
    }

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

      return List<Object>.generate(len, (_) => build(dim + 1));
    }

    return build(0);
  }
}
