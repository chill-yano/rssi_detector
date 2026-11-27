import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:image_picker/image_picker.dart';

import '../models/rssi_assessment.dart';
import '../models/scan_record.dart';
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

  RssiDetector? _detector;
  bool _isDemoMode = false;
  bool _loadingModel = true;
  bool _detecting = false;
  String? _statusBanner;

  Uint8List? _imageBytes;
  String? _sourceLabel;
  DetectionResult? _result;
  RssiAssessment? _assessment;

  double _confThreshold = 0.25;
  double _iouThreshold = 0.45;
  bool _showBoxes = true;
  bool _showLabels = true;
  int? _selectedDetectionIndex;

  final List<ScanRecord> _history = [];
  bool _hideBanner = false;

  @override
  void initState() {
    super.initState();
    _initDetector();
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
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _detector?.dispose();
        _detector = SimulatedYoloDetector();
        _isDemoMode = true;
        _statusBanner = 'Running in Demo Mode: $e';
        _loadingModel = false;
      });
    }
  }

  @override
  void dispose() {
    _detector?.dispose();
    super.dispose();
  }

  Future<void> _pick(ImageSource source) async {
    final xfile = await _picker.pickImage(
      source: source,
      imageQuality: 92,
    );
    if (xfile == null) return;

    final bytes = await xfile.readAsBytes();
    final label = source == ImageSource.camera ? 'Camera Scan' : 'Imported Photo';
    await _runInference(bytes, label);
  }

  void _loadSample({required bool infected}) {
    final bytes = SampleLeafGenerator.createSugarcaneLeafImage(infected: infected);
    final label = infected ? 'Sample: RSSI Leaf' : 'Sample: Healthy Leaf';
    _runInference(bytes, label);
  }

  Future<void> _runInference(Uint8List bytes, String label) async {
    if (_detector == null) return;

    setState(() {
      _imageBytes = bytes;
      _sourceLabel = label;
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

      final assessment = RssiAssessment.fromDetections(
        result.detections,
        imageWidth: result.imageWidth,
        imageHeight: result.imageHeight,
      );

      if (!mounted) return;
      setState(() {
        _result = result;
        _assessment = assessment;
        _detecting = false;
        _history.add(ScanRecord(
          timestamp: DateTime.now(),
          imageBytes: bytes,
          result: result,
          assessment: assessment,
          sourceLabel: label,
        ));
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _detecting = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Detection failed: $e'),
          backgroundColor: Colors.red[700],
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  void _reapplyThresholds() async {
    if (_imageBytes == null || _detector == null) return;
    try {
      final result = await _detector!.detect(
        _imageBytes!,
        confThreshold: _confThreshold,
        iouThreshold: _iouThreshold,
      );
      final assessment = RssiAssessment.fromDetections(
        result.detections,
        imageWidth: result.imageWidth,
        imageHeight: result.imageHeight,
      );
      if (!mounted) return;
      setState(() {
        _result = result;
        _assessment = assessment;
      });
    } catch (_) {}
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
        scanTitle: _sourceLabel,
      ),
    );
  }

  void _showModelDialog() {
    showDialog(
      context: context,
      builder: (ctx) => ModelInfoDialog(
        isDemoMode: _isDemoMode,
        modelName: _detector?.modelName ?? 'Loading...',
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
          setState(() {
            _imageBytes = record.imageBytes;
            _result = record.result;
            _assessment = record.assessment;
            _sourceLabel = record.sourceLabel;
            _selectedDetectionIndex = null;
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
    final detections = _result?.detections ?? const <Detection>[];

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        leading: Padding(
          padding: const EdgeInsets.only(left: 16),
          child: Container(
            decoration: const BoxDecoration(
              color: Color(0xFF0F6848),
              shape: BoxShape.circle,
            ),
            child: const Icon(Icons.eco, color: Colors.white, size: 20),
          ),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'RSSI Leaf Scanner',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18, letterSpacing: -0.3),
            ),
            Row(
              children: [
                Container(
                  width: 6,
                  height: 6,
                  decoration: BoxDecoration(
                    color: _isDemoMode ? const Color(0xFFFFB300) : const Color(0xFF00C853),
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 5),
                Text(
                  _isDemoMode ? 'Demo Simulation Mode' : 'YOLOv8n TFLite On-Device',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: isDark ? Colors.grey[400] : Colors.grey[600],
                  ),
                ),
              ],
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Sample Leaves',
            icon: const Icon(Icons.science_outlined),
            onPressed: () => _showSampleMenu(context),
          ),
          IconButton(
            tooltip: 'Scan History',
            icon: Badge(
              isLabelVisible: _history.isNotEmpty,
              backgroundColor: const Color(0xFF0F6848),
              label: Text('${_history.length}', style: const TextStyle(fontWeight: FontWeight.bold)),
              child: const Icon(Icons.history_rounded),
            ),
            onPressed: _showHistoryDialog,
          ),
          IconButton(
            tooltip: 'Engine & Thresholds',
            icon: const Icon(Icons.tune_rounded),
            onPressed: _showModelDialog,
          ),
          const SizedBox(width: 6),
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
      margin: const EdgeInsets.fromLTRB(16, 6, 16, 8),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF2E2211) : const Color(0xFFFFF9E6),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: const Color(0xFFFFB300).withValues(alpha: isDark ? 0.4 : 0.6),
        ),
      ),
      child: Row(
        children: [
          const Icon(Icons.info_outline, size: 18, color: Color(0xFFF57F17)),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              _statusBanner ?? 'Demo Mode: Running simulated inference. Deploy custom .tflite weights for real AI.',
              style: TextStyle(
                fontSize: 12,
                color: isDark ? const Color(0xFFFFE082) : const Color(0xFF5D4037),
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
          TextButton(
            onPressed: _showModelDialog,
            style: TextButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              minimumSize: Size.zero,
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
            child: const Text('Setup', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
          ),
          const SizedBox(width: 4),
          InkWell(
            onTap: () => setState(() => _hideBanner = true),
            borderRadius: BorderRadius.circular(12),
            child: const Padding(
              padding: EdgeInsets.all(4),
              child: Icon(Icons.close, size: 16, color: Colors.grey),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildModernEmptyState(ThemeData theme, bool isDark) {
    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
      child: Column(
        children: [
          const SizedBox(height: 10),

          // High-tech Reticle Viewfinder Hero Graphic
          Center(
            child: Container(
              width: 140,
              height: 140,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [
                    const Color(0xFF0F6848).withValues(alpha: 0.16),
                    const Color(0xFF0F6848).withValues(alpha: 0.02),
                  ],
                ),
              ),
              child: Stack(
                alignment: Alignment.center,
                children: [
                  // Outer dashed circle
                  Container(
                    width: 130,
                    height: 130,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: const Color(0xFF0F6848).withValues(alpha: 0.35),
                        width: 2,
                      ),
                    ),
                  ),
                  // Reticle crosshair brackets
                  Container(
                    width: 90,
                    height: 90,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: const Color(0xFF00C853).withValues(alpha: 0.6),
                        width: 2.5,
                      ),
                    ),
                  ),
                  // Center leaf icon
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: const BoxDecoration(
                      color: Color(0xFF0F6848),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.document_scanner_outlined,
                      size: 32,
                      color: Colors.white,
                    ),
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 20),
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
            'Point camera or import a high-res photo to scan for Red Stripe / Ring Spot Infection (RSSI) using YOLOv8n edge intelligence.',
            style: TextStyle(
              fontSize: 13,
              height: 1.4,
              color: isDark ? Colors.grey[400] : Colors.grey[600],
            ),
            textAlign: TextAlign.center,
          ),

          const SizedBox(height: 24),

          // Action cards grid (Camera vs Gallery)
          Row(
            children: [
              Expanded(
                child: _buildActionCard(
                  title: 'Camera Scan',
                  subtitle: 'Take live field photo',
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
                  subtitle: 'From phone gallery',
                  icon: Icons.photo_library_outlined,
                  isPrimary: false,
                  isDark: isDark,
                  onTap: () => _pick(ImageSource.gallery),
                ),
              ),
            ],
          ),

          const SizedBox(height: 18),

          // Quick Test Presets Strip
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: isDark ? const Color(0xFF142019) : Colors.white,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                color: isDark ? const Color(0xFF22352A) : const Color(0xFFE2EBE5),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.science_outlined, size: 18, color: Color(0xFF0F6848)),
                    const SizedBox(width: 8),
                    const Text(
                      'Instant Test on Sample Leaves',
                      style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _loadSample(infected: true),
                        icon: const Icon(Icons.coronavirus_outlined, size: 16, color: Colors.redAccent),
                        label: const Text('Infected Leaf'),
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          side: BorderSide(color: Colors.redAccent.withValues(alpha: 0.5)),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _loadSample(infected: false),
                        icon: const Icon(Icons.eco_outlined, size: 16, color: Color(0xFF00C853)),
                        label: const Text('Healthy Leaf'),
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          side: BorderSide(color: const Color(0xFF00C853).withValues(alpha: 0.5)),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Pro-tip card
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: isDark ? const Color(0xFF132219) : const Color(0xFFF0F7F2),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Row(
              children: [
                const Icon(Icons.tips_and_updates_outlined, color: Color(0xFF0F6848), size: 22),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Field Tip: Align sugarcane leaf vertically, avoid shadows, and photograph lesions at a distance of 15–20 cm.',
                    style: TextStyle(
                      fontSize: 12,
                      color: isDark ? Colors.grey[300] : const Color(0xFF1E3A2A),
                      height: 1.35,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
        ],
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
        borderRadius: BorderRadius.circular(18),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            gradient: isPrimary
                ? const LinearGradient(
                    colors: [Color(0xFF0F6848), Color(0xFF0B4E36)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  )
                : null,
            color: !isPrimary ? (isDark ? const Color(0xFF16241C) : Colors.white) : null,
            borderRadius: BorderRadius.circular(18),
            border: !isPrimary
                ? Border.all(color: isDark ? const Color(0xFF22352A) : const Color(0xFFE2EBE5))
                : null,
            boxShadow: [
              if (isPrimary)
                BoxShadow(
                  color: const Color(0xFF0F6848).withValues(alpha: 0.25),
                  blurRadius: 14,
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
                      ? Colors.white.withValues(alpha: 0.2)
                      : const Color(0xFF0F6848).withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(
                  icon,
                  color: isPrimary ? Colors.white : const Color(0xFF0F6848),
                  size: 22,
                ),
              ),
              const SizedBox(height: 14),
              Text(
                title,
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 15,
                  color: isPrimary ? Colors.white : (isDark ? Colors.white : const Color(0xFF1A202C)),
                ),
              ),
              const SizedBox(height: 2),
              Text(
                subtitle,
                style: TextStyle(
                  fontSize: 11.5,
                  color: isPrimary
                      ? Colors.white.withValues(alpha: 0.8)
                      : (isDark ? Colors.grey[400] : Colors.grey[600]),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildScannerViewport(List<Detection> detections, ThemeData theme, bool isDark) {
    final imageWidth = _result?.imageWidth ?? 640;
    final imageHeight = _result?.imageHeight ?? 640;

    return Container(
      color: const Color(0xFF070E0A), // Deep obsidian background for cinematic leaf viewing
      child: Stack(
        children: [
          // Zoomable / Pannable interactive leaf canvas
          Positioned.fill(
            child: InteractiveViewer(
              minScale: 0.8,
              maxScale: 5.0,
              child: Center(
                child: AspectRatio(
                  aspectRatio: imageWidth / imageHeight,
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
                            selectedIndex: _selectedDetectionIndex,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),

          // Top Floating HUD Control Bar
          Positioned(
            top: 14,
            left: 14,
            right: 14,
            child: Row(
              children: [
                if (_assessment != null)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                    decoration: BoxDecoration(
                      color: const Color(0xDD0D1611),
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(
                        color: _assessment!.severity.color,
                        width: 1.5,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.4),
                          blurRadius: 8,
                        ),
                      ],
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
                        const SizedBox(width: 8),
                        Text(
                          '${_assessment!.severity.label} (${detections.length})',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            letterSpacing: 0.2,
                          ),
                        ),
                      ],
                    ),
                  ),
                const Spacer(),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                  decoration: BoxDecoration(
                    color: const Color(0xDD0D1611),
                    borderRadius: BorderRadius.circular(24),
                    border: Border.all(color: Colors.white24, width: 1),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        icon: Icon(
                          _showBoxes ? Icons.crop_free : Icons.crop_free_outlined,
                          color: _showBoxes ? const Color(0xFF00E676) : Colors.white60,
                          size: 19,
                        ),
                        tooltip: 'Toggle Bounding Boxes',
                        onPressed: () => setState(() => _showBoxes = !_showBoxes),
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        icon: Icon(
                          _showLabels ? Icons.label : Icons.label_outline,
                          color: _showLabels ? const Color(0xFF00E676) : Colors.white60,
                          size: 19,
                        ),
                        tooltip: 'Toggle Confidence Badges',
                        onPressed: () => setState(() => _showLabels = !_showLabels),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // Bottom Glass Diagnosis Peek Card
          if (_assessment != null)
            Positioned(
              left: 14,
              right: 14,
              bottom: 14,
              child: Material(
                color: Colors.transparent,
                child: InkWell(
                  onTap: _showDiagnosis,
                  borderRadius: BorderRadius.circular(20),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                    decoration: BoxDecoration(
                      color: const Color(0xEE121E17),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: _assessment!.severity.color.withValues(alpha: 0.7),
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
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: _assessment!.severity.color.withValues(alpha: 0.2),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            _assessment!.severity == SeverityLevel.healthy
                                ? Icons.verified
                                : Icons.warning_amber_rounded,
                            color: _assessment!.severity.color,
                            size: 24,
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Row(
                                children: [
                                  Text(
                                    _assessment!.severity.label,
                                    style: TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 14.5,
                                      color: _assessment!.severity.color,
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                                    decoration: BoxDecoration(
                                      color: Colors.white.withValues(alpha: 0.15),
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Text(
                                      '${detections.length} spots',
                                      style: const TextStyle(fontSize: 10, color: Colors.white),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 2),
                              Text(
                                detections.isEmpty
                                    ? 'Clear foliar tissue • Tap for full clinical advice'
                                    : 'Peak ${(detections.first.confidence * 100).toStringAsFixed(1)}% conf • Tap for treatment guidance',
                                style: const TextStyle(fontSize: 11.5, color: Colors.white70),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.all(6),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.12),
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(Icons.keyboard_arrow_up, color: Colors.white, size: 20),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),

          // Inference loading shroud
          if (_detecting)
            Positioned.fill(
              child: Container(
                color: Colors.black.withValues(alpha: 0.65),
                child: const Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      CircularProgressIndicator(color: Color(0xFF00E676), strokeWidth: 3),
                      SizedBox(height: 18),
                      Text(
                        'Analyzing Sugarcane Leaf with YOLOv8n…',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.2,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildBottomActionBar(ThemeData theme, bool isDark) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF0C140F) : Colors.white,
        border: Border(
          top: BorderSide(
            color: isDark ? const Color(0xFF1E2E23) : const Color(0xFFE5EDE7),
          ),
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: FilledButton.icon(
              onPressed: _loadingModel || _detecting ? null : () => _pick(ImageSource.camera),
              icon: const Icon(Icons.camera_alt_outlined, size: 20),
              label: const Text('Camera'),
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF0F6848),
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: FilledButton.tonalIcon(
              onPressed: _loadingModel || _detecting ? null : () => _pick(ImageSource.gallery),
              icon: const Icon(Icons.photo_library_outlined, size: 20),
              label: const Text('Gallery'),
              style: FilledButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
          ),
          if (_imageBytes != null) ...[
            const SizedBox(width: 10),
            IconButton.filledTonal(
              tooltip: 'Clear / Scan Another',
              onPressed: () {
                setState(() {
                  _imageBytes = null;
                  _result = null;
                  _assessment = null;
                  _sourceLabel = null;
                });
              },
              icon: const Icon(Icons.refresh),
              style: IconButton.styleFrom(
                padding: const EdgeInsets.all(14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
          ],
        ],
      ),
    );
  }

  void _showSampleMenu(BuildContext context) {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Instant Test on Sugarcane Leaf Samples',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
              ),
              const SizedBox(height: 14),
              ListTile(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                leading: Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: Colors.redAccent.withValues(alpha: 0.12),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(Icons.coronavirus_outlined, color: Colors.redAccent),
                ),
                title: const Text('Infected Sugarcane Leaf', style: TextStyle(fontWeight: FontWeight.bold)),
                subtitle: const Text('Simulates active Red Stripe & Ring Spot foliar lesions'),
                onTap: () {
                  Navigator.pop(ctx);
                  _loadSample(infected: true);
                },
              ),
              const SizedBox(height: 6),
              ListTile(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                leading: Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: const Color(0xFF00C853).withValues(alpha: 0.12),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(Icons.eco_outlined, color: Color(0xFF00C853)),
                ),
                title: const Text('Healthy Sugarcane Leaf', style: TextStyle(fontWeight: FontWeight.bold)),
                subtitle: const Text('Clean sugarcane leaf blade with zero foliar lesions'),
                onTap: () {
                  Navigator.pop(ctx);
                  _loadSample(infected: false);
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}
