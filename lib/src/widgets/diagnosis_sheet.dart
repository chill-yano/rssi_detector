import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import '../models/rssi_assessment.dart';
import '../theme/app_theme.dart';
import '../yolo/yolo_types.dart';

class DiagnosisSheet extends StatefulWidget {
  const DiagnosisSheet({
    super.key,
    required this.assessment,
    required this.inferenceTimeMs,
    this.detections = const [],
    this.scanTitle,
    this.initialFieldNote = '',
    this.onFieldNoteChanged,
  });

  final RssiAssessment assessment;
  final int inferenceTimeMs;
  final List<Detection> detections;
  final String? scanTitle;
  final String initialFieldNote;
  final ValueChanged<String>? onFieldNoteChanged;

  @override
  State<DiagnosisSheet> createState() => _DiagnosisSheetState();
}

class _DiagnosisSheetState extends State<DiagnosisSheet> {
  late final TextEditingController _noteController = TextEditingController(
    text: widget.initialFieldNote,
  );

  @override
  void dispose() {
    _noteController.dispose();
    super.dispose();
  }

  void _copyToClipboard(String content, String message) {
    Clipboard.setData(ClipboardData(text: content));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            const Icon(Icons.check_circle_rounded, color: Colors.white, size: 20),
            const SizedBox(width: 10),
            Expanded(child: Text(message)),
          ],
        ),
        backgroundColor: AppPalette.emeraldPrimary,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final assessment = widget.assessment;
    final sev = assessment.severity;

    return DraggableScrollableSheet(
      initialChildSize: 0.78,
      minChildSize: 0.48,
      maxChildSize: 0.95,
      expand: false,
      builder: (context, scrollController) {
        return Container(
          decoration: BoxDecoration(
            color: isDark ? AppPalette.darkSurface : Colors.white,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.24),
                blurRadius: 28,
                offset: const Offset(0, -8),
              ),
            ],
          ),
          child: Column(
            children: [
              const SizedBox(height: 12),
              Center(
                child: Container(
                  width: 44,
                  height: 4.5,
                  decoration: BoxDecoration(
                    color: isDark ? Colors.grey[700] : Colors.grey[300],
                    borderRadius: BorderRadius.circular(3),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(22, 10, 14, 4),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        widget.scanTitle ?? 'Clinical Foliar Report',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.3,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    IconButton(
                      tooltip: 'Close',
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: SingleChildScrollView(
                  controller: scrollController,
                  padding: const EdgeInsets.fromLTRB(22, 4, 22, 24),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _buildSeverityHero(assessment, sev),
                      const SizedBox(height: 16),
                      _buildMetricsGrid(assessment, widget.inferenceTimeMs, isDark),
                      const SizedBox(height: 16),
                      _buildCanopyAndMorphotypeCard(assessment, isDark),
                      const SizedBox(height: 18),
                      _buildFieldNoteBox(isDark),
                      const SizedBox(height: 20),
                      _buildTreatmentSection(assessment, theme, isDark),
                      const SizedBox(height: 22),
                      _buildExportActions(assessment, isDark),
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildSeverityHero(RssiAssessment assessment, SeverityLevel sev) {
    final gradient = switch (sev) {
      SeverityLevel.healthy => [const Color(0xFF0F6848), const Color(0xFF0D945B)],
      SeverityLevel.mild => [const Color(0xFFD97706), const Color(0xFFF59E0B)],
      SeverityLevel.moderate => [const Color(0xFFD84315), const Color(0xFFF57C00)],
      SeverityLevel.severe => [const Color(0xFFB71C1C), const Color(0xFFE53935)],
    };

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: gradient,
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(22),
        boxShadow: [
          BoxShadow(
            color: gradient[0].withValues(alpha: 0.32),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.22),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Text(
                    sev == SeverityLevel.healthy ? 'CLEAR CANOPY' : 'RSSI PATHOGEN DETECTED',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.8,
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  sev.label,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.3,
                  ),
                ),
                const SizedBox(height: 5),
                Text(
                  sev.description,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.92),
                    fontSize: 12.5,
                    height: 1.35,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 14),
          // Circular Composite Risk Index Gauge
          Container(
            width: 74,
            height: 74,
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: Colors.black.withValues(alpha: 0.18),
              shape: BoxShape.circle,
            ),
            child: Stack(
              alignment: Alignment.center,
              children: [
                SizedBox(
                  width: 62,
                  height: 62,
                  child: CircularProgressIndicator(
                    value: (assessment.riskIndex / 100.0).clamp(0.04, 1.0),
                    strokeWidth: 5,
                    backgroundColor: Colors.white.withValues(alpha: 0.22),
                    valueColor: const AlwaysStoppedAnimation<Color>(Colors.white),
                  ),
                ),
                Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '${assessment.riskIndex}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                        height: 1.0,
                      ),
                    ),
                    const Text(
                      'RISK',
                      style: TextStyle(
                        color: Colors.white70,
                        fontSize: 8.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.6,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMetricsGrid(RssiAssessment assessment, int latencyMs, bool isDark) {
    final peakText = assessment.lesionCount > 0
        ? '${(assessment.maxConfidence * 100).toStringAsFixed(1)}%'
        : '100%';
    final areaText = '${assessment.affectedAreaPercentage.toStringAsFixed(1)}%';

    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 330) {
          return Column(
            children: [
              Row(
                children: [
                  _ModernMetric(
                    title: 'Lesions',
                    value: '${assessment.lesionCount}',
                    icon: Icons.grain_rounded,
                    color: AppPalette.emeraldPrimary,
                    isDark: isDark,
                  ),
                  const SizedBox(width: 8),
                  _ModernMetric(
                    title: 'Peak Conf',
                    value: peakText,
                    icon: Icons.verified_outlined,
                    color: const Color(0xFF1E88E5),
                    isDark: isDark,
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  _ModernMetric(
                    title: 'Union Area',
                    value: areaText,
                    icon: Icons.layers_outlined,
                    color: const Color(0xFFFB8C00),
                    isDark: isDark,
                  ),
                  const SizedBox(width: 8),
                  _ModernMetric(
                    title: 'Latency',
                    value: '${latencyMs}ms',
                    icon: Icons.bolt_rounded,
                    color: const Color(0xFF8E24AA),
                    isDark: isDark,
                  ),
                ],
              ),
            ],
          );
        }

        return Row(
          children: [
            _ModernMetric(
              title: 'Lesions',
              value: '${assessment.lesionCount}',
              icon: Icons.grain_rounded,
              color: AppPalette.emeraldPrimary,
              isDark: isDark,
            ),
            const SizedBox(width: 8),
            _ModernMetric(
              title: 'Peak Conf',
              value: peakText,
              icon: Icons.verified_outlined,
              color: const Color(0xFF1E88E5),
              isDark: isDark,
            ),
            const SizedBox(width: 8),
            _ModernMetric(
              title: 'Union Area',
              value: areaText,
              icon: Icons.layers_outlined,
              color: const Color(0xFFFB8C00),
              isDark: isDark,
            ),
            const SizedBox(width: 8),
            _ModernMetric(
              title: 'Latency',
              value: '${latencyMs}ms',
              icon: Icons.bolt_rounded,
              color: const Color(0xFF8E24AA),
              isDark: isDark,
            ),
          ],
        );
      },
    );
  }

  Widget _buildCanopyAndMorphotypeCard(RssiAssessment assessment, bool isDark) {
    final pct = (assessment.affectedAreaPercentage / 100.0).clamp(0.0, 1.0);
    final color = assessment.severity == SeverityLevel.healthy
        ? AppPalette.emeraldBright
        : assessment.severity.color;

    return Container(
      padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(
        color: isDark ? AppPalette.darkSurfaceAlt : AppPalette.lightSurfaceAlt,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Exact Foliar Union Coverage',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              const SizedBox(width: 8),
              Text(
                '${assessment.affectedAreaPercentage.toStringAsFixed(1)}% of frame',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 13,
                  color: color,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(6),
            child: LinearProgressIndicator(
              value: assessment.lesionCount == 0 ? 0.02 : pct,
              minHeight: 8,
              backgroundColor: isDark ? Colors.grey[800] : Colors.white,
              valueColor: AlwaysStoppedAnimation<Color>(color),
            ),
          ),
          if (assessment.lesionCount > 0) ...[
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: _MorphPill(
                    label: 'Red Stripes',
                    count: assessment.stripeCount,
                    color: const Color(0xFFE53935),
                    icon: Icons.linear_scale_rounded,
                    isDark: isDark,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _MorphPill(
                    label: 'Ring Spots',
                    count: assessment.ringSpotCount,
                    color: const Color(0xFFFB8C00),
                    icon: Icons.adjust_rounded,
                    isDark: isDark,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _MorphPill(
                    label: 'Avg Conf',
                    valueOverride: '${(assessment.avgConfidence * 100).toStringAsFixed(0)}%',
                    count: 0,
                    color: const Color(0xFF1E88E5),
                    icon: Icons.insights_rounded,
                    isDark: isDark,
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildFieldNoteBox(bool isDark) {
    return TextField(
      controller: _noteController,
      onChanged: widget.onFieldNoteChanged,
      style: const TextStyle(fontSize: 13.5),
      decoration: InputDecoration(
        labelText: 'Field / Block / Cultivar Tag (Optional)',
        hintText: 'e.g. Block C-04 • Cultivar Co 86032 • Row 12',
        prefixIcon: const Icon(Icons.edit_location_alt_outlined, size: 20),
        filled: true,
        fillColor: isDark ? AppPalette.darkSurfaceAlt : AppPalette.lightBackground,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(
            color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
          ),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(
            color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
          ),
        ),
      ),
    );
  }

  Widget _buildTreatmentSection(
    RssiAssessment assessment,
    ThemeData theme,
    bool isDark,
  ) {
    final actions = assessment.structuredActions;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              padding: const EdgeInsets.all(7),
              decoration: BoxDecoration(
                color: AppPalette.emeraldPrimary.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(9),
              ),
              child: const Icon(
                Icons.medical_information_outlined,
                color: AppPalette.emeraldPrimary,
                size: 18,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Agronomic Prescription & Protocol',
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.2,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        if (actions.isNotEmpty)
          ...actions.map((item) => _buildStructuredActionTile(item, isDark))
        else
          ...assessment.recommendations.map(
            (rec) => _buildStructuredActionTile(
              AgronomicAction(category: ActionCategory.immediate, instruction: rec),
              isDark,
            ),
          ),
      ],
    );
  }

  Widget _buildStructuredActionTile(AgronomicAction item, bool isDark) {
    final catColor = switch (item.category) {
      ActionCategory.immediate => const Color(0xFFD84315),
      ActionCategory.sanitation => const Color(0xFF0277BD),
      ActionCategory.prevention => AppPalette.emeraldPrimary,
    };

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Container(
        padding: const EdgeInsets.all(13),
        decoration: BoxDecoration(
          color: isDark ? AppPalette.darkSurfaceAlt : Colors.white,
          borderRadius: BorderRadius.circular(15),
          border: Border.all(
            color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2.5),
              decoration: BoxDecoration(
                color: catColor.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(6),
              ),
              child: Text(
                item.category.label.toUpperCase(),
                style: TextStyle(
                  fontSize: 9.5,
                  fontWeight: FontWeight.w800,
                  color: catColor,
                  letterSpacing: 0.5,
                ),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              item.instruction,
              style: TextStyle(
                fontSize: 13,
                height: 1.38,
                color: isDark ? Colors.grey[200] : AppPalette.lightInk,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildExportActions(RssiAssessment assessment, bool isDark) {
    void copyText() {
      final text = assessment.formatReport(
        scanTitle: widget.scanTitle,
        fieldNote: _noteController.text,
        inferenceTimeMs: widget.inferenceTimeMs,
      );
      _copyToClipboard(text, 'Clinical diagnosis report copied to clipboard.');
    }

    void copyJson() {
      final json = assessment.toJsonReport(
        scanTitle: widget.scanTitle,
        fieldNote: _noteController.text,
        inferenceTimeMs: widget.inferenceTimeMs,
        detections: widget.detections,
      );
      _copyToClipboard(json, 'JSON CV telemetry copied to clipboard.');
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 340) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              FilledButton.icon(
                onPressed: copyText,
                icon: const Icon(Icons.assignment_outlined, size: 18),
                label: const Text('Copy Clinical Report'),
              ),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: copyJson,
                icon: const Icon(Icons.data_object_rounded, size: 18),
                label: const Text('Copy JSON'),
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 13),
                ),
              ),
            ],
          );
        }

        return Row(
          children: [
            Expanded(
              flex: 3,
              child: FilledButton.icon(
                onPressed: copyText,
                icon: const Icon(Icons.assignment_outlined, size: 18),
                label: const Text('Copy Clinical Report'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              flex: 2,
              child: OutlinedButton.icon(
                onPressed: copyJson,
                icon: const Icon(Icons.data_object_rounded, size: 18),
                label: const Text('Copy JSON'),
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}

class _MorphPill extends StatelessWidget {
  const _MorphPill({
    required this.label,
    required this.count,
    this.valueOverride,
    required this.color,
    required this.icon,
    required this.isDark,
  });

  final String label;
  final int count;
  final String? valueOverride;
  final Color color;
  final IconData icon;
  final bool isDark;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: isDark ? AppPalette.darkSurface : Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 14, color: color),
              const SizedBox(width: 5),
              Text(
                valueOverride ?? '$count',
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: TextStyle(
              fontSize: 10.5,
              color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
              fontWeight: FontWeight.w600,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }
}

class _ModernMetric extends StatelessWidget {
  const _ModernMetric({
    required this.title,
    required this.value,
    required this.icon,
    required this.color,
    required this.isDark,
  });

  final String title;
  final String value;
  final IconData icon;
  final Color color;
  final bool isDark;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 6),
        decoration: BoxDecoration(
          color: isDark ? AppPalette.darkSurfaceAlt : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
          ),
        ),
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: color.withValues(alpha: 0.13),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: 16, color: color),
            ),
            const SizedBox(height: 6),
            Text(
              value,
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 14,
                color: isDark ? Colors.white : AppPalette.lightInk,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 2),
            Text(
              title,
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w600,
                color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }
}
