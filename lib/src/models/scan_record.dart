import 'dart:typed_data';
import 'rssi_assessment.dart';
import '../yolo/yolo_types.dart';

class ScanRecord {
  ScanRecord({
    String? id,
    required this.timestamp,
    required this.imageBytes,
    required this.result,
    required this.assessment,
    required this.sourceLabel,
    this.fieldNote = '',
  }) : id = id ?? '${timestamp.microsecondsSinceEpoch}_${sourceLabel.hashCode}';

  final String id;
  final DateTime timestamp;
  final Uint8List imageBytes;
  final DetectionResult result;
  final RssiAssessment assessment;
  final String sourceLabel;
  final String fieldNote;

  ScanRecord copyWith({
    DetectionResult? result,
    RssiAssessment? assessment,
    String? sourceLabel,
    String? fieldNote,
  }) {
    return ScanRecord(
      id: id,
      timestamp: timestamp,
      imageBytes: imageBytes,
      result: result ?? this.result,
      assessment: assessment ?? this.assessment,
      sourceLabel: sourceLabel ?? this.sourceLabel,
      fieldNote: fieldNote ?? this.fieldNote,
    );
  }
}

/// Aggregated agronomic telemetry computed across the active scouting session.
class SessionSummary {
  const SessionSummary({
    required this.totalScans,
    required this.infectedScans,
    required this.healthyScans,
    required this.avgLesions,
    required this.avgAffectedAreaPct,
    required this.maxRiskIndex,
    required this.countsBySeverity,
  });

  final int totalScans;
  final int infectedScans;
  final int healthyScans;
  final double avgLesions;
  final double avgAffectedAreaPct;
  final int maxRiskIndex;
  final Map<SeverityLevel, int> countsBySeverity;

  double get incidenceRatePct =>
      totalScans == 0 ? 0.0 : (infectedScans / totalScans) * 100.0;

  factory SessionSummary.fromRecords(List<ScanRecord> records) {
    final counts = <SeverityLevel, int>{
      for (final s in SeverityLevel.values) s: 0,
    };
    if (records.isEmpty) {
      return SessionSummary(
        totalScans: 0,
        infectedScans: 0,
        healthyScans: 0,
        avgLesions: 0.0,
        avgAffectedAreaPct: 0.0,
        maxRiskIndex: 0,
        countsBySeverity: counts,
      );
    }

    var infected = 0;
    var sumLesions = 0;
    var sumArea = 0.0;
    var peakRisk = 0;

    for (final r in records) {
      final sev = r.assessment.severity;
      counts[sev] = (counts[sev] ?? 0) + 1;
      if (sev != SeverityLevel.healthy) infected++;
      sumLesions += r.assessment.lesionCount;
      sumArea += r.assessment.affectedAreaPercentage;
      if (r.assessment.riskIndex > peakRisk) {
        peakRisk = r.assessment.riskIndex;
      }
    }

    return SessionSummary(
      totalScans: records.length,
      infectedScans: infected,
      healthyScans: records.length - infected,
      avgLesions: sumLesions / records.length,
      avgAffectedAreaPct: sumArea / records.length,
      maxRiskIndex: peakRisk,
      countsBySeverity: counts,
    );
  }

  static String exportCsv(List<ScanRecord> records) {
    final buf = StringBuffer();
    buf.writeln(
      'timestamp,source,severity,risk_index,lesions,red_stripes,ring_spots,max_confidence_pct,affected_area_pct,latency_ms,field_note',
    );
    for (final r in records) {
      final a = r.assessment;
      final safeSource = _escapeCsv(r.sourceLabel);
      final safeNote = _escapeCsv(r.fieldNote);
      buf.writeln(
        '${r.timestamp.toIso8601String()},'
        '$safeSource,'
        '${a.severity.shortLabel},'
        '${a.riskIndex},'
        '${a.lesionCount},'
        '${a.stripeCount},'
        '${a.ringSpotCount},'
        '${(a.maxConfidence * 100).toStringAsFixed(1)},'
        '${a.affectedAreaPercentage.toStringAsFixed(1)},'
        '${r.result.inferenceTimeMs},'
        '$safeNote',
      );
    }
    return buf.toString();
  }

  static String _escapeCsv(String raw) {
    final cleaned = raw.replaceAll('"', '""');
    if (cleaned.contains(',') || cleaned.contains('"') || cleaned.contains('\n')) {
      return '"$cleaned"';
    }
    return cleaned;
  }
}
