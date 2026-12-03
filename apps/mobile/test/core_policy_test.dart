import 'package:vybed/core/role_policy.dart';
import 'package:vybed/core/seat_policy.dart';
import 'package:vybed/room/seat_layout.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  // Tinni Star parity lock: 42 seats = 6 per row x 7 rows.
  test('legacy business hierarchy roles are rejected', () {
    expect(() => RolePolicy.parse('host'), throwsStateError);
    expect(() => RolePolicy.parse('agency'), throwsStateError);
    expect(() => RolePolicy.parse('bd'), throwsStateError);
  });

  test('supported VybeD roles remain available', () {
    expect(RolePolicy.parse('user'), VybeDRole.user);
    expect(RolePolicy.parse('room_owner'), VybeDRole.roomOwner);
    expect(RolePolicy.parse('coin_seller'), VybeDRole.coinSeller);
    expect(RolePolicy.parse('merchant'), VybeDRole.merchant);
  });

  test('seat counts normalize inside the supported range', () {
    expect(normalizeSeatCount(1), 8);
    expect(normalizeSeatCount(12), 12);
    expect(normalizeSeatCount(100), 42);
  });

  test('Tinni Star high-capacity seat layout stays 6 across by 7 rows', () {
    expect(rowsForSeatCount(36), 6);
    expect(rowsForSeatCount(37), 7);
    expect(rowsForSeatCount(42), 7);

    final layout = SeatLayoutSpec.forCount(42);
    expect(layout.rows, 7);
    expect(layout.columns, 6);
    expect(layout.rowLengths, <int>[6, 6, 6, 6, 6, 6, 6]);
    expect(layout.seatDiameter(352), greaterThan(40));
  });
}
