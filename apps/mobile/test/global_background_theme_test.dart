import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('global purple-gold background is applied at app root', () {
    final theme = File('lib/ui/tinni_style.dart').readAsStringSync();
    final app = File('lib/app/vybed_app.dart').readAsStringSync();

    expect(theme, contains('class VybeDGlobalBackground'));
    // Purple-gold gradient (Mr. Wrong, 2026-12-05): the old dark image
    // background is gone; the global background is a purple-gold gradient.
    expect(theme, contains('LinearGradient'));
    expect(theme, contains('0xFF1E0B33'));
    expect(theme, contains('0xFF37275C'));
    expect(theme, contains('0xFF8B5D82'));
    expect(theme, isNot(contains('AssetImage(assetPath)')));
    expect(theme, contains('scaffoldBackgroundColor: Colors.transparent'));
    expect(app, contains('VybeDGlobalBackground('));
  });

  test('major routed pages no longer use an opaque black scaffold', () {
    const pages = <String>[
      'lib/screens/home_shell.dart',
      'lib/screens/messages_screen.dart',
      'lib/screens/app_settings_screen.dart',
      'lib/screens/cosmetics_shop_screen.dart',
      'lib/screens/game_room_screen.dart',
      'lib/screens/login_screen.dart',
      'lib/screens/ranking_screen.dart',
      'lib/screens/recharge_screen.dart',
      'lib/screens/sharing_screen.dart',
      'lib/screens/wallet_screen.dart',
    ];

    for (final path in pages) {
      final source = File(path).readAsStringSync();
      expect(
        source,
        isNot(contains('backgroundColor: TinniPalette.black,')),
        reason: '$path should reveal the global VybeD background',
      );
    }
  });
}
