import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../yolo/yolo_types.dart';

class DetectionsPainter extends CustomPainter {
  DetectionsPainter({
    required this.detections,
    required this.imageWidth,
    required this.imageHeight,
    this.showBoxes = true,
    this.showLabels = true,
    this.spotlightMode = false,
    this.selectedIndex,
  });

  final List<Detection> detections;
  final int imageWidth;
  final int imageHeight;
  final bool showBoxes;
  final bool showLabels;
  final bool spotlightMode;
  final int? selectedIndex;

  /// Maps a tap position inside the painted canvas back to the matching
  /// [detections] index (preferring tighter boxes when nested).
  static int? hitTestDetection({
    required Offset localPosition,
    required Size canvasSize,
    required List<Detection> detections,
    required int imageWidth,
    required int imageHeight,
    double hitSlop = 10.0,
  }) {
    if (imageWidth <= 0 || imageHeight <= 0 || detections.isEmpty) {
      return null;
    }

    final scale = math.min(
      canvasSize.width / imageWidth,
      canvasSize.height / imageHeight,
    );
    final drawnW = imageWidth * scale;
    final drawnH = imageHeight * scale;
    final dx = (canvasSize.width - drawnW) * 0.5;
    final dy = (canvasSize.height - drawnH) * 0.5;

    int? bestIdx;
    double bestArea = double.infinity;

    for (int i = 0; i < detections.length; i++) {
      final d = detections[i];
      final mapped = Rect.fromLTRB(
        dx + d.box.left * scale,
        dy + d.box.top * scale,
        dx + d.box.right * scale,
        dy + d.box.bottom * scale,
      );
      final padded = mapped.inflate(hitSlop);
      if (padded.contains(localPosition)) {
        final area = mapped.width * mapped.height;
        if (area < bestArea) {
          bestArea = area;
          bestIdx = i;
        }
      }
    }

    return bestIdx;
  }

  static Color colorForDetection(Detection d, {required bool isSelected}) {
    if (isSelected) return const Color(0xFFFFD600); // Precision Gold
    if (d.confidence >= 0.86) return const Color(0xFFFF3B30); // Crimson Alert
    if (d.confidence >= 0.68) return const Color(0xFFFF9500); // Amber Warning
    return const Color(0xFF10B981); // Emerald Low-Conf
  }

  @override
  void paint(Canvas canvas, Size size) {
    if (imageWidth <= 0 || imageHeight <= 0 || detections.isEmpty) {
      return;
    }

    final scale = math.min(size.width / imageWidth, size.height / imageHeight);
    final drawnW = imageWidth * scale;
    final drawnH = imageHeight * scale;
    final dx = (size.width - drawnW) * 0.5;
    final dy = (size.height - drawnH) * 0.5;

    final mappedRects = List<Rect>.generate(detections.length, (i) {
      final b = detections[i].box;
      return Rect.fromLTRB(
        dx + b.left * scale,
        dy + b.top * scale,
        dx + b.right * scale,
        dy + b.bottom * scale,
      );
    }, growable: false);

    // Optional Spotlight / Lesion Isolation Mask: dims surrounding lamina
    // while keeping detected lesions bright with a soft thermal halo.
    if (spotlightMode) {
      final imageBounds = Rect.fromLTWH(dx, dy, drawnW, drawnH);
      final maskPath = Path()..addRect(imageBounds);
      final cutouts = Path();

      for (int i = 0; i < mappedRects.length; i++) {
        if (selectedIndex != null && selectedIndex != i) continue;
        cutouts.addRRect(
          RRect.fromRectAndRadius(
            mappedRects[i].inflate(6.0),
            const Radius.circular(12),
          ),
        );
      }

      final dimmedRegion = Path.combine(PathOperation.difference, maskPath, cutouts);
      canvas.drawPath(
        dimmedRegion,
        Paint()..color = const Color(0xB3050B08),
      );
    }

    // Draw unselected boxes first so selected lesion always renders cleanly on top
    for (int pass = 0; pass < 2; pass++) {
      for (int i = 0; i < detections.length; i++) {
        final isSelected = selectedIndex == i;
        if ((pass == 0 && isSelected) || (pass == 1 && !isSelected)) {
          continue;
        }
        _paintSingleDetection(
          canvas,
          size: size,
          index: i,
          detection: detections[i],
          mapped: mappedRects[i],
          isSelected: isSelected,
        );
      }
    }
  }

  void _paintSingleDetection(
    Canvas canvas, {
    required Size size,
    required int index,
    required Detection detection,
    required Rect mapped,
    required bool isSelected,
  }) {
    final accentColor = colorForDetection(detection, isSelected: isSelected);

    if (showBoxes) {
      // 1. Soft radial / translucent interior tint
      final fillPaint = Paint()
        ..style = PaintingStyle.fill
        ..color = accentColor.withValues(alpha: isSelected ? 0.24 : 0.10);
      canvas.drawRRect(
        RRect.fromRectAndRadius(mapped, const Radius.circular(8)),
        fillPaint,
      );

      // 2. Outer selection pulse halo
      if (isSelected) {
        final glowPaint = Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 5.0
          ..color = accentColor.withValues(alpha: 0.28);
        canvas.drawRRect(
          RRect.fromRectAndRadius(mapped.inflate(3.0), const Radius.circular(10)),
          glowPaint,
        );
      }

      // 3. Crisp perimeter hairline
      final borderPaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = isSelected ? 2.2 : 1.3
        ..color = accentColor.withValues(alpha: isSelected ? 0.96 : 0.62);
      canvas.drawRRect(
        RRect.fromRectAndRadius(mapped, const Radius.circular(8)),
        borderPaint,
      );

      // 4. Precision corner reticle brackets
      final cornerLen = math.min(16.0, math.min(mapped.width, mapped.height) * 0.34);
      final cornerPaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = isSelected ? 4.0 : 2.8
        ..strokeCap = StrokeCap.round
        ..color = accentColor;

      // Top-Left
      canvas.drawLine(
        Offset(mapped.left, mapped.top + cornerLen),
        Offset(mapped.left, mapped.top),
        cornerPaint,
      );
      canvas.drawLine(
        Offset(mapped.left, mapped.top),
        Offset(mapped.left + cornerLen, mapped.top),
        cornerPaint,
      );

      // Top-Right
      canvas.drawLine(
        Offset(mapped.right - cornerLen, mapped.top),
        Offset(mapped.right, mapped.top),
        cornerPaint,
      );
      canvas.drawLine(
        Offset(mapped.right, mapped.top),
        Offset(mapped.right, mapped.top + cornerLen),
        cornerPaint,
      );

      // Bottom-Left
      canvas.drawLine(
        Offset(mapped.left, mapped.bottom - cornerLen),
        Offset(mapped.left, mapped.bottom),
        cornerPaint,
      );
      canvas.drawLine(
        Offset(mapped.left, mapped.bottom),
        Offset(mapped.left + cornerLen, mapped.bottom),
        cornerPaint,
      );

      // Bottom-Right
      canvas.drawLine(
        Offset(mapped.right - cornerLen, mapped.bottom),
        Offset(mapped.right, mapped.bottom),
        cornerPaint,
      );
      canvas.drawLine(
        Offset(mapped.right, mapped.bottom),
        Offset(mapped.right, mapped.bottom - cornerLen),
        cornerPaint,
      );

      // 5. Center target crosshair on selected lesion
      if (isSelected && mapped.width > 20 && mapped.height > 20) {
        final c = mapped.center;
        final crossPaint = Paint()
          ..strokeWidth = 1.4
          ..color = accentColor.withValues(alpha: 0.85);
        canvas.drawLine(Offset(c.dx - 5, c.dy), Offset(c.dx + 5, c.dy), crossPaint);
        canvas.drawLine(Offset(c.dx, c.dy - 5), Offset(c.dx, c.dy + 5), crossPaint);
      }
    }

    if (showLabels || isSelected) {
      final morph = detection.morphotype.shortLabel.toUpperCase();
      final confPct = (detection.confidence * 100).toStringAsFixed(0);
      final labelText = '#${index + 1} $morph $confPct%';
      _drawEdgeSafeBadge(canvas, size, mapped, labelText, accentColor, isSelected);
    }
  }

  void _drawEdgeSafeBadge(
    Canvas canvas,
    Size canvasSize,
    Rect box,
    String text,
    Color accentColor,
    bool isSelected,
  ) {
    final textPainter = TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(
          color: isSelected ? const Color(0xFF0A110D) : Colors.white,
          fontSize: 10.8,
          fontWeight: FontWeight.w800,
          letterSpacing: 0.3,
        ),
      ),
      textDirection: TextDirection.ltr,
      maxLines: 1,
    )..layout(maxWidth: 220);

    const padH = 7.5;
    const padV = 3.5;
    const dotSize = 5.5;
    const dotSpacing = 5.0;

    final badgeW = textPainter.width + padH * 2 + (isSelected ? 0 : dotSize + dotSpacing);
    final badgeH = textPainter.height + padV * 2;

    final top = (box.top - badgeH - 4 >= 2)
        ? (box.top - badgeH - 4)
        : math.min(canvasSize.height - badgeH - 2, box.bottom + 4);
    final maxLeft = math.max(2.0, canvasSize.width - badgeW - 2.0);
    final left = box.left.clamp(2.0, maxLeft);

    final badgeRect = Rect.fromLTWH(left, top.clamp(2.0, math.max(2.0, canvasSize.height - badgeH - 2.0)), badgeW, badgeH);

    final bgPaint = Paint()
      ..color = isSelected ? accentColor : const Color(0xEB0E1712);
    final borderPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2
      ..color = isSelected ? Colors.white : accentColor;

    final rrect = RRect.fromRectAndRadius(badgeRect, const Radius.circular(18));
    canvas.drawRRect(rrect, bgPaint);
    canvas.drawRRect(rrect, borderPaint);

    if (!isSelected) {
      final dotCenter = Offset(
        badgeRect.left + padH + dotSize * 0.5,
        badgeRect.top + badgeH * 0.5,
      );
      canvas.drawCircle(dotCenter, dotSize * 0.5, Paint()..color = accentColor);
      textPainter.paint(
        canvas,
        Offset(badgeRect.left + padH + dotSize + dotSpacing, badgeRect.top + padV),
      );
    } else {
      textPainter.paint(
        canvas,
        Offset(badgeRect.left + padH, badgeRect.top + padV),
      );
    }
  }

  @override
  bool shouldRepaint(covariant DetectionsPainter oldDelegate) {
    return oldDelegate.detections != detections ||
        oldDelegate.imageWidth != imageWidth ||
        oldDelegate.imageHeight != imageHeight ||
        oldDelegate.showBoxes != showBoxes ||
        oldDelegate.showLabels != showLabels ||
        oldDelegate.spotlightMode != spotlightMode ||
        oldDelegate.selectedIndex != selectedIndex;
  }
}
