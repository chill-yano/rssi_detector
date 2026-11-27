import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import '../models/rssi_assessment.dart';
import '../models/scan_record.dart';
import '../theme/app_theme.dart';

class HistoryDialog extends StatefulWidget {
  const HistoryDialog({
    super.key,
    required this.records,
    required this.onSelectRecord,
    required this.onClearHistory,
    this.onDeleteRecord,
  });

  final List<ScanRecord> records;
  final void Function(ScanRecord record) onSelectRecord;
  final VoidCallback onClearHistory;
  final void Function(ScanRecord record)? onDeleteRecord;

  @override
  State<HistoryDialog> createState() => _HistoryDialogState();
}

class _HistoryDialogState extends State<HistoryDialog> {
  SeverityLevel? _filterSeverity;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final allRecords = widget.records;
    final summary = SessionSummary.fromRecords(allRecords);

    final filtered = _filterSeverity == null
        ? allRecords
        : allRecords.where((r) => r.assessment.severity == _filterSeverity).toList();

    final viewSize = MediaQuery.sizeOf(context);
    final compact = viewSize.width < 390;

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      backgroundColor: isDark ? AppPalette.darkSurface : Colors.white,
      insetPadding: EdgeInsets.symmetric(
        horizontal: compact ? 12 : 16,
        vertical: 18,
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: 500,
          maxHeight: viewSize.height * 0.86,
        ),
        child: Padding(
          padding: EdgeInsets.all(compact ? 14 : 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: AppPalette.emeraldPrimary.withValues(alpha: 0.14),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.history_rounded,
                      color: AppPalette.emeraldPrimary,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Field Scouting Log',
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.2,
                          ),
                        ),
                        Text(
                          '${allRecords.length} scan(s) in current session',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (allRecords.isNotEmpty) ...[
                    IconButton(
                      tooltip: 'Export Session CSV',
                      onPressed: () {
                        final csv = SessionSummary.exportCsv(allRecords);
                        Clipboard.setData(ClipboardData(text: csv));
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Session CSV telemetry copied to clipboard.'),
                            backgroundColor: AppPalette.emeraldPrimary,
                          ),
                        );
                      },
                      icon: const Icon(Icons.download_outlined, size: 20),
                    ),
                    TextButton(
                      onPressed: widget.onClearHistory,
                      style: TextButton.styleFrom(foregroundColor: Colors.redAccent),
                      child: const Text('Clear', style: TextStyle(fontWeight: FontWeight.w700)),
                    ),
                  ],
                  IconButton(
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
              if (allRecords.isNotEmpty) ...[
                const SizedBox(height: 12),
                _buildSessionSummaryStrip(summary, isDark),
                const SizedBox(height: 12),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _buildFilterChip(
                        label: 'All (${allRecords.length})',
                        selected: _filterSeverity == null,
                        onSelected: () => setState(() => _filterSeverity = null),
                      ),
                      for (final sev in SeverityLevel.values) ...[
                        const SizedBox(width: 6),
                        _buildFilterChip(
                          label: '${sev.shortLabel} (${summary.countsBySeverity[sev] ?? 0})',
                          selected: _filterSeverity == sev,
                          accent: sev.color,
                          onSelected: () => setState(() => _filterSeverity = sev),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 10),
              const Divider(height: 1),
              Expanded(
                child: filtered.isEmpty
                    ? Center(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(16),
                              decoration: BoxDecoration(
                                color: isDark ? AppPalette.darkSurfaceAlt : AppPalette.lightSurfaceAlt,
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                Icons.biotech_outlined,
                                size: 38,
                                color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
                              ),
                            ),
                            const SizedBox(height: 12),
                            Text(
                              allRecords.isEmpty
                                  ? 'No scans recorded yet'
                                  : 'No scans match "${_filterSeverity?.shortLabel}"',
                              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Captured sugarcane leaf inspections appear here with full telemetry.',
                              style: TextStyle(
                                color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
                                fontSize: 12,
                              ),
                              textAlign: TextAlign.center,
                            ),
                          ],
                        ),
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.only(top: 12),
                        itemCount: filtered.length,
                        separatorBuilder: (context, index) => const SizedBox(height: 8),
                        itemBuilder: (context, index) {
                          final r = filtered[filtered.length - 1 - index];
                          final sev = r.assessment.severity;
                          final timeStr =
                              '${r.timestamp.hour.toString().padLeft(2, '0')}:${r.timestamp.minute.toString().padLeft(2, '0')}:${r.timestamp.second.toString().padLeft(2, '0')}';

                          return Material(
                            color: isDark ? AppPalette.darkSurfaceAlt : AppPalette.lightBackground,
                            borderRadius: BorderRadius.circular(16),
                            child: InkWell(
                              borderRadius: BorderRadius.circular(16),
                              onTap: () {
                                Navigator.of(context).pop();
                                widget.onSelectRecord(r);
                              },
                              child: Padding(
                                padding: const EdgeInsets.all(10),
                                child: Row(
                                  children: [
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(11),
                                      child: Image.memory(
                                        r.imageBytes,
                                        width: 54,
                                        height: 54,
                                        fit: BoxFit.cover,
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            children: [
                                              Container(
                                                padding: const EdgeInsets.symmetric(
                                                  horizontal: 7,
                                                  vertical: 2,
                                                ),
                                                decoration: BoxDecoration(
                                                  color: sev.color.withValues(alpha: 0.16),
                                                  borderRadius: BorderRadius.circular(6),
                                                ),
                                                child: Text(
                                                  sev.shortLabel,
                                                  style: TextStyle(
                                                    color: sev.color,
                                                    fontSize: 11,
                                                    fontWeight: FontWeight.w800,
                                                  ),
                                                ),
                                              ),
                                              const SizedBox(width: 6),
                                              Text(
                                                'Risk ${r.assessment.riskIndex}',
                                                style: TextStyle(
                                                  fontSize: 11,
                                                  fontWeight: FontWeight.w700,
                                                  color: isDark
                                                      ? AppPalette.darkMuted
                                                      : AppPalette.lightMuted,
                                                ),
                                              ),
                                              const Spacer(),
                                              Text(
                                                timeStr,
                                                style: TextStyle(
                                                  fontSize: 11,
                                                  color: isDark
                                                      ? AppPalette.darkMuted
                                                      : AppPalette.lightMuted,
                                                ),
                                              ),
                                            ],
                                          ),
                                          const SizedBox(height: 5),
                                          Text(
                                            '${r.sourceLabel} • ${r.assessment.lesionCount} lesion(s) • ${r.assessment.affectedAreaPercentage.toStringAsFixed(1)}% area',
                                            style: const TextStyle(
                                              fontSize: 12,
                                              fontWeight: FontWeight.w600,
                                            ),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                          ),
                                          if (r.fieldNote.trim().isNotEmpty) ...[
                                            const SizedBox(height: 2),
                                            Text(
                                              'Note: ${r.fieldNote.trim()}',
                                              style: TextStyle(
                                                fontSize: 11,
                                                color: isDark
                                                    ? AppPalette.darkMuted
                                                    : AppPalette.lightMuted,
                                              ),
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                            ),
                                          ],
                                        ],
                                      ),
                                    ),
                                    if (widget.onDeleteRecord != null)
                                      IconButton(
                                        visualDensity: VisualDensity.compact,
                                        tooltip: 'Remove entry',
                                        icon: const Icon(Icons.delete_outline, size: 18),
                                        onPressed: () {
                                          widget.onDeleteRecord!(r);
                                          setState(() {});
                                        },
                                      )
                                    else
                                      const Icon(Icons.chevron_right_rounded, size: 20),
                                  ],
                                ),
                              ),
                            ),
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSessionSummaryStrip(SessionSummary summary, bool isDark) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isDark ? AppPalette.darkSurfaceAlt : AppPalette.lightSurfaceAlt,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
        ),
      ),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: [
              _MiniStat(
                label: 'Incidence',
                value: '${summary.incidenceRatePct.toStringAsFixed(0)}%',
              ),
              _MiniStat(
                label: 'Infected',
                value: '${summary.infectedScans}/${summary.totalScans}',
              ),
              _MiniStat(
                label: 'Avg Area',
                value: '${summary.avgAffectedAreaPct.toStringAsFixed(1)}%',
              ),
              _MiniStat(
                label: 'Peak Risk',
                value: '${summary.maxRiskIndex}/100',
              ),
            ],
          ),
          const SizedBox(height: 10),
          // Proportional severity bar
          ClipRRect(
            borderRadius: BorderRadius.circular(4),
            child: SizedBox(
              height: 6,
              child: Row(
                children: [
                  for (final sev in SeverityLevel.values)
                    if ((summary.countsBySeverity[sev] ?? 0) > 0)
                      Expanded(
                        flex: summary.countsBySeverity[sev]!,
                        child: Container(color: sev.color),
                      ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFilterChip({
    required String label,
    required bool selected,
    Color? accent,
    required VoidCallback onSelected,
  }) {
    final activeColor = accent ?? AppPalette.emeraldPrimary;
    return ChoiceChip(
      label: Text(
        label,
        style: TextStyle(
          fontSize: 11.5,
          fontWeight: FontWeight.w700,
          color: selected ? Colors.white : null,
        ),
      ),
      selected: selected,
      selectedColor: activeColor,
      showCheckmark: false,
      visualDensity: VisualDensity.compact,
      onSelected: (_) => onSelected(),
    );
  }
}

class _MiniStat extends StatelessWidget {
  const _MiniStat({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(
          value,
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5),
        ),
        Text(
          label,
          style: const TextStyle(fontSize: 10.5, color: Colors.grey),
        ),
      ],
    );
  }
}
