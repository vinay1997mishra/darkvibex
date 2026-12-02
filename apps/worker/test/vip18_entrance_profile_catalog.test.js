import test from "node:test";
import assert from "node:assert/strict";
import { COSMETIC_CATALOG } from "../src/cosmetics.js";

// VIP items are never sold in the Store: VIP entrances and VIP profile
// cards are given automatically at the VIP level (H5), so the Store
// catalog must contain none of them.
test("VIP entrance nameplates and profile cards never show in the Store", () => {
  for (const [kind, prefix] of [["entry", "entrance-vip-"], ["profile_card", "profile-vip-"]]) {
    const items = COSMETIC_CATALOG.filter(
      (item) => item.kind === kind && item.id.startsWith(prefix),
    );
    assert.equal(items.length, 0, `expected 0 ${kind} VIP cosmetics in the Store`);
  }
});
