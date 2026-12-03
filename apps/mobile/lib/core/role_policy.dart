enum VybeDRole {
  user,
  roomOwner,
  roomAdmin,
  moderator,
  coinSeller,
  merchant,
  platformOwner,
}

class RolePolicy {
  const RolePolicy._();

  static const Set<String> blockedLegacyRoles = {
    'host',
    'agency',
    'bd',
  };

  static VybeDRole parse(String? raw) {
    final normalized = (raw ?? '').trim().toLowerCase();

    if (blockedLegacyRoles.contains(normalized)) {
      throw StateError('Legacy hierarchy role is not supported by VybeD.');
    }

    return switch (normalized) {
      'room_owner' => VybeDRole.roomOwner,
      'room_admin' => VybeDRole.roomAdmin,
      'moderator' => VybeDRole.moderator,
      'coin_seller' => VybeDRole.coinSeller,
      'merchant' => VybeDRole.merchant,
      'platform_owner' => VybeDRole.platformOwner,
      _ => VybeDRole.user,
    };
  }
}
