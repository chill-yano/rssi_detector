import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import '../models/rssi_assessment.dart';

class DiagnosisSheet extends StatelessWidget {
  const DiagnosisSheet({
    super.key,
    required this.assessment,
    required this.inferenceTimeMs,
    this.scanTitle,
  });

  final RssiAssessment assessment;
  final int inferenceTimeMs;
  final String? scanTitle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final sev = assessment.severity;

    return DraggableScrollableSheet(
      initialChildSize: 0.72,
      minChildSize: 0.45,
      maxChildSize: 0.94,
      expand: false,
      builder: (context, scrollController) {
        return Container(
          decoration: BoxDecoration(
            color: isDark ? const Color(0xFF111C15) : Colors.white,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.18),
                blurRadius: 24,
                offset: const Offset(0, -6),
              ),
            ],
          ),
          child: Column(
            children: [
              const SizedBox(height: 12),
              // Drag handle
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
              const SizedBox(height: 12),

              // Scrollable content
              Expanded(
                child: ListView(
                  controller: scrollController,
                  padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 8),
                  children: [
                    // Header diagnosis hero card
                    _buildSeverityHero(sev, isDark),
                    const SizedBox(height: 18),

                    // Metrics Grid (4 cards)
                    _buildMetricsGrid(assessment, inferenceTimeMs, isDark),
                    const SizedBox(height: 22),

                    // Canopy affected bar
                    _buildCanopyAreaBar(assessment, isDark),
                    const SizedBox(height: 22),

                    // Agronomic treatment plan
                    _buildTreatmentSection(assessment, theme, isDark),
                    const SizedBox(height: 24),

                    // Action buttons (Copy Report, Done)
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.icon(
                            onPressed: () {
                              final text = assessment.formatReport(scanTitle: scanTitle);
                              Clipboard.setData(ClipboardData(text: text));
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: const Row(
                                    children: [
                                      Icon(Icons.check_circle, color: Colors.white, size: 20),
                                      SizedBox(width: 10),
                                      Text('Diagnosis report copied to clipboard!'),
                                    ],
                                  ),
                                  behavior: SnackBarBehavior.floating,
                                  backgroundColor: const Color(0xFF0F6848),
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                ),
                              );
                            },
                            icon: const Icon(Icons.share_outlined, size: 18),
                            label: const Text('Export / Copy Report'),
                            style: FilledButton.styleFrom(
                              backgroundColor: const Color(0xFF0F6848),
                              padding: const EdgeInsets.symmetric(vertical: 15),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        IconButton.filledTonal(
                          onPressed: () => Navigator.of(context).pop(),
                          icon: const Icon(Icons.close),
                          style: IconButton.styleFrom(
                            padding: const EdgeInsets.all(14),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 20),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildSeverityHero(SeverityLevel sev, bool isDark) {
    final gradient = switch (sev) {
      SeverityLevel.healthy => [const Color(0xFF0F6848), const Color(0xFF00A854)],
      SeverityLevel.mild => [const Color(0xFFE65100), const Color(0xFFF57F17)],
      SeverityLevel.moderate => [const Color(0xFFD84315), const Color(0xFFFF6F00)],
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
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: gradient[0].withValues(alpha: 0.35),
            blurRadius: 14,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.2),
              shape: BoxShape.circle,
            ),
            child: Icon(
              sev == SeverityLevel.healthy ? Icons.verified : Icons.warning_rounded,
              color: Colors.white,
              size: 32,
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.25),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Text(
                    sev == SeverityLevel.healthy ? 'DISEASE ABSENT' : 'DISEASE DETECTED',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.8,
                    ),
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  sev.label,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.3,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  sev.description,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.9),
                    fontSize: 12.5,
                    height: 1.3,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMetricsGrid(RssiAssessment assessment, int latencyMs, bool isDark) {
    return Row(
      children: [
        _ModernMetric(
          title: 'Lesions',
          value: '${assessment.lesionCount}',
          subtitle: assessment.lesionCount == 0 ? 'Clear' : 'Clusters',
          icon: Icons.grain,
          color: const Color(0xFF0F6848),
          isDark: isDark,
        ),
        const SizedBox(width: 8),
        _ModernMetric(
          title: 'Confidence',
          value: assessment.lesionCount > 0
              ? '${(assessment.maxConfidence * 100).toStringAsFixed(1)}%'
              : '100%',
          subtitle: 'YOLOv8n Peak',
          icon: Icons.analytics_outlined,
          color: const Color(0xFF1E88E5),
          isDark: isDark,
        ),
        const SizedBox(width: 8),
        _ModernMetric(
          title: 'Affected',
          value: '${assessment.affectedAreaPercentage.toStringAsFixed(1)}%',
          subtitle: 'Foliar Area',
          icon: Icons.pie_chart_outline,
          color: const Color(0xFFFB8C00),
          isDark: isDark,
        ),
        const SizedBox(width: 8),
        _ModernMetric(
          title: 'Latency',
          value: '${latencyMs}ms',
          subtitle: 'On-Device',
          icon: Icons.bolt,
          color: const Color(0xFF8E24AA),
          isDark: isDark,
        ),
      ],
    );
  }

  Widget _buildCanopyAreaBar(RssiAssessment assessment, bool isDark) {
    final pct = (assessment.affectedAreaPercentage / 100.0).clamp(0.0, 1.0);
    final color = assessment.severity == SeverityLevel.healthy
        ? const Color(0xFF00C853)
        : assessment.severity.color;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF1A2820) : const Color(0xFFF3F7F4),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isDark ? const Color(0xFF283D31) : const Color(0xFFE2EBE5),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Estimated Foliar Surface Impact',
                style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
              ),
              Text(
                '${assessment.affectedAreaPercentage.toStringAsFixed(1)}%',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 14,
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
              backgroundColor: isDark ? Colors.grey[800] : Colors.grey[200],
              valueColor: AlwaysStoppedAnimation<Color>(color),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTreatmentSection(RssiAssessment assessment, ThemeData theme, bool isDark) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: const Color(0xFF0F6848).withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(Icons.spa_outlined, color: Color(0xFF0F6848), size: 18),
            ),
            const SizedBox(width: 10),
            Text(
              'Agronomic Prescription & Guidance',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w800,
                letterSpacing: -0.2,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        ...assessment.recommendations.map(
          (rec) => Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: isDark ? const Color(0xFF17241D) : Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: isDark ? const Color(0xFF26382D) : const Color(0xFFE6EFEA),
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 2, right: 10),
                    child: Icon(Icons.check_circle_outline, color: Color(0xFF0F6848), size: 18),
                  ),
                  Expanded(
                    child: Text(
                      rec,
                      style: TextStyle(
                        fontSize: 13,
                        height: 1.35,
                        color: isDark ? Colors.grey[200] : const Color(0xFF2D3748),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _ModernMetric extends StatelessWidget {
  const _ModernMetric({
    required this.title,
    required this.value,
    required this.subtitle,
    required this.icon,
    required this.color,
    required this.isDark,
  });

  final String title;
  final String value;
  final String subtitle;
  final IconData icon;
  final Color color;
  final bool isDark;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF1A2820) : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: isDark ? const Color(0xFF283D31) : const Color(0xFFE5EDE8),
          ),
          boxShadow: [
            if (!isDark)
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.03),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
          ],
        ),
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: color.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: 16, color: color),
            ),
            const SizedBox(height: 6),
            Text(
              value,
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 14.5,
                color: isDark ? Colors.white : const Color(0xFF1A202C),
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
                color: isDark ? Colors.grey[400] : Colors.grey[600],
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
