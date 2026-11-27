import 'dart:math' as math;
import 'dart:typed_data';
import 'package:image/image.dart' as img;

/// Built-in synthetic sugarcane foliar presets covering all 4 agronomic
/// RSSI severity stages for instant offline testing and calibration.
enum SampleLeafPreset {
  healthy(
    title: 'Healthy Leaf',
    subtitle: 'Clear chlorophyll lamina with zero foliar lesions',
    stageTag: 'Healthy',
  ),
  mild(
    title: 'Mild RSSI',
    subtitle: '2 localized early-stage red vascular stripes',
    stageTag: 'Mild (2)',
  ),
  moderate(
    title: 'Moderate RSSI',
    subtitle: '5 active red stripes and necrotic ring spots',
    stageTag: 'Moderate (5)',
  ),
  severe(
    title: 'Severe RSSI',
    subtitle: '10 widespread necrotic stripes & ring-spot lesions',
    stageTag: 'Severe (10)',
  );

  const SampleLeafPreset({
    required this.title,
    required this.subtitle,
    required this.stageTag,
  });

  final String title;
  final String subtitle;
  final String stageTag;
}

class _LesionSpec {
  const _LesionSpec(
    this.cx,
    this.cy,
    this.rx,
    this.ry, {
    this.stripe = false,
  });

  final int cx;
  final int cy;
  final int rx;
  final int ry;
  final bool stripe;
}

class SampleLeafGenerator {
  static final Map<SampleLeafPreset, Uint8List> _cache = {};

  /// Backward-compatible helper used by existing callers and tests.
  static Uint8List createSugarcaneLeafImage({required bool infected}) {
    return createPreset(
      infected ? SampleLeafPreset.moderate : SampleLeafPreset.healthy,
    );
  }

  /// Generates (and caches in memory) a synthetic 640x640 sugarcane leaf JPEG
  /// for the requested [preset].
  static Uint8List createPreset(SampleLeafPreset preset) {
    final existing = _cache[preset];
    if (existing != null) return existing;

    const width = 640;
    const height = 640;
    final image = img.Image(width: width, height: height);

    // 1. Out-of-focus agronomic soil/canopy bokeh backdrop
    for (int y = 0; y < height; y++) {
      final vGrad = y / height;
      final bgR = (224 - vGrad * 18).round();
      final bgG = (234 - vGrad * 14).round();
      final bgB = (225 - vGrad * 18).round();
      final bgColor = img.ColorRgb8(bgR, bgG, bgB);
      for (int x = 0; x < width; x++) {
        image.setPixelRgb(x, y, bgColor.r, bgColor.g, bgColor.b);
      }
    }

    // 2. Curved sugarcane leaf blade with prominent central midrib & parallel veins
    for (int y = 0; y < height; y++) {
      final centerX = width * 0.5 + math.sin(y / 115.0) * 26.0;
      final leafHalfWidth = 152.0 + math.sin(y / 190.0) * 24.0;

      final startX = (centerX - leafHalfWidth).round().clamp(0, width - 1);
      final endX = (centerX + leafHalfWidth).round().clamp(0, width - 1);

      for (int x = startX; x <= endX; x++) {
        final distFromCenter = (x - centerX).abs();
        final normAcross = (distFromCenter / leafHalfWidth).clamp(0.0, 1.0);

        if (distFromCenter < 5.5) {
          // Whitish-sage lignified central midrib
          final ribShade = (218 - distFromCenter * 5).round();
          image.setPixelRgb(x, y, ribShade - 14, ribShade + 12, ribShade - 18);
        } else {
          // Parallel vascular veins & natural cross-blade illumination
          final veinPhase = ((x - centerX).abs() % 7.0);
          final isVein = veinPhase < 1.8;
          final edgeVignette = (1.0 - normAcross * 0.28);

          final baseR = isVein ? 44 : 68;
          final baseG = isVein ? 128 : 168;
          final baseB = isVein ? 48 : 66;

          final r = (baseR * edgeVignette).round().clamp(0, 255);
          final g = (baseG * edgeVignette).round().clamp(0, 255);
          final b = (baseB * edgeVignette).round().clamp(0, 255);
          image.setPixelRgb(x, y, r, g, b);
        }
      }
    }

    // 3. Render stage-appropriate RSSI lesions (Red Stripes & Ring Spots)
    final specs = switch (preset) {
      SampleLeafPreset.healthy => const <_LesionSpec>[],
      SampleLeafPreset.mild => const <_LesionSpec>[
          _LesionSpec(265, 220, 14, 34, stripe: true),
          _LesionSpec(355, 410, 15, 36, stripe: true),
        ],
      SampleLeafPreset.moderate => const <_LesionSpec>[
          _LesionSpec(260, 130, 16, 40, stripe: true),
          _LesionSpec(365, 220, 28, 24, stripe: false),
          _LesionSpec(250, 325, 30, 25, stripe: false),
          _LesionSpec(355, 430, 17, 42, stripe: true),
          _LesionSpec(275, 530, 26, 22, stripe: false),
        ],
      SampleLeafPreset.severe => const <_LesionSpec>[
          _LesionSpec(235, 95, 16, 36, stripe: true),
          _LesionSpec(365, 110, 26, 22, stripe: false),
          _LesionSpec(285, 200, 18, 40, stripe: true),
          _LesionSpec(390, 225, 16, 36, stripe: true),
          _LesionSpec(230, 305, 27, 23, stripe: false),
          _LesionSpec(345, 320, 28, 24, stripe: false),
          _LesionSpec(255, 415, 17, 38, stripe: true),
          _LesionSpec(385, 430, 25, 22, stripe: false),
          _LesionSpec(245, 535, 27, 22, stripe: false),
          _LesionSpec(355, 545, 18, 38, stripe: true),
        ],
    };

    for (final spec in specs) {
      _drawLesion(image, spec, width: width, height: height);
    }

    final encoded = Uint8List.fromList(img.encodeJpg(image, quality: 92));
    _cache[preset] = encoded;
    return encoded;
  }

  static void _drawLesion(
    img.Image image,
    _LesionSpec s, {
    required int width,
    required int height,
  }) {
    final haloRx = (s.rx * 1.28).round();
    final haloRy = (s.ry * 1.22).round();

    for (int dy = -haloRy; dy <= haloRy; dy++) {
      final py = s.cy + dy;
      if (py < 0 || py >= height) continue;

      for (int dx = -haloRx; dx <= haloRx; dx++) {
        final px = s.cx + dx;
        if (px < 0 || px >= width) continue;

        final normDist = (dx * dx) / (s.rx * s.rx) + (dy * dy) / (s.ry * s.ry);
        if (normDist <= 1.0) {
          if (s.stripe) {
            // Elongated crimson vascular stripe parallel to veins
            final core = normDist < 0.42;
            if (core) {
              image.setPixelRgb(px, py, 168, 22, 24);
            } else {
              image.setPixelRgb(px, py, 208, 42, 38);
            }
          } else {
            // Classic Ring Spot: straw-tan necrotic center + dark red-brown ring
            if (normDist < 0.24) {
              image.setPixelRgb(px, py, 226, 198, 172);
            } else if (normDist < 0.68) {
              image.setPixelRgb(px, py, 204, 38, 36);
            } else {
              image.setPixelRgb(px, py, 158, 20, 22);
            }
          }
        } else if (normDist <= 1.48) {
          // Subtle chlorotic yellow-green halo around active lesion margin
          final existing = image.getPixel(px, py);
          final blend = ((1.48 - normDist) / 0.48).clamp(0.0, 1.0) * 0.45;
          final r = (existing.r * (1 - blend) + 188 * blend).round().clamp(0, 255);
          final g = (existing.g * (1 - blend) + 196 * blend).round().clamp(0, 255);
          final b = (existing.b * (1 - blend) + 64 * blend).round().clamp(0, 255);
          image.setPixelRgb(px, py, r, g, b);
        }
      }
    }
  }
}
