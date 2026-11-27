import 'package:material_ui/material_ui.dart';

class ModelInfoDialog extends StatefulWidget {
  const ModelInfoDialog({
    super.key,
    required this.isDemoMode,
    required this.modelName,
    required this.confThreshold,
    required this.iouThreshold,
    required this.onThresholdsChanged,
    required this.onToggleMode,
  });

  final bool isDemoMode;
  final String modelName;
  final double confThreshold;
  final double iouThreshold;
  final void Function(double conf, double iou) onThresholdsChanged;
  final VoidCallback onToggleMode;

  @override
  State<ModelInfoDialog> createState() => _ModelInfoDialogState();
}

class _ModelInfoDialogState extends State<ModelInfoDialog> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  late double _conf;
  late double _iou;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _conf = widget.confThreshold;
    _iou = widget.iouThreshold;
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
      backgroundColor: isDark ? const Color(0xFF142019) : Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 520, maxHeight: 620),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(22, 18, 14, 0),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: const Color(0xFF0F6848).withValues(alpha: 0.12),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(Icons.tune, color: Color(0xFF0F6848), size: 20),
                  ),
                  const SizedBox(width: 12),
                  Text(
                    'Vision AI Studio',
                    style: theme.textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.3,
                    ),
                  ),
                  const Spacer(),
                  IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
            ),
            TabBar(
              controller: _tabController,
              indicatorColor: const Color(0xFF0F6848),
              labelColor: const Color(0xFF0F6848),
              unselectedLabelColor: Colors.grey,
              labelStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13.5),
              tabs: const [
                Tab(text: 'Sensitivity & Engine'),
                Tab(text: 'YOLOv8 Training Guide'),
              ],
            ),
            Flexible(
              child: TabBarView(
                controller: _tabController,
                children: [
                  _buildSettingsTab(theme, isDark),
                  _buildGuideTab(theme, isDark),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSettingsTab(ThemeData theme, bool isDark) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: widget.isDemoMode
                  ? const Color(0xFFFFF8E1)
                  : (isDark ? const Color(0xFF193022) : const Color(0xFFE8F5E9)),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: widget.isDemoMode
                    ? const Color(0xFFFFB300)
                    : const Color(0xFF4CAF50).withValues(alpha: 0.4),
              ),
            ),
            child: Row(
              children: [
                Icon(
                  widget.isDemoMode ? Icons.auto_awesome : Icons.check_circle_rounded,
                  color: widget.isDemoMode ? const Color(0xFFE65100) : const Color(0xFF0F6848),
                  size: 28,
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.isDemoMode ? 'Demo / Simulation Mode' : 'Live YOLOv8n TFLite',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 14.5,
                          color: widget.isDemoMode
                              ? const Color(0xFF8D6E63)
                              : (isDark ? Colors.white : const Color(0xFF0F6848)),
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        widget.isDemoMode
                            ? 'Running fallback detection. Add custom .tflite weights to run real on-device model.'
                            : 'Running on-device inference directly via TensorFlow Lite.',
                        style: theme.textTheme.bodySmall?.copyWith(fontSize: 12),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          FilledButton.tonalIcon(
            onPressed: () {
              Navigator.of(context).pop();
              widget.onToggleMode();
            },
            icon: Icon(widget.isDemoMode ? Icons.sync : Icons.swap_horiz, size: 18),
            label: Text(widget.isDemoMode ? 'Check Assets / Reload Model' : 'Switch to Demo Engine'),
            style: FilledButton.styleFrom(
              padding: const EdgeInsets.symmetric(vertical: 12),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          const Divider(height: 32),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Confidence Threshold',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                decoration: BoxDecoration(
                  color: const Color(0xFF0F6848).withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  '${(_conf * 100).toStringAsFixed(0)}%',
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF0F6848),
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
          Slider(
            value: _conf,
            min: 0.05,
            max: 0.95,
            activeColor: const Color(0xFF0F6848),
            onChanged: (val) {
              setState(() => _conf = val);
              widget.onThresholdsChanged(_conf, _iou);
            },
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'IoU (NMS) Overlap Threshold',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                decoration: BoxDecoration(
                  color: const Color(0xFF0F6848).withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  '${(_iou * 100).toStringAsFixed(0)}%',
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF0F6848),
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
          Slider(
            value: _iou,
            min: 0.10,
            max: 0.90,
            activeColor: const Color(0xFF0F6848),
            onChanged: (val) {
              setState(() => _iou = val);
              widget.onThresholdsChanged(_conf, _iou);
            },
          ),
          const SizedBox(height: 8),
          Text(
            'Adjusting confidence alters sensitivity to small faint foliar lesions. IoU controls suppression of duplicate overlapping boxes.',
            style: theme.textTheme.bodySmall?.copyWith(color: Colors.grey[600], fontSize: 11.5),
          ),
        ],
      ),
    );
  }

  Widget _buildGuideTab(ThemeData theme, bool isDark) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Deploying Trained YOLOv8n',
            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
          ),
          const SizedBox(height: 12),
          _buildStep('1', 'Train on sugarcane leaf dataset:', 'yolo detect train data=sugarcane.yaml model=yolov8n.pt epochs=100 imgsz=640'),
          const SizedBox(height: 12),
          _buildStep('2', 'Export with NMS enabled (Recommended):', 'yolo export model=best.pt format=tflite imgsz=640 nms=True'),
          const SizedBox(height: 12),
          _buildStep('3', 'Place into mobile assets:', 'assets/models/rssi_yolov8n.tflite\nassets/models/labels.txt'),
        ],
      ),
    );
  }

  Widget _buildStep(String number, String title, String code) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            CircleAvatar(
              radius: 10,
              backgroundColor: const Color(0xFF0F6848),
              child: Text(number, style: const TextStyle(fontSize: 11, color: Colors.white, fontWeight: FontWeight.bold)),
            ),
            const SizedBox(width: 8),
            Text(title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
          ],
        ),
        const SizedBox(height: 6),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0xFF1E2822),
            borderRadius: BorderRadius.circular(10),
          ),
          child: SelectableText(
            code,
            style: const TextStyle(
              color: Color(0xFF34D399),
              fontFamily: 'monospace',
              fontSize: 11.5,
              height: 1.4,
            ),
          ),
        ),
      ],
    );
  }
}
