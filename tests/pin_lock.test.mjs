import test from "node:test";
import assert from "node:assert/strict";
import { validatePinFormat, hashPin, verifyPin } from "../sidecars/studio_hub/pin_auth.mjs";
import { listLockLayouts, listFxTypes } from "../sidecars/studio_hub/lock_catalog.mjs";

test("pin_auth validates format, generates salted scrypt hashes, and verifies constant-time", () => {
  assert.equal(validatePinFormat("123"), false);
  assert.equal(validatePinFormat("1234"), true);
  assert.equal(validatePinFormat("my-secret-pin-2026"), true);

  const a = hashPin("2468");
  const b = hashPin("2468");
  assert.notEqual(a.pinSalt, b.pinSalt);
  assert.notEqual(a.pinHash, b.pinHash);

  assert.equal(verifyPin("2468", a.pinHash, a.pinSalt), true);
  assert.equal(verifyPin("9999", a.pinHash, a.pinSalt), false);
  assert.equal(verifyPin("", a.pinHash, a.pinSalt), false);
  assert.equal(verifyPin("anything", "", ""), true);
});

test("lock_catalog exposes 8 lock layouts and 5 canvas FX modes", () => {
  const layouts = listLockLayouts();
  const fx = listFxTypes();
  assert.equal(layouts.length, 8);
  assert.equal(fx.length, 5);
  assert.ok(layouts.some((l) => l.id === "macos-frosted"));
  assert.ok(layouts.some((l) => l.id === "cyberpunk-hud"));
  assert.ok(fx.some((f) => f.id === "neon_rain"));
});
