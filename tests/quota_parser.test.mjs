import test from "node:test";
import assert from "node:assert/strict";
import {
  parseDurationTextToMs,
  parseModelSettingsQuotaText,
  detectAccountSwitch,
  modelTierMultiplier,
  formatCountdown
} from "../sidecars/studio_hub/quota_parser.mjs";

test("parseDurationTextToMs parses days, hours, minutes, and seconds", () => {
  assert.equal(parseDurationTextToMs("3 days, 1 hour"), (3 * 24 + 1) * 3600 * 1000);
  assert.equal(parseDurationTextToMs("4 hours, 14 minutes"), (4 * 60 + 14) * 60 * 1000);
  assert.equal(parseDurationTextToMs("45 minutes"), 45 * 60 * 1000);
  assert.equal(parseDurationTextToMs("less than 1 minute"), 30 * 1000);
  assert.equal(parseDurationTextToMs(""), 0);
});

test("parseModelSettingsQuotaText parses Gemini Models and Claude & GPT Models DOM text", () => {
  const now = 1_700_000_000_000;
  const sample = `
    Gemini Models
    Weekly Limit Remaining
    You have used some of your weekly limit, it will fully refresh in 3 days, 1 hour.
    77%
    Five Hour Limit Remaining
    You have used some of your 5-hour limit, it will fully refresh in 4 hours, 14 minutes.
    45%

    Claude and GPT Models
    Weekly Limit Remaining
    You have used some of your weekly limit, it will fully refresh in 5 days, 2 hours.
    88%
    Five Hour Limit Remaining
    You have used some of your 5-hour limit, it will fully refresh in 2 hours, 30 minutes.
    62%
  `;
  const parsed = parseModelSettingsQuotaText(sample, now);
  assert.ok(parsed);
  assert.equal(parsed.primary.fiveHour.remainingPct, 45);
  assert.equal(parsed.primary.fiveHour.resetAtMs, now + (4 * 60 + 14) * 60 * 1000);
  assert.equal(parsed.primary.weekly.remainingPct, 77);
  assert.equal(parsed.primary.weekly.resetAtMs, now + (3 * 24 + 1) * 3600 * 1000);
  assert.equal(parsed.groups.claudeGpt.fiveHour.remainingPct, 62);
  assert.equal(parsed.groups.claudeGpt.weekly.remainingPct, 88);
});

test("detectAccountSwitch flags unexpected quota jump before reset window expires", () => {
  const now = 1_700_000_000_000;
  const prevAnchor = {
    fiveHour: { remainingPct: 45, resetAtMs: now + 3 * 3600 * 1000 },
    weekly: { remainingPct: 77, resetAtMs: now + 3 * 24 * 3600 * 1000 }
  };

  const normalDrop = detectAccountSwitch(prevAnchor, {
    primary: {
      fiveHour: { remainingPct: 40, resetAtMs: now + 2.9 * 3600 * 1000 },
      weekly: { remainingPct: 76, resetAtMs: now + 2.99 * 24 * 3600 * 1000 }
    }
  }, now);
  assert.equal(normalDrop.switched, false);

  const accountSwitched = detectAccountSwitch(prevAnchor, {
    primary: {
      fiveHour: { remainingPct: 100, resetAtMs: now + 5 * 3600 * 1000 },
      weekly: { remainingPct: 98, resetAtMs: now + 7 * 24 * 3600 * 1000 }
    }
  }, now);
  assert.equal(accountSwitched.switched, true);
});

test("modelTierMultiplier and formatCountdown behave as expected", () => {
  assert.equal(modelTierMultiplier("Gemini 3 Flash"), 0.5);
  assert.equal(modelTierMultiplier("Claude 3.7 Opus"), 1.8);
  assert.equal(modelTierMultiplier("Gemini 2.5 Pro"), 1.0);
  const now = 1_700_000_000_000;
  assert.equal(formatCountdown(now + (4 * 60 + 14) * 60 * 1000, now), "4g 14p");
  assert.equal(formatCountdown(now - 1000, now), "Đã reset");
});
