import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../models/rssi_assessment.dart';
import '../models/scan_record.dart';
import '../theme/app_theme.dart';
import '../widgets/detections_painter.dart';
import '../widgets/diagnosis_sheet.dart';
import '../widgets/history_dialog.dart';
import '../widgets/model_info_dialog.dart';
import '../widgets/sample_images.dart';
import '../yolo/yolo_detector.dart';
import '../yolo/yolo_types.dart';

class ScanPage extends StatefulWidget {
  const ScanPage({super.key});

  @override
  State<ScanPage> createState() => _ScanPageState();
}

class _ScanPageState extends State<ScanPage> {
  final _picker = ImagePicker();
  final TransformationController _transformController = TransformationController();

  RssiDetector? _detector;
  bool _isDemoMode = false;
  bool _loadingModel = true;
  bool _detecting = false;
  String? _statusBanner;

  Uint8List? _imageBytes;
  String? _sourceLabel;
  String _currentFieldNote = '';
  String? _activeRecordId;
  DetectionResult? _result;
  RssiAssessment? _assessment;

  double _confThreshold = 0.25;
  double _iouThreshold = 0.45;
  bool _showBoxes = true;
  bool _showLabels = true;
  bool _spotlightMode = false;
  bool _showInlineTuner = false;
  int? _selectedDetectionIndex;
  bool _isZoomed = false;

  final List<ScanRecord> _history = [];
  bool _hideBanner = false;
  int _inferenceEpoch = 0;

  @override
  void initState() {
    super.initState();
    _transformController.addListener(_handleTransformChange);
    _initDetector();
  }

  void _handleTransformChange() {
    final scale = _transformController.value.getMaxScaleOnAxis();
    final zoomed = (scale - 1.0).abs() > 0.04;
    if (zoomed != _isZoomed && mounted) {
      setState(() => _isZoomed = zoomed);
    }
  }

  Future<void> _initDetector({bool forceDemo = false}) async {
    setState(() {
      _loadingModel = true;
    });

    try {
      final init = await YoloDetectorFactory.load(forceDemo: forceDemo);
      if (!mounted) return;
      setState(() {
        _detector?.dispose();
        _detector = init.detector;
        _isDemoMode = init.isFallbackToDemo;
        _statusBanner = init.statusMessage;
        _loadingModel = false;
      });
      if (_imageBytes != null && _sourceLabel != null) {
        await _runInference(_imageBytes!, _sourceLabel!, recordToHistory: false);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _detector?.dispose();
        _detector = SimulatedYoloDetector();
        _isDemoMode = true;
        _statusBanner = 'Spatial CV Simulation active: $e';
        _loadingModel = false;
      });
    }
  }

  @override
  void dispose() {
    _transformController.removeListener(_handleTransformChange);
    _transformController.dispose();
    _detector?.dispose();
    super.dispose();
  }

  void _resetZoom() {
    _transformController.value = Matrix4.identity();
  }

  Future<void> _pick(ImageSource source) async {
    try {
      final xfile = await _picker.pickImage(
        source: source,
        imageQuality: 92,
      );
      if (xfile == null) return;

      final bytes = await xfile.readAsBytes();
      final label = source == ImageSource.camera ? 'Camera Scan' : 'Imported Photo';
      await _runInference(bytes, label);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Could not access image source: $e'),
          backgroundColor: Colors.red[700],
        ),
      );
    }
  }

  void _loadPreset(SampleLeafPreset preset) {
    final bytes = SampleLeafGenerator.createPreset(preset);
    _runInference(bytes, 'Sample: ${preset.title}');
  }

  Future<void> _runInference(
    Uint8List bytes,
    String label, {
    bool recordToHistory = true,
  }) async {
    if (_detector == null) return;

    final epoch = ++_inferenceEpoch;
    _resetZoom();

    setState(() {
      _imageBytes = bytes;
      _sourceLabel = label;
      if (recordToHistory) {
        _currentFieldNote = '';
        _activeRecordId = null;
      }
      _detecting = true;
      _selectedDetectionIndex = null;
      _result = null;
      _assessment = null;
    });

    try {
      final result = await _detector!.detect(
        bytes,
        confThreshold: _confThreshold,
        iouThreshold: _iouThreshold,
      );

      if (!mounted || epoch != _inferenceEpoch) return;

      final assessment = RssiAssessment.fromDetections(
        result.detections,
        imageWidth: result.imageWidth,
        imageHeight: result.imageHeight,
      );

      setState(() {
        _result = result;
        _assessment = assessment;
        _detecting = false;
        if (recordToHistory) {
          final rec = ScanRecord(
            timestamp: DateTime.now(),
            imageBytes: bytes,
            result: result,
            assessment: assessment,
            sourceLabel: label,
            fieldNote: _currentFieldNote,
          );
          _activeRecordId = rec.id;
          _history.add(rec);
        }
      });
    } catch (e) {
      if (!mounted || epoch != _inferenceEpoch) return;
      setState(() {
        _detecting = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Detection failed: $e'),
          backgroundColor: Colors.red[700],
        ),
      );
    }
  }

  /// Instantaneously re-filters cached candidate boxes on slider changes
  /// without re-decoding JPEG bytes or blocking the UI thread.
  void _reapplyThresholds() async {
    final bytes = _imageBytes;
    final detector = _detector;
    if (bytes == null || detector == null) return;

    final cached = detector.reapplyThresholds(
      bytes,
      confThreshold: _confThreshold,
      iouThreshold: _iouThreshold,
    );

    if (cached != null) {
      final assessment = RssiAssessment.fromDetections(
        cached.detections,
        imageWidth: cached.imageWidth,
        imageHeight: cached.imageHeight,
      );
      setState(() {
        _result = cached;
        _assessment = assessment;
        if (_selectedDetectionIndex != null &&
            _selectedDetectionIndex! >= cached.detections.length) {
          _selectedDetectionIndex = null;
        }
        _syncActiveHistoryRecord(cached, assessment);
      });
      return;
    }

    // Fallback if cache missed
    try {
      final result = await detector.detect(
        bytes,
        confThreshold: _confThreshold,
        iouThreshold: _iouThreshold,
      );
      if (!mounted) return;
      final assessment = RssiAssessment.fromDetections(
        result.detections,
        imageWidth: result.imageWidth,
        imageHeight: result.imageHeight,
      );
      setState(() {
        _result = result;
        _assessment = assessment;
        _selectedDetectionIndex = null;
        _syncActiveHistoryRecord(result, assessment);
      });
    } catch (_) {}
  }

  void _syncActiveHistoryRecord(DetectionResult result, RssiAssessment assessment) {
    if (_activeRecordId == null) return;
    final idx = _history.indexWhere((r) => r.id == _activeRecordId);
    if (idx != -1) {
      _history[idx] = _history[idx].copyWith(
        result: result,
        assessment: assessment,
        fieldNote: _currentFieldNote,
      );
    }
  }

  void _updateFieldNote(String note) {
    _currentFieldNote = note;
    if (_activeRecordId != null) {
      final idx = _history.indexWhere((r) => r.id == _activeRecordId);
      if (idx != -1) {
        _history[idx] = _history[idx].copyWith(fieldNote: note);
      }
    }
  }

  void _showDiagnosis() {
    if (_assessment == null) return;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => DiagnosisSheet(
        assessment: _assessment!,
        inferenceTimeMs: _result?.inferenceTimeMs ?? 0,
        detections: _result?.detections ?? const [],
        scanTitle: _sourceLabel,
        initialFieldNote: _currentFieldNote,
        onFieldNoteChanged: _updateFieldNote,
      ),
    );
  }

  void _showModelDialog() {
    showDialog(
      context: context,
      builder: (ctx) => ModelInfoDialog(
        isDemoMode: _isDemoMode,
        modelName: _detector?.modelName ?? 'Initializing...',
        confThreshold: _confThreshold,
        iouThreshold: _iouThreshold,
        onThresholdsChanged: (conf, iou) {
          setState(() {
            _confThreshold = conf;
            _iouThreshold = iou;
          });
          _reapplyThresholds();
        },
        onToggleMode: () {
          _initDetector(forceDemo: !_isDemoMode);
        },
      ),
    );
  }

  void _showHistoryDialog() {
    showDialog(
      context: context,
      builder: (ctx) => HistoryDialog(
        records: _history,
        onSelectRecord: (record) {
          _resetZoom();
          setState(() {
            _imageBytes = record.imageBytes;
            _result = record.result;
            _assessment = record.assessment;
            _sourceLabel = record.sourceLabel;
            _currentFieldNote = record.fieldNote;
            _activeRecordId = record.id;
            _selectedDetectionIndex = null;
          });
        },
        onDeleteRecord: (record) {
          setState(() {
            _history.removeWhere((r) => r.id == record.id);
          });
        },
        onClearHistory: () {
          setState(() {
            _history.clear();
          });
          Navigator.of(context).pop();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final themeScope = ThemeControllerScope.maybeOf(context);
    final detections = _result?.detections ?? const <Detection>[];

    final themeIcon = switch (themeScope?.themeMode ?? ThemeMode.system) {
      ThemeMode.system => Icons.brightness_auto_rounded,
      ThemeMode.light => Icons.light_mode_rounded,
      ThemeMode.dark => Icons.dark_mode_rounded,
    };

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 14,
        leading: Padding(
          padding: const EdgeInsets.only(left: 14),
          child: Center(
            child: Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [AppPalette.emeraldPrimary, AppPalette.emeraldDeep],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(11),
                boxShadow: [
                  BoxShadow(
                    color: AppPalette.emeraldPrimary.withValues(alpha: 0.28),
                    blurRadius: 8,
                    offset: const Offset(0, 3),
                  ),
                ],
              ),
              child: const Icon(Icons.eco_rounded, color: Colors.white, size: 20),
            ),
          ),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'RSSI Leaf Scanner',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 17.5,
                letterSpacing: -0.4,
              ),
            ),
            Row(
              children: [
                Container(
                  width: 6.5,
                  height: 6.5,
                  decoration: BoxDecoration(
                    color: _isDemoMode
                        ? const Color(0xFFF59E0B)
                        : AppPalette.chlorophyllMint,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 5),
                Flexible(
                  child: Text(
                    _isDemoMode
                        ? 'Spatial CV Simulation'
                        : 'YOLOv8n TFLite On-Device',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
                    ),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
          ],
        ),
        actions: [
          if (themeScope != null)
            IconButton(
              tooltip: 'Switch Theme (System / Light / Dark)',
              icon: Icon(themeIcon, size: 21),
              onPressed: themeScope.cycleThemeMode,
            ),
          IconButton(
            tooltip: 'Sample Leaves Lab',
            icon: const Icon(Icons.science_outlined, size: 22),
            onPressed: () => _showSampleMenu(context),
          ),
          IconButton(
            tooltip: 'Field Scouting Log',
            icon: Badge(
              isLabelVisible: _history.isNotEmpty,
              backgroundColor: AppPalette.emeraldPrimary,
              label: Text(
                '${_history.length}',
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
              child: const Icon(Icons.history_rounded, size: 22),
            ),
            onPressed: _showHistoryDialog,
          ),
          IconButton(
            tooltip: 'Vision AI Studio',
            icon: const Icon(Icons.tune_rounded, size: 22),
            onPressed: _showModelDialog,
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            if (_isDemoMode && !_hideBanner) _buildModernDemoBanner(isDark),
            Expanded(
              child: _imageBytes == null
                  ? _buildModernEmptyState(theme, isDark)
                  : _buildScannerViewport(detections, theme, isDark),
            ),
            _buildBottomActionBar(theme, isDark),
          ],
        ),
      ),
    );
  }

  Widget _buildModernDemoBanner(bool isDark) {
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 4, 16, 8),
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 8),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF281E10) : const Color(0xFFFFFBEB),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: const Color(0xFFF59E0B).withValues(alpha: isDark ? 0.42 : 0.55),
        ),
      ),
      child: Row(
        children: [
          const Icon(Icons.biotech_rounded, size: 18, color: Color(0xFFD97706)),
          const SizedBox(width: 9),
          Expanded(
            child: Text(
              _statusBanner ??
                  'Spatial CV Simulation active. Add custom .tflite weights in assets/models/ for neural inference.',
              style: TextStyle(
                fontSize: 11.8,
                color: isDark ? const Color(0xFFFDE68A) : const Color(0xFF78350F),
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          TextButton(
            onPressed: _showModelDialog,
            style: TextButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              minimumSize: Size.zero,
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
            child: const Text(
              'Studio',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
            ),
          ),
          InkWell(
            onTap: () => setState(() => _hideBanner = true),
            borderRadius: BorderRadius.circular(12),
            child: const Padding(
              padding: EdgeInsets.all(4),
              child: Icon(Icons.close_rounded, size: 16, color: Colors.grey),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildModernEmptyState(ThemeData theme, bool isDark) {
    final summary = SessionSummary.fromRecords(_history);

    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 680),
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
          child: Column(
            children: [
              const SizedBox(height: 6),
              // Finite entrance-animated precision botanical viewfinder graphic
              TweenAnimationBuilder<double>(
                tween: Tween(begin: 0.92, end: 1.0),
                duration: const Duration(milliseconds: 550),
                curve: Curves.easeOutCubic,
                builder: (context, scale, child) => Transform.scale(
                  scale: scale,
                  child: child,
                ),
                child: SizedBox(
                  width: 132,
                  height: 132,
                  child: CustomPaint(
                    painter: _ReticleHeroPainter(isDark: isDark),
                    child: Center(
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [AppPalette.emeraldPrimary, AppPalette.emeraldDeep],
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                          ),
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(
                              color: AppPalette.emeraldPrimary.withValues(alpha: 0.35),
                              blurRadius: 18,
                              offset: const Offset(0, 6),
                            ),
                          ],
                        ),
                        child: const Icon(
                          Icons.document_scanner_outlined,
                          size: 30,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                'Sugarcane Foliar Vision AI',
                style: theme.textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.5,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 6),
              Text(
                'Detect & stage Red Stripe and Ring Spot Infection (RSSI) on sugarcane leaves with on-device YOLOv8n computer vision.',
                style: TextStyle(
                  fontSize: 13,
                  height: 1.42,
                  color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 20),

              if (_history.isNotEmpty) ...[
                _buildSessionOverviewBanner(summary, isDark),
                const SizedBox(height: 16),
              ],

              // Primary Capture Cards
              Row(
                children: [
                  Expanded(
                    child: _buildActionCard(
                      title: 'Camera Scan',
                      subtitle: 'Capture live field leaf',
                      icon: Icons.camera_alt_outlined,
                      isPrimary: true,
                      isDark: isDark,
                      onTap: () => _pick(ImageSource.camera),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: _buildActionCard(
                      title: 'Import Photo',
                      subtitle: 'High-res gallery image',
                      icon: Icons.photo_library_outlined,
                      isPrimary: false,
                      isDark: isDark,
                      onTap: () => _pick(ImageSource.gallery),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // 4-Stage Synthetic Sample Lab
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: isDark ? AppPalette.darkSurface : Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(
                    color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(6),
                          decoration: BoxDecoration(
                            color: AppPalette.emeraldPrimary.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: const Icon(
                            Icons.science_outlined,
                            size: 16,
                            color: AppPalette.emeraldPrimary,
                          ),
                        ),
                        const SizedBox(width: 8),
                        const Expanded(
                          child: Text(
                            'Instant Test on Sample Leaves',
                            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5),
                          ),
                        ),
                        Text(
                          '4 Severity Presets',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: _SampleStageChip(
                            preset: SampleLeafPreset.healthy,
                            color: const Color(0xFF10B981),
                            icon: Icons.eco_outlined,
                            isDark: isDark,
                            onTap: () => _loadPreset(SampleLeafPreset.healthy),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _SampleStageChip(
                            preset: SampleLeafPreset.mild,
                            color: const Color(0xFFF59E0B),
                            icon: Icons.grain_rounded,
                            isDark: isDark,
                            onTap: () => _loadPreset(SampleLeafPreset.mild),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: _SampleStageChip(
                            preset: SampleLeafPreset.moderate,
                            color: const Color(0xFFEA580C),
                            icon: Icons.coronavirus_outlined,
                            isDark: isDark,
                            onTap: () => _loadPreset(SampleLeafPreset.moderate),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _SampleStageChip(
                            preset: SampleLeafPreset.severe,
                            color: const Color(0xFFDC2626),
                            icon: Icons.warning_amber_rounded,
                            isDark: isDark,
                            onTap: () => _loadPreset(SampleLeafPreset.severe),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // Field Protocol Strip
              Container(
                padding: const EdgeInsets.all(14),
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
                    const Row(
                      children: [
                        Icon(
                          Icons.tips_and_updates_outlined,
                          color: AppPalette.emeraldPrimary,
                          size: 18,
                        ),
                        SizedBox(width: 8),
                        Text(
                          'Optimal Field Capture Protocol',
                          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Hold lens 15–20 cm parallel to the leaf blade in even daylight. Avoid harsh glare on the central midrib so vascular Red Stripes and straw-centered Ring Spots resolve sharply.',
                      style: TextStyle(
                        fontSize: 12,
                        color: isDark ? Colors.grey[300] : AppPalette.lightInk,
                        height: 1.38,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSessionOverviewBanner(SessionSummary summary, bool isDark) {
    return InkWell(
      onTap: _showHistoryDialog,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        decoration: BoxDecoration(
          color: isDark ? AppPalette.darkSurfaceAlt : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: AppPalette.emeraldPrimary.withValues(alpha: 0.35),
          ),
        ),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: AppPalette.emeraldPrimary.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Icon(
                Icons.analytics_outlined,
                color: AppPalette.emeraldPrimary,
                size: 18,
              ),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Active Scouting Session • ${summary.totalScans} Leaf Scan(s)',
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Incidence ${summary.incidenceRatePct.toStringAsFixed(0)}% • Avg Area ${summary.avgAffectedAreaPct.toStringAsFixed(1)}% • Peak Risk ${summary.maxRiskIndex}/100',
                    style: TextStyle(
                      fontSize: 11.5,
                      color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, size: 20),
          ],
        ),
      ),
    );
  }

  Widget _buildActionCard({
    required String title,
    required String subtitle,
    required IconData icon,
    required bool isPrimary,
    required bool isDark,
    required VoidCallback onTap,
  }) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            gradient: isPrimary
                ? const LinearGradient(
                    colors: [AppPalette.emeraldPrimary, AppPalette.emeraldDeep],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  )
                : null,
            color: !isPrimary ? (isDark ? AppPalette.darkSurface : Colors.white) : null,
            borderRadius: BorderRadius.circular(20),
            border: !isPrimary
                ? Border.all(
                    color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
                  )
                : null,
            boxShadow: [
              if (isPrimary)
                BoxShadow(
                  color: AppPalette.emeraldPrimary.withValues(alpha: 0.26),
                  blurRadius: 16,
                  offset: const Offset(0, 6),
                ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: isPrimary
                      ? Colors.white.withValues(alpha: 0.18)
                      : AppPalette.emeraldPrimary.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(
                  icon,
                  color: isPrimary ? Colors.white : AppPalette.emeraldPrimary,
                  size: 22,
                ),
              ),
              const SizedBox(height: 14),
              Text(
                title,
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 15,
                  color: isPrimary
                      ? Colors.white
                      : (isDark ? Colors.white : AppPalette.lightInk),
                ),
              ),
              const SizedBox(height: 2),
              Text(
                subtitle,
                style: TextStyle(
                  fontSize: 11.5,
                  color: isPrimary
                      ? Colors.white.withValues(alpha: 0.82)
                      : (isDark ? AppPalette.darkMuted : AppPalette.lightMuted),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildScannerViewport(
    List<Detection> detections,
    ThemeData theme,
    bool isDark,
  ) {
    final imageWidth = _result?.imageWidth ?? 640;
    final imageHeight = _result?.imageHeight ?? 640;
    final selectedDetection = (_selectedDetectionIndex != null &&
            _selectedDetectionIndex! >= 0 &&
            _selectedDetectionIndex! < detections.length)
        ? detections[_selectedDetectionIndex!]
        : null;

    return Container(
      color: AppPalette.viewportObsidian,
      child: Stack(
        children: [
          // Zoomable / Pannable / Tap-to-Select Interactive Leaf Canvas
          Positioned.fill(
            child: InteractiveViewer(
              transformationController: _transformController,
              minScale: 0.8,
              maxScale: 6.0,
              child: Center(
                child: AspectRatio(
                  aspectRatio: imageWidth / imageHeight,
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      final canvasSize = Size(
                        constraints.maxWidth,
                        constraints.maxHeight,
                      );
                      return GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onDoubleTap: () {
                          if (_isZoomed) {
                            _resetZoom();
                          } else {
                            _transformController.value = Matrix4.diagonal3Values(2.2, 2.2, 1.0);
                          }
                        },
                        onTapUp: (details) {
                          if (detections.isEmpty) return;
                          final hit = DetectionsPainter.hitTestDetection(
                            localPosition: details.localPosition,
                            canvasSize: canvasSize,
                            detections: detections,
                            imageWidth: imageWidth,
                            imageHeight: imageHeight,
                          );
                          HapticFeedback.selectionClick();
                          setState(() {
                            _selectedDetectionIndex =
                                (hit == _selectedDetectionIndex) ? null : hit;
                          });
                        },
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            Image.memory(
                              _imageBytes!,
                              fit: BoxFit.contain,
                            ),
                            if (detections.isNotEmpty && imageWidth > 0 && imageHeight > 0)
                              CustomPaint(
                                painter: DetectionsPainter(
                                  detections: detections,
                                  imageWidth: imageWidth,
                                  imageHeight: imageHeight,
                                  showBoxes: _showBoxes,
                                  showLabels: _showLabels,
                                  spotlightMode: _spotlightMode,
                                  selectedIndex: _selectedDetectionIndex,
                                ),
                              ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
              ),
            ),
          ),

          // Top Floating HUD Control Bar
          Positioned(
            top: 12,
            left: 12,
            right: 12,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    if (_assessment != null)
                      Flexible(
                        child: InkWell(
                          onTap: _showDiagnosis,
                          borderRadius: BorderRadius.circular(24),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 7,
                            ),
                            decoration: BoxDecoration(
                              color: AppPalette.hudGlass,
                              borderRadius: BorderRadius.circular(24),
                              border: Border.all(
                                color: _assessment!.severity.color,
                                width: 1.4,
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  width: 8,
                                  height: 8,
                                  decoration: BoxDecoration(
                                    color: _assessment!.severity.color,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                                const SizedBox(width: 7),
                                Flexible(
                                  child: Text(
                                    '${_assessment!.severity.shortLabel} • Risk ${_assessment!.riskIndex}',
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    const Spacer(),
                    if (_isZoomed) ...[
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: 'Reset Zoom (1x)',
                        onPressed: _resetZoom,
                        style: IconButton.styleFrom(
                          backgroundColor: AppPalette.hudGlass,
                          foregroundColor: Colors.white,
                        ),
                        icon: const Icon(Icons.center_focus_strong_rounded, size: 18),
                      ),
                      const SizedBox(width: 6),
                    ],
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppPalette.hudGlass,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: Colors.white24, width: 1),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            icon: Icon(
                              _showBoxes ? Icons.crop_free_rounded : Icons.crop_din_rounded,
                              color: _showBoxes ? AppPalette.chlorophyllMint : Colors.white60,
                              size: 18,
                            ),
                            tooltip: 'Toggle Bounding Boxes',
                            onPressed: () => setState(() => _showBoxes = !_showBoxes),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            icon: Icon(
                              _showLabels ? Icons.label_rounded : Icons.label_off_outlined,
                              color: _showLabels ? AppPalette.chlorophyllMint : Colors.white60,
                              size: 18,
                            ),
                            tooltip: 'Toggle Labels',
                            onPressed: () => setState(() => _showLabels = !_showLabels),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            icon: Icon(
                              Icons.contrast_rounded,
                              color: _spotlightMode ? const Color(0xFFFFD600) : Colors.white60,
                              size: 18,
                            ),
                            tooltip: 'Spotlight Lesion Mask',
                            onPressed: () => setState(() => _spotlightMode = !_spotlightMode),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            icon: Icon(
                              Icons.tune_rounded,
                              color: _showInlineTuner ? AppPalette.chlorophyllMint : Colors.white60,
                              size: 18,
                            ),
                            tooltip: 'Live Sensitivity Tuner',
                            onPressed: () => setState(() => _showInlineTuner = !_showInlineTuner),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),

                // Collapsible Live Threshold Tuner Drawer
                if (_showInlineTuner) ...[
                  const SizedBox(height: 8),
                  _buildInlineTunerOverlay(),
                ],

                // Selected Lesion Detail Telemetry Pill
                if (selectedDetection != null) ...[
                  const SizedBox(height: 8),
                  _buildSelectedLesionDetailBanner(
                    selectedDetection,
                    _selectedDetectionIndex!,
                    imageWidth,
                    imageHeight,
                  ),
                ],
              ],
            ),
          ),

          // Bottom Lesion Selector Chips + Glass Diagnosis Peek Card
          if (_assessment != null)
            Positioned(
              left: 12,
              right: 12,
              bottom: 12,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (detections.isNotEmpty) ...[
                    SizedBox(
                      height: 34,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        itemCount: detections.length + 1,
                        separatorBuilder: (context, index) => const SizedBox(width: 6),
                        itemBuilder: (context, index) {
                          if (index == 0) {
                            final allSelected = _selectedDetectionIndex == null;
                            return _buildLesionChip(
                              label: 'All (${detections.length})',
                              active: allSelected,
                              color: AppPalette.chlorophyllMint,
                              onTap: () => setState(() => _selectedDetectionIndex = null),
                            );
                          }
                          final detIdx = index - 1;
                          final d = detections[detIdx];
                          final active = _selectedDetectionIndex == detIdx;
                          return _buildLesionChip(
                            label:
                                '#$index ${d.morphotype.shortLabel} ${(d.confidence * 100).toStringAsFixed(0)}%',
                            active: active,
                            color: DetectionsPainter.colorForDetection(d, isSelected: active),
                            onTap: () {
                              HapticFeedback.selectionClick();
                              setState(() {
                                _selectedDetectionIndex = active ? null : detIdx;
                              });
                            },
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  _buildDiagnosisPeekCard(detections),
                ],
              ),
            ),

          // Inference Loading Overlay
          if (_detecting)
            Positioned.fill(
              child: Container(
                color: Colors.black.withValues(alpha: 0.68),
                child: Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
                    decoration: BoxDecoration(
                      color: AppPalette.hudGlass,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: AppPalette.chlorophyllMint.withValues(alpha: 0.4),
                      ),
                    ),
                    child: const Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        CircularProgressIndicator(
                          color: AppPalette.chlorophyllMint,
                          strokeWidth: 3,
                        ),
                        SizedBox(height: 16),
                        Text(
                          'Analyzing Leaf Lamina & Lesions…',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 13.5,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 0.2,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildInlineTunerOverlay() {
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 10, 14, 6),
      decoration: BoxDecoration(
        color: AppPalette.hudGlass,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Colors.white24),
      ),
      child: Column(
        children: [
          Row(
            children: [
              const Text(
                'Conf',
                style: TextStyle(
                  color: Colors.white70,
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Expanded(
                child: Slider(
                  value: _confThreshold,
                  min: 0.05,
                  max: 0.95,
                  activeColor: AppPalette.chlorophyllMint,
                  onChanged: (val) {
                    setState(() => _confThreshold = val);
                    _reapplyThresholds();
                  },
                ),
              ),
              SizedBox(
                width: 38,
                child: Text(
                  '${(_confThreshold * 100).toStringAsFixed(0)}%',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                  ),
                  textAlign: TextAlign.right,
                ),
              ),
            ],
          ),
          Row(
            children: [
              const Text(
                'NMS ',
                style: TextStyle(
                  color: Colors.white70,
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Expanded(
                child: Slider(
                  value: _iouThreshold,
                  min: 0.10,
                  max: 0.90,
                  activeColor: const Color(0xFF38BDF8),
                  onChanged: (val) {
                    setState(() => _iouThreshold = val);
                    _reapplyThresholds();
                  },
                ),
              ),
              SizedBox(
                width: 38,
                child: Text(
                  '${(_iouThreshold * 100).toStringAsFixed(0)}%',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                  ),
                  textAlign: TextAlign.right,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildSelectedLesionDetailBanner(
    Detection d,
    int index,
    int imageWidth,
    int imageHeight,
  ) {
    final areaPct = d.areaPercentageOf(imageWidth, imageHeight);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: AppPalette.hudGlass,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFFFD600).withValues(alpha: 0.8)),
      ),
      child: Row(
        children: [
          const Icon(Icons.my_location_rounded, size: 16, color: Color(0xFFFFD600)),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'Lesion #${index + 1}: ${d.morphotype.label} • ${(d.confidence * 100).toStringAsFixed(1)}% conf • ${d.box.width.round()}×${d.box.height.round()}px (${areaPct.toStringAsFixed(2)}%)',
              style: const TextStyle(
                color: Colors.white,
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          InkWell(
            onTap: () => setState(() => _selectedDetectionIndex = null),
            child: const Icon(Icons.close_rounded, size: 16, color: Colors.white70),
          ),
        ],
      ),
    );
  }

  Widget _buildLesionChip({
    required String label,
    required bool active,
    required Color color,
    required VoidCallback onTap,
  }) {
    return Material(
      color: active ? color : AppPalette.hudGlass,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: active ? Colors.white : color.withValues(alpha: 0.65),
              width: 1.1,
            ),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            style: TextStyle(
              color: active ? const Color(0xFF08100C) : Colors.white,
              fontSize: 11,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildDiagnosisPeekCard(List<Detection> detections) {
    final assessment = _assessment!;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: _showDiagnosis,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 12),
          decoration: BoxDecoration(
            color: const Color(0xF0101C15),
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: assessment.severity.color.withValues(alpha: 0.78),
              width: 1.5,
            ),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.5),
                blurRadius: 16,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(
                  color: assessment.severity.color.withValues(alpha: 0.2),
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  assessment.severity == SeverityLevel.healthy
                      ? Icons.verified_rounded
                      : Icons.warning_amber_rounded,
                  color: assessment.severity.color,
                  size: 23,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            assessment.severity.label,
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 14.5,
                              color: assessment.severity.color,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        const SizedBox(width: 7),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1.5),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            '${detections.length} lesions • ${assessment.affectedAreaPercentage.toStringAsFixed(1)}%',
                            style: const TextStyle(
                              fontSize: 10,
                              color: Colors.white,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Text(
                      detections.isEmpty
                          ? 'Clear foliar lamina • Tap for agronomic maintenance report'
                          : 'Peak ${(assessment.maxConfidence * 100).toStringAsFixed(1)}% conf • ${assessment.stripeCount} stripe(s), ${assessment.ringSpotCount} spot(s) • Tap for protocol',
                      style: const TextStyle(fontSize: 11.3, color: Colors.white70),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.12),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.keyboard_arrow_up_rounded,
                  color: Colors.white,
                  size: 20,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildBottomActionBar(ThemeData theme, bool isDark) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
      decoration: BoxDecoration(
        color: isDark ? AppPalette.darkBackground : Colors.white,
        border: Border(
          top: BorderSide(
            color: isDark ? AppPalette.darkBorder : AppPalette.lightBorder,
          ),
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: FilledButton.icon(
              onPressed: _loadingModel || _detecting
                  ? null
                  : () => _pick(ImageSource.camera),
              icon: const Icon(Icons.camera_alt_outlined, size: 20),
              label: const Text('Camera'),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: FilledButton.tonalIcon(
              onPressed: _loadingModel || _detecting
                  ? null
                  : () => _pick(ImageSource.gallery),
              icon: const Icon(Icons.photo_library_outlined, size: 20),
              label: const Text('Gallery'),
              style: FilledButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
          ),
          if (_imageBytes != null) ...[
            const SizedBox(width: 8),
            IconButton.filledTonal(
              tooltip: 'Report & Export',
              onPressed: _assessment == null ? null : _showDiagnosis,
              icon: const Icon(Icons.assignment_outlined),
              style: IconButton.styleFrom(
                padding: const EdgeInsets.all(13),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
            const SizedBox(width: 6),
            IconButton.filledTonal(
              tooltip: 'Back to Dashboard',
              onPressed: () {
                _resetZoom();
                setState(() {
                  _imageBytes = null;
                  _result = null;
                  _assessment = null;
                  _sourceLabel = null;
                  _selectedDetectionIndex = null;
                  _showInlineTuner = false;
                });
              },
              icon: const Icon(Icons.home_outlined),
              style: IconButton.styleFrom(
                padding: const EdgeInsets.all(13),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
          ],
        ],
      ),
    );
  }

  void _showSampleMenu(BuildContext context) {
    final presets = [
      (SampleLeafPreset.healthy, const Color(0xFF10B981), Icons.eco_outlined),
      (SampleLeafPreset.mild, const Color(0xFFF59E0B), Icons.grain_rounded),
      (SampleLeafPreset.moderate, const Color(0xFFEA580C), Icons.coronavirus_outlined),
      (SampleLeafPreset.severe, const Color(0xFFDC2626), Icons.warning_amber_rounded),
    ];

    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 18, 20, 14),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Synthetic Sugarcane Leaf Lab',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16.5),
              ),
              const SizedBox(height: 4),
              const Text(
                'Select any severity preset to run instant computer-vision localization and staging.',
                style: TextStyle(fontSize: 12, color: Colors.grey),
              ),
              const SizedBox(height: 12),
              for (final (preset, color, icon) in presets)
                ListTile(
                  contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  leading: Container(
                    padding: const EdgeInsets.all(9),
                    decoration: BoxDecoration(
                      color: color.withValues(alpha: 0.14),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(icon, color: color, size: 20),
                  ),
                  title: Text(
                    preset.title,
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                  ),
                  subtitle: Text(preset.subtitle, style: const TextStyle(fontSize: 12)),
                  trailing: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: color.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      preset.stageTag,
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: color,
                      ),
                    ),
                  ),
                  onTap: () {
                    Navigator.pop(ctx);
                    _loadPreset(preset);
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SampleStageChip extends StatelessWidget {
  const _SampleStageChip({
    required this.preset,
    required this.color,
    required this.icon,
    required this.isDark,
    required this.onTap,
  });

  final SampleLeafPreset preset;
  final Color color;
  final IconData icon;
  final bool isDark;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: isDark ? AppPalette.darkSurfaceAlt : AppPalette.lightBackground,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: color.withValues(alpha: 0.38)),
          ),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.14),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, size: 15, color: color),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      preset.title,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 12.5,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    Text(
                      preset.stageTag,
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: color,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReticleHeroPainter extends CustomPainter {
  const _ReticleHeroPainter({required this.isDark});

  final bool isDark;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width * 0.5, size.height * 0.5);
    final outerRadius = math.min(size.width, size.height) * 0.48;

    // Soft radial aura
    final auraPaint = Paint()
      ..shader = RadialGradient(
        colors: [
          AppPalette.emeraldPrimary.withValues(alpha: isDark ? 0.28 : 0.16),
          AppPalette.emeraldPrimary.withValues(alpha: 0.0),
        ],
      ).createShader(Rect.fromCircle(center: center, radius: outerRadius));
    canvas.drawCircle(center, outerRadius, auraPaint);

    // Outer rangefinder circle
    canvas.drawCircle(
      center,
      outerRadius * 0.92,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.4
        ..color = AppPalette.emeraldPrimary.withValues(alpha: 0.30),
    );

    // Precision corner viewfinder brackets
    final rect = Rect.fromCenter(
      center: center,
      width: size.width * 0.68,
      height: size.height * 0.68,
    );
    const len = 14.0;
    final bracketPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round
      ..color = AppPalette.emeraldBright;

    // TL
    canvas.drawLine(Offset(rect.left, rect.top + len), rect.topLeft, bracketPaint);
    canvas.drawLine(rect.topLeft, Offset(rect.left + len, rect.top), bracketPaint);
    // TR
    canvas.drawLine(Offset(rect.right - len, rect.top), rect.topRight, bracketPaint);
    canvas.drawLine(rect.topRight, Offset(rect.right, rect.top + len), bracketPaint);
    // BL
    canvas.drawLine(Offset(rect.left, rect.bottom - len), rect.bottomLeft, bracketPaint);
    canvas.drawLine(rect.bottomLeft, Offset(rect.left + len, rect.bottom), bracketPaint);
    // BR
    canvas.drawLine(Offset(rect.right - len, rect.bottom), rect.bottomRight, bracketPaint);
    canvas.drawLine(rect.bottomRight, Offset(rect.right, rect.bottom - len), bracketPaint);
  }

  @override
  bool shouldRepaint(covariant _ReticleHeroPainter oldDelegate) {
    return oldDelegate.isDark != isDark;
  }
}
