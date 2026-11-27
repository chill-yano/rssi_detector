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
    this.selectedIndex,
  });

  final List<Detection> detections;
  final int imageWidth;
  final int imageHeight;
  final bool showBoxes;
  final bool showLabels;
  final int? selectedIndex;

  @override
  void paint(Canvas canvas, Size size) {
    if (imageWidth <= 0 || imageHeight <= 0 || detections.isEmpty) {
      return;
    }

    final scale = math.min(size.width / imageWidth, size.height / imageHeight);
    final drawnW = imageWidth * scale;
    final drawnH = imageHeight * scale;
    final dx = (size.width - drawnW) / 2.0;
    final dy = (size.height - drawnH) / 2.0;

    for (int i = 0; i < detections.length; i++) {
      final d = detections[i];
      final isSelected = (selectedIndex == i);

      final mapped = Rect.fromLTRB(
        dx + d.box.left * scale,
        dy + d.box.top * scale,
        dx + d.box.right * scale,
        dy + d.box.bottom * scale,
      );

      final Color accentColor;
      if (isSelected) {
        accentColor = const Color(0xFFFFD600); // Bright Gold
      } else if (d.confidence >= 0.88) {
        accentColor = const Color(0xFFFF3B30); // Neon Coral Red
      } else if (d.confidence >= 0.70) {
        accentColor = const Color(0xFFFF9500); // Amber Orange
      } else {
        accentColor = const Color(0xFF34C759); // Emerald Green
      }

      if (showBoxes) {
        // 1. Subtle glowing soft fill inside bounding box
        final fillPaint = Paint()
          ..style = PaintingStyle.fill
          ..color = accentColor.withValues(alpha: isSelected ? 0.28 : 0.12);
        canvas.drawRRect(
          RRect.fromRectAndRadius(mapped, const Radius.circular(8)),
          fillPaint,
        );

        // 2. Translucent sleek perimeter stroke
        final borderPaint = Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = isSelected ? 2.5 : 1.5
          ..color = accentColor.withValues(alpha: isSelected ? 0.95 : 0.65);
        canvas.drawRRect(
          RRect.fromRectAndRadius(mapped, const Radius.circular(8)),
          borderPaint,
        );

        // 3. High-tech corner HUD brackets
        final cornerLen = math.min(16.0, math.min(mapped.width, mapped.height) * 0.32);
        final cornerPaint = Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = isSelected ? 4.5 : 3.0
          ..strokeCap = StrokeCap.round
          ..color = accentColor;

        // Top-Left corner
        canvas.drawLine(Offset(mapped.left, mapped.top + cornerLen), Offset(mapped.left, mapped.top), cornerPaint);
        canvas.drawLine(Offset(mapped.left, mapped.top), Offset(mapped.left + cornerLen, mapped.top), cornerPaint);

        // Top-Right corner
        canvas.drawLine(Offset(mapped.right - cornerLen, mapped.top), Offset(mapped.right, mapped.top), cornerPaint);
        canvas.drawLine(Offset(mapped.right, mapped.top), Offset(mapped.right, mapped.top + cornerLen), cornerPaint);

        // Bottom-Left corner
        canvas.drawLine(Offset(mapped.left, mapped.bottom - cornerLen), Offset(mapped.left, mapped.bottom), cornerPaint);
        canvas.drawLine(Offset(mapped.left, mapped.bottom), Offset(mapped.left + cornerLen, mapped.bottom), cornerPaint);

        // Bottom-Right corner
        canvas.drawLine(Offset(mapped.right - cornerLen, mapped.bottom), Offset(mapped.right, mapped.bottom), cornerPaint);
        canvas.drawLine(Offset(mapped.right, mapped.bottom), Offset(mapped.right, mapped.bottom - cornerLen), cornerPaint);
      }

      if (showLabels) {
        final labelText = '${d.label.toUpperCase()} ${(d.confidence * 100).toStringAsFixed(1)}%';
        _drawModernLabel(canvas, mapped, labelText, accentColor, isSelected);
      }
    }
  }

  void _drawModernLabel(Canvas canvas, Rect box, String text, Color accentColor, bool isSelected) {
    final textPainter = TextPainter(
      text: TextSpan(
        text: text,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 11.5,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.5,
        ),
      ),
      textDirection: TextDirection.ltr,
      maxLines: 1,
    )..layout(maxWidth: 240);

    const padH = 8.0;
    const padV = 4.0;
    const dotSize = 6.0;
    const dotSpacing = 6.0;

    final badgeW = textPainter.width + padH * 2 + dotSize + dotSpacing;
    final badgeH = textPainter.height + padV * 2;

    // Prefer positioning label right above the box; if clipped at top, place inside top edge
    final top = (box.top - badgeH - 3 >= 0) ? (box.top - badgeH - 3) : box.top + 3;
    final left = box.left.clamp(0.0, double.infinity);

    final badgeRect = Rect.fromLTWH(left, top, badgeW, badgeH);

    // Pill background: dark glass with accent border
    final bgPaint = Paint()..color = const Color(0xE6121814); // 90% opaque dark obsidian
    final borderPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2
      ..color = accentColor;

    final rrect = RRect.fromRectAndRadius(badgeRect, const Radius.circular(20));
    canvas.drawRRect(rrect, bgPaint);
    canvas.drawRRect(rrect, borderPaint);

    // Mini status indicator dot
    final dotCenter = Offset(badgeRect.left + padH + dotSize / 2, badgeRect.top + badgeH / 2);
    final dotPaint = Paint()..color = accentColor;
    canvas.drawCircle(dotCenter, dotSize / 2, dotPaint);

    // Text label
    final textOffset = Offset(badgeRect.left + padH + dotSize + dotSpacing, badgeRect.top + padV);
    textPainter.paint(canvas, textOffset);
  }

  @override
  bool shouldRepaint(covariant DetectionsPainter oldDelegate) {
    return oldDelegate.detections != detections ||
        oldDelegate.imageWidth != imageWidth ||
        oldDelegate.imageHeight != imageHeight ||
        oldDelegate.showBoxes != showBoxes ||
        oldDelegate.showLabels != showLabels ||
        oldDelegate.selectedIndex != selectedIndex;
  }
}
