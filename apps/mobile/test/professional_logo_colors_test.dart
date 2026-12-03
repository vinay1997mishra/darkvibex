import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vybed/ui/tinni_style.dart';

void main() {
  test('feature logos use distinct semantic accent colours', () {
    final party = VybeDIconPalette.forIcon(Icons.groups_rounded);
    final discover = VybeDIconPalette.forIcon(Icons.explore_rounded);
    final inbox = VybeDIconPalette.forIcon(Icons.mail_rounded);
    final profile = VybeDIconPalette.forIcon(Icons.person_rounded);

    expect(party.primary, VybeDIconPalette.cyan);
    expect(discover.primary, VybeDIconPalette.violet);
    expect(inbox.primary, VybeDIconPalette.electricBlue);
    expect(profile.primary, VybeDIconPalette.pink);
    expect(
      <Color>{
        party.primary,
        discover.primary,
        inbox.primary,
        profile.primary,
      }.length,
      4,
    );
  });

  testWidgets('glow icon renders its semantic colour', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: TinniGlowIcon(icon: Icons.favorite_rounded),
        ),
      ),
    );

    final icon = tester.widget<Icon>(find.byIcon(Icons.favorite_rounded));
    expect(icon.color, VybeDIconPalette.pink);
  });
}
