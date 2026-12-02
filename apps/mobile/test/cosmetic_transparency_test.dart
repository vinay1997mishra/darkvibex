import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:darkvibex/vip/vip_visual_assets.dart';
import 'package:flutter_test/flutter_test.dart';

// Store frame/bubble art used to be bundled base64; it now loads from the
// asset store (R2) as PNG stills under store/png/. This test fetches each
// still over HTTP and verifies it has transparent pixels at all four outside
// corners, so the avatar/DP shows through the frame and the bubble edges
// stay clean.
Future<void> _expectTransparentCorners(
  String id,
  List<int> bytes,
) async {
  final codec = await ui.instantiateImageCodec(
    Uint8List.fromList(bytes),
  );
  try {
    final decoded = await codec.getNextFrame();
    final image = decoded.image;
    try {
      final raw = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
      expect(raw, isNotNull, reason: '$id must decode to pixels');

      final pixels = raw!;
      int alphaAt(int x, int y) =>
          pixels.getUint8(((y * image.width + x) * 4) + 3);

      final corners = <(int, int)>[
        (0, 0),
        (image.width - 1, 0),
        (0, image.height - 1),
        (image.width - 1, image.height - 1),
      ];
      for (final point in corners) {
        expect(
          alphaAt(point.$1, point.$2),
          lessThanOrEqualTo(8),
          reason: '$id must have transparent pixels at all four outside corners',
        );
      }
    } finally {
      image.dispose();
    }
  } finally {
    codec.dispose();
  }
}

Future<List<int>> _fetchPng(String url) async {
  final client = HttpClient();
  try {
    final request = await client.getUrl(Uri.parse(url));
    final response = await request.close();
    expect(
      response.statusCode,
      HttpStatus.ok,
      reason: '$url must load (HTTP ${response.statusCode})',
    );
    final bytes = <int>[];
    await for (final chunk in response) {
      bytes.addAll(chunk);
    }
    expect(bytes, isNotEmpty, reason: '$url must not be empty');
    return bytes;
  } finally {
    client.close();
  }
}

void main() {
  test('every store frame PNG on R2 has transparent outer corners',
      () async {
    expect(kStoreFrameR2Png, isNotEmpty);
    for (final entry in kStoreFrameR2Png.entries) {
      final url = storePngUrl(entry.value);
      final bytes = await _fetchPng(url);
      await _expectTransparentCorners(entry.key, bytes);
    }
  });

  test('all eight chat bubble PNGs on R2 have transparent outside corners',
      () async {
    expect(kStoreBubbleStyleIds.length, 8);
    for (final styleId in kStoreBubbleStyleIds) {
      final url = storePngUrl('$styleId.png');
      final bytes = await _fetchPng(url);
      await _expectTransparentCorners(styleId, bytes);
    }
  });
}
