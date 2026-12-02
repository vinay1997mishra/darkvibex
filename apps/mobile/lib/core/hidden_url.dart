// Hidden backend addresses (Saaky-style).
//
// The backend address never appears as a readable URL anywhere in the
// app — not even as one encoded string. Each address is stored as
// several small fragments that are joined and decoded only at runtime,
// so no single piece of the code holds the full address. Nobody can
// find the backend by reading the code.
import 'dart:convert';

/// Joins the fragments and decodes the hidden address.
String decodeHidden(List<String> fragments) =>
    utf8.decode(base64Decode(fragments.join()));

/// Fragments of the backend API address.
const List<String> kHiddenApiOriginFragments = <String>[
  'aHR0cHM6Ly9kYXJr',
  'dmliZXgtYXBpLm1p',
  'c2hyYWppaTc5OTEu',
  'd29ya2Vycy5kZXY=',
];

/// Fragments of the asset store address.
const List<String> kHiddenAssetBaseFragments = <String>[
  'aHR0cHM6Ly9wdWIt',
  'MDU3N2MyYmJlNWY2',
  'NDk5ZWIwZGQ5ZTQ0',
  'ZWM1Y2FlOGEucjIuZGV2',
];
