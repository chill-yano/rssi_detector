import 'package:material_ui/material_ui.dart';
import '../yolo/yolo_types.dart';

enum SeverityLevel {
  healthy(
    label: 'Healthy (No Infection)',
    color: Color(0xFF2E7D32),
    badgeColor: Color(0xFFE8F5E9),
    description: 'No visible signs of Red Stripe or Ring Spot disease. Foliar tissue is clear.',
  ),
  mild(
    label: 'Mild RSSI',
    color: Color(0xFFF57F17),
    badgeColor: Color(0xFFFFFDE7),
    description: 'Early-stage localized lesions detected along leaf blades. Low immediate risk.',
  ),
  moderate(
    label: 'Moderate RSSI',
    color: Color(0xFFE65100),
    badgeColor: Color(0xFFFFF3E0),
    description: 'Multiple active spots or stripes detected. Spreading infection with risk to canopy.',
  ),
  severe(
    label: 'Severe RSSI',
    color: Color(0xFFC62828),
    badgeColor: Color(0xFFFFEBEE),
    description: 'Extensive red necrotic lesions. High risk of stalk transmission, top rot, and yield loss.',
  );

  const SeverityLevel({
    required this.label,
    required this.color,
    required this.badgeColor,
    required this.description,
  });

  final String label;
  final Color color;
  final Color badgeColor;
  final String description;
}

class RssiAssessment {
  const RssiAssessment({
    required this.lesionCount,
    required this.maxConfidence,
    required this.avgConfidence,
    required this.severity,
    required this.affectedAreaPercentage,
    required this.recommendations,
  });

  final int lesionCount;
  final double maxConfidence;
  final double avgConfidence;
  final SeverityLevel severity;
  final double affectedAreaPercentage;
  final List<String> recommendations;

  factory RssiAssessment.fromDetections(
    List<Detection> detections, {
    required int imageWidth,
    required int imageHeight,
  }) {
    if (detections.isEmpty) {
      return const RssiAssessment(
        lesionCount: 0,
        maxConfidence: 0.0,
        avgConfidence: 0.0,
        severity: SeverityLevel.healthy,
        affectedAreaPercentage: 0.0,
        recommendations: [
          'Continue routine monitoring throughout the growing season.',
          'Maintain balanced N-P-K fertilization and adequate field drainage.',
          'Inspect surrounding rows for early foliar discolorations.',
        ],
      );
    }

    var maxConf = 0.0;
    var totalConf = 0.0;
    var totalBoxArea = 0.0;

    final imageArea = (imageWidth > 0 && imageHeight > 0)
        ? (imageWidth * imageHeight).toDouble()
        : 1.0;

    for (final d in detections) {
      if (d.confidence > maxConf) {
        maxConf = d.confidence;
      }
      totalConf += d.confidence;
      final boxArea = d.box.width * d.box.height;
      totalBoxArea += boxArea;
    }

    final avgConf = totalConf / detections.length;
    final areaPct = ((totalBoxArea / imageArea) * 100).clamp(0.1, 100.0);

    final SeverityLevel level;
    final List<String> recs = [];

    if (detections.length <= 3 && areaPct < 6.0) {
      level = SeverityLevel.mild;
      recs.addAll([
        'Mark and monitor affected stools every 5 to 7 days for lesion expansion.',
        'Sanitize cutting knives and machetes between rows with 10% sodium hypochlorite solution.',
        'Avoid excessive top-dress nitrogen applications, which produce soft vegetative growth susceptible to disease.',
      ]);
    } else if (detections.length <= 8 && areaPct < 20.0) {
      level = SeverityLevel.moderate;
      recs.addAll([
        'Apply recommended protective fungicide or copper-based bactericide spray (e.g. Copper Hydroxide or Mancozeb).',
        'Improve drainage in waterlogged field sections to reduce relative canopy humidity.',
        'Prune and safely burn or bury heavily infected lower leaves to limit secondary spore release.',
        'Survey adjacent blocks for early disease transmission.',
      ]);
    } else {
      level = SeverityLevel.severe;
      recs.addAll([
        'Rogue and remove severely infected stalks immediately to prevent top rot and stalk rot spread.',
        'Isolate infected sector; restrict machinery movement from infected field to healthy blocks.',
        'Apply curative systemic treatment as per local agricultural extension guidance.',
        'Plan crop rotation with non-host crops and select resistant sugarcane cultivars (e.g. resistant CP or Co hybrids) for the next planting cycle.',
      ]);
    }

    return RssiAssessment(
      lesionCount: detections.length,
      maxConfidence: maxConf,
      avgConfidence: avgConf,
      severity: level,
      affectedAreaPercentage: double.parse(areaPct.toStringAsFixed(1)),
      recommendations: recs,
    );
  }

  String formatReport({String? scanTitle}) {
    final buffer = StringBuffer();
    final title = scanTitle ?? 'Sugarcane Leaf Scan Report';
    buffer.writeln('====================================');
    buffer.writeln(title);
    buffer.writeln('Date: ${DateTime.now().toLocal().toString().split('.').first}');
    buffer.writeln('Target Disease: RSSI (Sugarcane Red Stripe / Ring Spot)');
    buffer.writeln('====================================');
    buffer.writeln('DIAGNOSIS: ${severity.label}');
    buffer.writeln('Lesions Detected: $lesionCount');
    if (lesionCount > 0) {
      buffer.writeln('Max Confidence: ${(maxConfidence * 100).toStringAsFixed(1)}%');
      buffer.writeln('Avg Confidence: ${(avgConfidence * 100).toStringAsFixed(1)}%');
      buffer.writeln('Estimated Affected Area: ${affectedAreaPercentage.toStringAsFixed(1)}%');
    }
    buffer.writeln('Clinical Notes: ${severity.description}');
    buffer.writeln('\nRECOMMENDED ACTIONS:');
    for (int i = 0; i < recommendations.length; i++) {
      buffer.writeln('${i + 1}. ${recommendations[i]}');
    }
    buffer.writeln('====================================');
    return buffer.toString();
  }
}
