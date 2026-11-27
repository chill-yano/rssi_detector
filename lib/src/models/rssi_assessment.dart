import 'dart:convert';
import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../yolo/yolo_types.dart';

enum SeverityLevel {
  healthy(
    label: 'Healthy (No Infection)',
    shortLabel: 'Healthy',
    color: Color(0xFF2E7D32),
    badgeColor: Color(0xFFE8F5E9),
    description:
        'No visible signs of Red Stripe or Ring Spot disease. Foliar lamina is clear and vigorous.',
  ),
  mild(
    label: 'Mild RSSI',
    shortLabel: 'Mild',
    color: Color(0xFFF57F17),
    badgeColor: Color(0xFFFFFDE7),
    description:
        'Early-stage localized vascular stripes or spots detected along leaf blades. Low immediate canopy risk.',
  ),
  moderate(
    label: 'Moderate RSSI',
    shortLabel: 'Moderate',
    color: Color(0xFFE65100),
    badgeColor: Color(0xFFFFF3E0),
    description:
        'Multiple active stripes and necrotic spots detected. Spreading foliar infection with moderate risk to canopy.',
  ),
  severe(
    label: 'Severe RSSI',
    shortLabel: 'Severe',
    color: Color(0xFFC62828),
    badgeColor: Color(0xFFFFEBEE),
    description:
        'Extensive coalescing necrotic lesions. High risk of stalk transmission, top rot, and sucrose yield loss.',
  );

  const SeverityLevel({
    required this.label,
    required this.shortLabel,
    required this.color,
    required this.badgeColor,
    required this.description,
  });

  final String label;
  final String shortLabel;
  final Color color;
  final Color badgeColor;
  final String description;
}

enum ActionCategory {
  immediate('Immediate Control'),
  sanitation('Field Sanitation'),
  prevention('Crop Management');

  const ActionCategory(this.label);
  final String label;
}

class AgronomicAction {
  const AgronomicAction({
    required this.category,
    required this.instruction,
  });

  final ActionCategory category;
  final String instruction;
}

class RssiAssessment {
  const RssiAssessment({
    required this.lesionCount,
    required this.maxConfidence,
    required this.avgConfidence,
    this.minConfidence = 0.0,
    required this.severity,
    required this.affectedAreaPercentage,
    this.stripeCount = 0,
    this.ringSpotCount = 0,
    this.riskIndex = 0,
    required this.recommendations,
    this.structuredActions = const [],
  });

  final int lesionCount;
  final double maxConfidence;
  final double avgConfidence;
  final double minConfidence;
  final SeverityLevel severity;
  final double affectedAreaPercentage;
  final int stripeCount;
  final int ringSpotCount;
  final int riskIndex;
  final List<String> recommendations;
  final List<AgronomicAction> structuredActions;

  factory RssiAssessment.fromDetections(
    List<Detection> detections, {
    required int imageWidth,
    required int imageHeight,
  }) {
    if (detections.isEmpty) {
      const actions = [
        AgronomicAction(
          category: ActionCategory.immediate,
          instruction: 'Continue routine foliar scouting every 10–14 days throughout tillering and grand growth.',
        ),
        AgronomicAction(
          category: ActionCategory.sanitation,
          instruction: 'Keep inter-row drainage channels clear to prevent standing humidity.',
        ),
        AgronomicAction(
          category: ActionCategory.prevention,
          instruction: 'Maintain balanced N-P-K nutrition and inspect perimeter rows for early foliar discoloration.',
        ),
      ];
      return RssiAssessment(
        lesionCount: 0,
        maxConfidence: 0.0,
        avgConfidence: 0.0,
        minConfidence: 0.0,
        severity: SeverityLevel.healthy,
        affectedAreaPercentage: 0.0,
        stripeCount: 0,
        ringSpotCount: 0,
        riskIndex: 0,
        recommendations: actions.map((a) => a.instruction).toList(growable: false),
        structuredActions: actions,
      );
    }

    var maxConf = 0.0;
    var minConf = 1.0;
    var totalConf = 0.0;
    var stripes = 0;
    var spots = 0;

    final clampedBoxes = <Rect>[];
    final maxW = imageWidth > 0 ? imageWidth.toDouble() : 640.0;
    final maxH = imageHeight > 0 ? imageHeight.toDouble() : 640.0;
    final imageArea = (imageWidth > 0 && imageHeight > 0)
        ? (imageWidth * imageHeight).toDouble()
        : 1.0;

    for (final d in detections) {
      if (d.confidence > maxConf) maxConf = d.confidence;
      if (d.confidence < minConf) minConf = d.confidence;
      totalConf += d.confidence;

      if (d.morphotype == LesionMorphotype.redStripe) {
        stripes++;
      } else {
        spots++;
      }

      final l = d.box.left.clamp(0.0, maxW);
      final t = d.box.top.clamp(0.0, maxH);
      final r = d.box.right.clamp(0.0, maxW);
      final b = d.box.bottom.clamp(0.0, maxH);
      if (r > l && b > t) {
        clampedBoxes.add(Rect.fromLTRB(l, t, r, b));
      }
    }

    final avgConf = totalConf / detections.length;
    final unionArea = computeExactUnionArea(clampedBoxes);
    final areaPct = ((unionArea / imageArea) * 100.0).clamp(0.1, 100.0);

    final SeverityLevel level;
    final List<AgronomicAction> actions;

    if (detections.length <= 3 && areaPct < 6.0) {
      level = SeverityLevel.mild;
      actions = const [
        AgronomicAction(
          category: ActionCategory.immediate,
          instruction: 'Tag and monitor affected stools every 5 to 7 days for upward lesion progression.',
        ),
        AgronomicAction(
          category: ActionCategory.sanitation,
          instruction: 'Sanitize cane knives and harvesting tools between rows with 10% sodium hypochlorite or 70% alcohol.',
        ),
        AgronomicAction(
          category: ActionCategory.prevention,
          instruction: 'Avoid excessive top-dress nitrogen applications, which promote succulent tissue susceptible to infection.',
        ),
      ];
    } else if (detections.length <= 8 && areaPct < 20.0) {
      level = SeverityLevel.moderate;
      actions = const [
        AgronomicAction(
          category: ActionCategory.immediate,
          instruction: 'Apply protective copper-based bactericide or broad-spectrum fungicide (e.g. Copper Hydroxide or Mancozeb).',
        ),
        AgronomicAction(
          category: ActionCategory.sanitation,
          instruction: 'Prune and safely remove heavily infected lower leaves to curb secondary splash dispersal.',
        ),
        AgronomicAction(
          category: ActionCategory.sanitation,
          instruction: 'Improve surface drainage in waterlogged furrows to lower canopy relative humidity.',
        ),
        AgronomicAction(
          category: ActionCategory.prevention,
          instruction: 'Scout adjacent windward and leeward blocks within 50 meters for early transmission.',
        ),
      ];
    } else {
      level = SeverityLevel.severe;
      actions = const [
        AgronomicAction(
          category: ActionCategory.immediate,
          instruction: 'Rogue and destroy severely infected stalks immediately to prevent top rot and systemic stalk rot.',
        ),
        AgronomicAction(
          category: ActionCategory.immediate,
          instruction: 'Apply targeted systemic treatment following local sugarcane extension guidelines.',
        ),
        AgronomicAction(
          category: ActionCategory.sanitation,
          instruction: 'Isolate infected block; restrict equipment and worker entry from diseased to healthy fields.',
        ),
        AgronomicAction(
          category: ActionCategory.prevention,
          instruction: 'Do not source seed cane (setts) from this sector; rotate or replant with resistant hybrids next cycle.',
        ),
      ];
    }

    // Composite epidemiological risk index (1..100)
    final countFactor = (detections.length / 12.0).clamp(0.0, 1.0) * 52.0;
    final areaFactor = (areaPct / 28.0).clamp(0.0, 1.0) * 33.0;
    final confFactor = avgConf.clamp(0.0, 1.0) * 15.0;
    final rawRisk = (countFactor + areaFactor + confFactor).round().clamp(8, 100);

    return RssiAssessment(
      lesionCount: detections.length,
      maxConfidence: maxConf,
      avgConfidence: avgConf,
      minConfidence: minConf,
      severity: level,
      affectedAreaPercentage: double.parse(areaPct.toStringAsFixed(1)),
      stripeCount: stripes,
      ringSpotCount: spots,
      riskIndex: rawRisk,
      recommendations: actions.map((a) => a.instruction).toList(growable: false),
      structuredActions: actions,
    );
  }

  /// Computes the exact 2D geometric union area of [boxes] using a sweep-line
  /// over X intervals so overlapping bounding boxes are never double-counted.
  static double computeExactUnionArea(List<Rect> boxes) {
    if (boxes.isEmpty) return 0.0;
    if (boxes.length == 1) {
      return math.max(0.0, boxes.first.width) * math.max(0.0, boxes.first.height);
    }

    final xsSet = <double>{};
    for (final b in boxes) {
      if (b.width > 0 && b.height > 0) {
        xsSet.add(b.left);
        xsSet.add(b.right);
      }
    }
    if (xsSet.length < 2) return 0.0;

    final xs = xsSet.toList()..sort();
    var totalArea = 0.0;

    for (int i = 0; i < xs.length - 1; i++) {
      final x1 = xs[i];
      final x2 = xs[i + 1];
      final dx = x2 - x1;
      if (dx <= 0.0) continue;

      final midX = (x1 + x2) * 0.5;
      final yIntervals = <(double, double)>[];
      for (final b in boxes) {
        if (b.left <= midX && b.right >= midX && b.bottom > b.top) {
          yIntervals.add((b.top, b.bottom));
        }
      }
      if (yIntervals.isEmpty) continue;

      yIntervals.sort((a, b) => a.$1.compareTo(b.$1));
      var mergedHeight = 0.0;
      var curStart = yIntervals.first.$1;
      var curEnd = yIntervals.first.$2;

      for (int j = 1; j < yIntervals.length; j++) {
        final next = yIntervals[j];
        if (next.$1 <= curEnd) {
          if (next.$2 > curEnd) curEnd = next.$2;
        } else {
          mergedHeight += (curEnd - curStart);
          curStart = next.$1;
          curEnd = next.$2;
        }
      }
      mergedHeight += (curEnd - curStart);
      totalArea += dx * mergedHeight;
    }

    return totalArea;
  }

  String formatReport({
    String? scanTitle,
    String? fieldNote,
    int? inferenceTimeMs,
  }) {
    final buffer = StringBuffer();
    final title = scanTitle ?? 'Sugarcane Leaf Scan Report';
    buffer.writeln('====================================');
    buffer.writeln(title);
    buffer.writeln('Date: ${DateTime.now().toLocal().toString().split('.').first}');
    buffer.writeln('Target Disease: RSSI (Sugarcane Red Stripe / Ring Spot)');
    if (fieldNote != null && fieldNote.trim().isNotEmpty) {
      buffer.writeln('Field / Plot Note: ${fieldNote.trim()}');
    }
    buffer.writeln('====================================');
    buffer.writeln('DIAGNOSIS: ${severity.label}');
    buffer.writeln('Composite Risk Index: $riskIndex / 100');
    buffer.writeln('Lesions Detected: $lesionCount');
    if (lesionCount > 0) {
      buffer.writeln(
        'Morphotype Split: $stripeCount Red Stripe(s), $ringSpotCount Ring Spot(s)',
      );
      buffer.writeln('Max Confidence: ${(maxConfidence * 100).toStringAsFixed(1)}%');
      buffer.writeln('Avg Confidence: ${(avgConfidence * 100).toStringAsFixed(1)}%');
      buffer.writeln('Estimated Affected Area: ${affectedAreaPercentage.toStringAsFixed(1)}%');
    }
    if (inferenceTimeMs != null && inferenceTimeMs > 0) {
      buffer.writeln('Inference Latency: ${inferenceTimeMs}ms');
    }
    buffer.writeln('Clinical Notes: ${severity.description}');
    buffer.writeln('\nRECOMMENDED ACTIONS:');
    for (int i = 0; i < recommendations.length; i++) {
      buffer.writeln('${i + 1}. ${recommendations[i]}');
    }
    buffer.writeln('====================================');
    return buffer.toString();
  }

  String toJsonReport({
    String? scanTitle,
    String? fieldNote,
    int? inferenceTimeMs,
    List<Detection>? detections,
  }) {
    final payload = <String, Object?>{
      'title': scanTitle ?? 'Sugarcane Leaf Scan',
      'timestamp': DateTime.now().toIso8601String(),
      'disease': 'RSSI (Red Stripe / Ring Spot Infection)',
      if (fieldNote != null && fieldNote.trim().isNotEmpty) 'fieldNote': fieldNote.trim(),
      'severity': severity.name,
      'severityLabel': severity.label,
      'riskIndex': riskIndex,
      'lesionCount': lesionCount,
      'morphotypes': {
        'redStripe': stripeCount,
        'ringSpot': ringSpotCount,
      },
      'confidence': {
        'max': double.parse(maxConfidence.toStringAsFixed(4)),
        'avg': double.parse(avgConfidence.toStringAsFixed(4)),
        'min': double.parse(minConfidence.toStringAsFixed(4)),
      },
      'affectedAreaPercentage': affectedAreaPercentage,
      'inferenceTimeMs': ?inferenceTimeMs,
      'recommendations': recommendations,
      if (detections != null)
        'detections': [
          for (int i = 0; i < detections.length; i++)
            {
              'index': i + 1,
              'label': detections[i].label,
              'morphotype': detections[i].morphotype.label,
              'confidence': double.parse(detections[i].confidence.toStringAsFixed(4)),
              'box': {
                'left': double.parse(detections[i].box.left.toStringAsFixed(1)),
                'top': double.parse(detections[i].box.top.toStringAsFixed(1)),
                'width': double.parse(detections[i].box.width.toStringAsFixed(1)),
                'height': double.parse(detections[i].box.height.toStringAsFixed(1)),
              },
            },
        ],
    };
    return const JsonEncoder.withIndent('  ').convert(payload);
  }
}
