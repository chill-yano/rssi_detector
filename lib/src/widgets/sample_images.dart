import 'dart:math' as math;
import 'dart:typed_data';
import 'package:image/image.dart' as img;

class SampleLeafGenerator {
  static Uint8List createSugarcaneLeafImage({required bool infected}) {
    const width = 640;
    const height = 640;
    final image = img.Image(width: width, height: height);

    // Fill background with soft neutral field blur
    img.fill(image, color: img.ColorRgb8(232, 238, 232));

    // Draw main leaf blade outline (angled sugarcane leaf)
    final leafGreenDark = img.ColorRgb8(46, 125, 50);
    final leafGreenMid = img.ColorRgb8(76, 175, 80);
    final leafGreenLight = img.ColorRgb8(129, 199, 132);
    final midribColor = img.ColorRgb8(200, 230, 201);

    // Draw realistic leaf blade across image
    for (int y = 0; y < height; y++) {
      // Leaf center curve
      final centerX = width * 0.5 + math.sin(y / 100.0) * 30.0;
      final leafHalfWidth = 140.0 + math.sin(y / 180.0) * 30.0;

      final startX = (centerX - leafHalfWidth).round().clamp(0, width - 1);
      final endX = (centerX + leafHalfWidth).round().clamp(0, width - 1);

      for (int x = startX; x <= endX; x++) {
        final distFromCenter = (x - centerX).abs();

        if (distFromCenter < 5) {
          // Midrib (central vein)
          image.setPixel(x, y, midribColor);
        } else {
          // Parallel leaf veins texture
          final veinStripe = (x % 6 < 2);
          final shade = veinStripe ? leafGreenDark : (distFromCenter < 50 ? leafGreenMid : leafGreenLight);
          image.setPixel(x, y, shade);
        }
      }
    }

    // If infected, draw characteristic RSSI (Red Stripe / Ring Spot) lesions
    if (infected) {
      final lesionRedDark = img.ColorRgb8(183, 28, 28);
      final lesionRedMid = img.ColorRgb8(211, 47, 47);
      final lesionStrawCenter = img.ColorRgb8(255, 235, 238);

      void drawLesion(int cx, int cy, int rx, int ry, {bool stripe = false}) {
        for (int dy = -ry; dy <= ry; dy++) {
          for (int dx = -rx; dx <= rx; dx++) {
            final px = cx + dx;
            final py = cy + dy;
            if (px < 0 || px >= width || py < 0 || py >= height) continue;

            final normDist = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
            if (normDist <= 1.0) {
              if (stripe) {
                // Elongated red stripe along vein
                image.setPixel(px, py, (dx.abs() < rx * 0.4) ? lesionRedDark : lesionRedMid);
              } else {
                // Ring spot with reddish-brown margin and pale necrotic center
                if (normDist < 0.35) {
                  image.setPixel(px, py, lesionStrawCenter);
                } else if (normDist < 0.7) {
                  image.setPixel(px, py, lesionRedMid);
                } else {
                  image.setPixel(px, py, lesionRedDark);
                }
              }
            }
          }
        }
      }

      // 4 prominent RSSI spots / stripes
      drawLesion(280, 180, 45, 28, stripe: true);
      drawLesion(330, 290, 42, 35, stripe: false);
      drawLesion(255, 410, 55, 30, stripe: true);
      drawLesion(360, 500, 38, 24, stripe: false);
    }

    return Uint8List.fromList(img.encodeJpg(image, quality: 92));
  }
}
