import crypto from "node:crypto";

export function validatePinFormat(pin) {
  if (typeof pin !== "string") return false;
  const trimmed = pin.trim();
  return trimmed.length >= 4 && trimmed.length <= 32;
}

export function hashPin(pin) {
  if (!validatePinFormat(pin)) {
    throw new Error("PIN must be 4 to 32 characters");
  }
  const pinSalt = crypto.randomBytes(16).toString("hex");
  const pinHash = crypto.scryptSync(pin.trim(), pinSalt, 32).toString("hex");
  return { pinHash, pinSalt };
}

export function verifyPin(pin, pinHash, pinSalt) {
  if (!pinHash || !pinSalt) return true;
  if (typeof pin !== "string" || !pin.trim()) return false;
  const candidate = crypto.scryptSync(pin.trim(), pinSalt, 32);
  const expected = Buffer.from(pinHash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}
