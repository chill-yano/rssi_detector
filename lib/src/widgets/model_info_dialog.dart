import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import '../theme/app_theme.dart';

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

class _ModelInfoDialogState extends State<ModelInfoDialog>
    with SingleTickerProviderStateMixin {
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

  void _applyPreset(double conf, double iou) {
    setState(() {
      _conf = conf;
      _iou = iou;
    });
    widget.onThresholdsChanged(_conf, _iou);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    final viewSize = MediaQuery.sizeOf(context);
    final compact = viewSize.width < 390;

    return Dialog(
      insetPadding: EdgeInsets.symmetric(
        horizontal: compact ? 12 : 16,
        vertical: 18,
      ),
      backgroundColor: isDark ? AppPalette.darkSurface : Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: 500,
          maxHeight: viewSize.height * 0.86,
        ),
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
                      color: AppPalette.emeraldPrimary.withValues(alpha: 0.14),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.tune_rounded,
                      color: AppPalette.emeraldPrimary,
                      size: 20,
                    ),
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
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
            ),
            TabBar(
              controller: _tabController,
              indicatorColor: AppPalette.emeraldPrimary,
              labelColor: isDark ? AppPalette.emeraldBright : AppPalette.emeraldPrimary,
              unselectedLabelColor: Colors.grey,
              labelStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
              tabs: const [
                Tab(text: 'Engine & Calibration'),
                Tab(text: 'YOLOv8 Export Guide'),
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
                  ? (isDark ? const Color(0xFF2B2112) : const Color(0xFFFFFBEB))
                  : (isDark ? const Color(0xFF132A1E) : const Color(0xFFECFDF5)),
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                color: widget.isDemoMode
                    ? const Color(0xFFF59E0B).withValues(alpha: 0.5)
                    : AppPalette.emeraldBright.withValues(alpha: 0.45),
              ),
            ),
            child: Row(
              children: [
                Icon(
                  widget.isDemoMode ? Icons.auto_awesome_rounded : Icons.memory_rounded,
                  color: widget.isDemoMode
                      ? const Color(0xFFD97706)
                      : AppPalette.emeraldPrimary,
                  size: 28,
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.modelName,
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 14,
                          color: widget.isDemoMode
                              ? (isDark ? const Color(0xFFFCD34D) : const Color(0xFF92400E))
                              : (isDark ? Colors.white : AppPalette.emeraldPrimary),
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        widget.isDemoMode
                            ? 'Connected-component chromatic lesion detector + real NMS active. Add rssi_yolov8n.tflite for neural inference.'
                            : 'Hardware-accelerated 640x640 letterbox tensor pipeline active via TensorFlow Lite.',
                        style: theme.textTheme.bodySmall?.copyWith(fontSize: 11.8, height: 1.35),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          FilledButton.tonalIcon(
            onPressed: () {
              Navigator.of(context).pop();
              widget.onToggleMode();
            },
            icon: Icon(
              widget.isDemoMode ? Icons.refresh_rounded : Icons.swap_horiz_rounded,
              size: 18,
            ),
            label: Text(
              widget.isDemoMode
                  ? 'Reload / Probe TFLite Weights'
                  : 'Switch to Spatial CV Simulation',
            ),
            style: FilledButton.styleFrom(
              padding: const EdgeInsets.symmetric(vertical: 12),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
          ),
          const Divider(height: 30),
          const Text(
            'Quick Field Calibration Presets',
            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: _PresetButton(
                  label: 'High Recall',
                  sub: '18% / 55%',
                  active: (_conf - 0.18).abs() < 0.02 && (_iou - 0.55).abs() < 0.03,
                  onTap: () => _applyPreset(0.18, 0.55),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _PresetButton(
                  label: 'Balanced',
                  sub: '25% / 45%',
                  active: (_conf - 0.25).abs() < 0.02 && (_iou - 0.45).abs() < 0.03,
                  onTap: () => _applyPreset(0.25, 0.45),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _PresetButton(
                  label: 'Strict',
                  sub: '50% / 35%',
                  active: (_conf - 0.50).abs() < 0.02 && (_iou - 0.35).abs() < 0.03,
                  onTap: () => _applyPreset(0.50, 0.35),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          _buildSliderHeader('Confidence Threshold', '${(_conf * 100).toStringAsFixed(0)}%'),
          Slider(
            value: _conf,
            min: 0.05,
            max: 0.95,
            onChanged: (val) {
              setState(() => _conf = val);
              widget.onThresholdsChanged(_conf, _iou);
            },
          ),
          const SizedBox(height: 8),
          _buildSliderHeader('NMS IoU Overlap Threshold', '${(_iou * 100).toStringAsFixed(0)}%'),
          Slider(
            value: _iou,
            min: 0.10,
            max: 0.90,
            onChanged: (val) {
              setState(() => _iou = val);
              widget.onThresholdsChanged(_conf, _iou);
            },
          ),
          const SizedBox(height: 6),
          Text(
            'Tip: Threshold updates re-filter cached candidate proposals instantaneously without re-decoding the image.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: isDark ? AppPalette.darkMuted : AppPalette.lightMuted,
              fontSize: 11.5,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSliderHeader(String title, String valueLabel) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          title,
          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
          decoration: BoxDecoration(
            color: AppPalette.emeraldPrimary.withValues(alpha: 0.14),
            borderRadius: BorderRadius.circular(20),
          ),
          child: Text(
            valueLabel,
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              color: AppPalette.emeraldPrimary,
              fontSize: 12.5,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildGuideTab(ThemeData theme, bool isDark) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Train & Deploy Custom YOLOv8n Weights',
            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
          ),
          const SizedBox(height: 12),
          _buildStep(
            '1',
            'Train YOLOv8n on annotated sugarcane RSSI leaves:',
            'yolo detect train data=sugarcane_rssi.yaml model=yolov8n.pt epochs=100 imgsz=640',
          ),
          const SizedBox(height: 12),
          _buildStep(
            '2',
            'Export weights to TensorFlow Lite (with or without NMS):',
            'yolo export model=runs/detect/train/weights/best.pt format=tflite imgsz=640 nms=True',
          ),
          const SizedBox(height: 12),
          _buildStep(
            '3',
            'Copy model & class labels into Flutter assets:',
            'assets/models/rssi_yolov8n.tflite\nassets/models/labels.txt',
          ),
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
              backgroundColor: AppPalette.emeraldPrimary,
              child: Text(
                number,
                style: const TextStyle(
                  fontSize: 11,
                  color: Colors.white,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                title,
                style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.8),
              ),
            ),
            IconButton(
              visualDensity: VisualDensity.compact,
              tooltip: 'Copy command',
              icon: const Icon(Icons.copy_rounded, size: 15),
              onPressed: () {
                Clipboard.setData(ClipboardData(text: code));
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Command copied to clipboard.')),
                );
              },
            ),
          ],
        ),
        const SizedBox(height: 4),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0xFF0E1913),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: const Color(0xFF21382B)),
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

class _PresetButton extends StatelessWidget {
  const _PresetButton({
    required this.label,
    required this.sub,
    required this.active,
    required this.onTap,
  });

  final String label;
  final String sub;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 6),
        decoration: BoxDecoration(
          color: active
              ? AppPalette.emeraldPrimary
              : AppPalette.emeraldPrimary.withValues(alpha: 0.08),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: active
                ? AppPalette.emeraldPrimary
                : AppPalette.emeraldPrimary.withValues(alpha: 0.25),
          ),
        ),
        child: Column(
          children: [
            Text(
              label,
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 12,
                color: active ? Colors.white : null,
              ),
            ),
            Text(
              sub,
              style: TextStyle(
                fontSize: 10,
                color: active ? Colors.white70 : Colors.grey,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
