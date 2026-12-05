import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { collectTelemetry, computeDecodeSpeed, inferContextLimit } from "../sidecars/studio_hub/telemetry.mjs";
import { evaluateBudgetHook } from "../hooks/pre_invocation_budget.mjs";

test("computeDecodeSpeed filters short bursts and spikes while weighting valid turns", () => {
  const result = computeDecodeSpeed([
    { outputTokens: 20, elapsedSec: 1.0 },     // too short (<50 tok)
    { outputTokens: 200, elapsedSec: 0.1 },    // too fast (<0.35s)
    { outputTokens: 2000, elapsedSec: 1.0 },   // spike (>800 tok/s)
    { outputTokens: 100, elapsedSec: 1.0 },    // valid: 100 tok/s
    { outputTokens: 300, elapsedSec: 2.0 }     // valid: 150 tok/s -> weighted (400 / 3.0 = 133.3)
  ]);

  assert.equal(result.validSamples, 2);
  assert.equal(result.tokPerSec, 133.3);
});

test("collectTelemetry parses transcript.jsonl into 5h pool, cache hit, context fill, and compact labels", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "acs-tel-"));
  const convDir = path.join(root, "conv-001", ".system_generated", "logs");
  await fs.mkdir(convDir, { recursive: true });

  const now = Date.parse("2026-12-05T12:00:00Z");
  const lines = [
    JSON.stringify({ step_index: 1, source: "USER", type: "USER_INPUT", status: "DONE", created_at: "2026-12-05T11:50:00Z" }),
    JSON.stringify({
      step_index: 2,
      source: "MODEL",
      type: "PLANNER_RESPONSE",
      status: "DONE",
      created_at: "2026-12-05T11:50:05Z",
      model: "gemini-4-neon-xhigh",
      input_tokens: 19900,
      cache_read_tokens: 80000,
      output_tokens: 550
    })
  ].join("\n");

  await fs.writeFile(path.join(convDir, "transcript.jsonl"), lines, "utf8");

  const summary = await collectTelemetry({
    brainDir: root,
    tokenPool: { limit5hTokens: 1000000, cacheReadWeight: 0.1, warnRemainingPct: 20 },
    nowMs: now
  });

  // weighted = 19900 + (80000 * 0.1) + 550 = 28450 -> remaining = (1 - 0.02845) * 100 = 97.2%
  assert.equal(summary.window5h.usedTokens, 28450);
  assert.equal(summary.window5h.remainingPct, 97.2);
  assert.equal(summary.cache.hitPct, 80.1);
  assert.equal(summary.context.limitTokens, 1000000);
  assert.equal(summary.context.fillPct, 10.0);
  assert.equal(summary.decodeSpeed.tokPerSec, 110.0);
  assert.equal(summary.compact.poolLabel, "5h 97%");
  assert.equal(summary.compact.speedLabel, "110.0 tok/s");
  assert.equal(summary.compact.cacheLabel, "Cache 80.1%");
  assert.equal(summary.compact.contextLabel, "10%");
  assert.equal(inferContextLimit("claude-4-sonnet"), 200000);

  await fs.rm(root, { recursive: true, force: true });
});

test("evaluateBudgetHook returns {} when disabled and warns when threshold breached", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-hook-data-"));
  const brainDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-hook-brain-"));
  const convDir = path.join(brainDir, "conv-a", ".system_generated", "logs");
  await fs.mkdir(convDir, { recursive: true });

  const now = Date.parse("2026-12-05T12:00:00Z");
  await fs.writeFile(
    path.join(convDir, "transcript.jsonl"),
    JSON.stringify({
      step_index: 1,
      source: "MODEL",
      status: "DONE",
      created_at: "2026-12-05T11:55:00Z",
      model: "gemini-4",
      input_tokens: 90000,
      cache_read_tokens: 0,
      output_tokens: 1000
    }),
    "utf8"
  );

  await fs.writeFile(
    path.join(dataDir, "studio_config.json"),
    JSON.stringify({ tokenPool: { limit5hTokens: 100000, warnRemainingPct: 20, softGateEnabled: false } }),
    "utf8"
  );
  assert.deepEqual(await evaluateBudgetHook({ dataDir, brainDir, nowMs: now }), {});

  await fs.writeFile(
    path.join(dataDir, "studio_config.json"),
    JSON.stringify({ tokenPool: { limit5hTokens: 100000, warnRemainingPct: 20, softGateEnabled: true, softGateMode: "warn" } }),
    "utf8"
  );
  const warned = await evaluateBudgetHook({ dataDir, brainDir, nowMs: now });
  assert.ok(Array.isArray(warned.injectSteps));
  assert.ok(warned.injectSteps[0].systemMessage.systemMessage.includes("9%"));

  await fs.rm(dataDir, { recursive: true, force: true });
  await fs.rm(brainDir, { recursive: true, force: true });
});

test("collectTelemetry measures next-step MODEL duration, filters empty GENERIC steps, tracks activeConvId, and supports windowResetAtMs", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "acs-tel-v2-"));
  const convADir = path.join(root, "conv-aaa", ".system_generated", "logs");
  const convBDir = path.join(root, "conv-bbb", ".system_generated", "logs");
  await fs.mkdir(convADir, { recursive: true });
  await fs.mkdir(convBDir, { recursive: true });

  const now = Date.parse("2026-12-05T14:30:00Z");
  await fs.writeFile(
    path.join(convADir, "transcript.jsonl"),
    [
      JSON.stringify({ step_index: 1, source: "USER", status: "DONE", created_at: "2026-12-05T14:20:00Z" }),
      JSON.stringify({ step_index: 2, source: "MODEL", type: "PLANNER_RESPONSE", status: "DONE", created_at: "2026-12-05T14:20:01Z", model: "gemini-4-neon-xhigh", input_tokens: 10000, cache_read_tokens: 90000, output_tokens: 600 }),
      JSON.stringify({ step_index: 3, source: "MODEL", type: "GENERIC", status: "DONE", created_at: "2026-12-05T14:20:05Z" })
    ].join("\n"),
    "utf8"
  );
  await fs.writeFile(
    path.join(convBDir, "transcript.jsonl"),
    [
      JSON.stringify({ step_index: 1, source: "USER", status: "DONE", created_at: "2026-12-05T14:25:00Z" }),
      JSON.stringify({ step_index: 2, source: "MODEL", type: "PLANNER_RESPONSE", status: "DONE", created_at: "2026-12-05T14:25:01Z", model: "claude-4-sonnet", input_tokens: 5000, cache_read_tokens: 45000, output_tokens: 400 }),
      JSON.stringify({ step_index: 3, source: "MODEL", type: "GENERIC", status: "DONE", created_at: "2026-12-05T14:25:05Z" })
    ].join("\n"),
    "utf8"
  );

  const targeted = await collectTelemetry({
    brainDir: root,
    activeConvId: "conv-aaa",
    tokenPool: { limit5hTokens: 50000000, cacheReadWeight: 0.05 },
    nowMs: now
  });
  assert.equal(targeted.activeConversationId, "conv-aaa");
  assert.equal(targeted.context.model, "gemini-4-neon-xhigh");
  // Next MODEL GENERIC step is +4.0s after step 2 -> 600 / 4.0 = 150.0 tok/s
  assert.equal(targeted.decodeSpeed.tokPerSec, 150.0);
  assert.equal(targeted.window5h.turnCount, 2);

  const resetSummary = await collectTelemetry({
    brainDir: root,
    activeConvId: "conv-aaa",
    tokenPool: { limit5hTokens: 50000000, cacheReadWeight: 0.05, windowResetAtMs: now - 1000 },
    nowMs: now
  });
  assert.equal(resetSummary.window5h.usedTokens, 0);
  assert.equal(resetSummary.window5h.remainingPct, 100);

  await fs.rm(root, { recursive: true, force: true });
});
