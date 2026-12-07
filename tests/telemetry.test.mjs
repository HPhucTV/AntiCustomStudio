import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { collectTelemetry } from "../sidecars/studio_hub/telemetry.mjs";
import { evaluateBudgetHook } from "../hooks/pre_invocation_budget.mjs";

function encodeVarint(value) {
  let v = BigInt(value);
  const bytes = [];
  while (v >= 0x80n) {
    bytes.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  bytes.push(Number(v));
  return Buffer.from(bytes);
}

function pbVarint(fieldNum, val) {
  return Buffer.concat([encodeVarint((fieldNum << 3) | 0), encodeVarint(val)]);
}

function pbBytes(fieldNum, buf) {
  return Buffer.concat([encodeVarint((fieldNum << 3) | 2), encodeVarint(buf.length), buf]);
}

function pbStr(fieldNum, str) {
  return pbBytes(fieldNum, Buffer.from(str, "utf8"));
}

function pbDuration(secFloat) {
  const sec = Math.floor(secFloat);
  const nanos = Math.round((secFloat - sec) * 1e9);
  return Buffer.concat([pbVarint(1, sec), pbVarint(2, nanos)]);
}

function createConvDb(dbPath, turns) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type TEXT, status TEXT, metadata BLOB);
    CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER);
  `);

  const insertStep = db.prepare("INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, 'PLANNER_RESPONSE', 'DONE', ?)");
  const insertGen = db.prepare("INSERT INTO gen_metadata (idx, data, size) VALUES (?, ?, ?)");

  turns.forEach((t, i) => {
    const stepIdx = (i + 1) * 2;
    const sec = Math.floor(t.timestampMs / 1000);
    const nanos = (t.timestampMs % 1000) * 1e6;
    const stepMeta = pbBytes(1, Buffer.concat([pbVarint(1, sec), pbVarint(2, nanos)]));
    insertStep.run(stepIdx, stepMeta);

    const usage = Buffer.concat([
      pbVarint(2, t.uncachedIn || 0),
      pbVarint(3, t.totalOut || 0),
      pbVarint(5, t.cachedIn || 0),
      pbVarint(9, t.thinkTokens || 0),
      pbVarint(10, t.replyTokens || 0)
    ]);
    const m9 = pbBytes(10, pbVarint(4, t.maxContextTokens || 1_000_000));
    const m1 = Buffer.concat([
      pbBytes(4, usage),
      pbBytes(9, m9),
      pbBytes(11, pbDuration(t.ttftSec ?? 1.5)),
      pbBytes(12, pbDuration(t.streamingSec ?? 2.0)),
      pbStr(19, t.rawModelId || "MODEL_GEMINI_PRO"),
      pbStr(21, t.modelDisplayName || "Gemini 3.1 Pro")
    ]);
    const top = Buffer.concat([pbBytes(1, m1), pbVarint(2, stepIdx)]);
    insertGen.run(i, top, top.length);
  });

  db.close();
}

test("collectTelemetry reads SQLite conversations/*.db without transcript.jsonl and computes pure decode speed + cache", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "acs-sqlite-tel-"));
  const now = 1_700_000_000_000;

  createConvDb(path.join(root, "conv-active.db"), [
    {
      timestampMs: now - 120_000,
      uncachedIn: 20_000,
      cachedIn: 80_000,
      totalOut: 1_000,
      thinkTokens: 400,
      replyTokens: 600,
      ttftSec: 2.0,
      streamingSec: 10.0, // 100 tok/s
      modelDisplayName: "Gemini 3.1 Pro"
    },
    {
      timestampMs: now - 30_000,
      uncachedIn: 2_000,
      cachedIn: 98_000,
      totalOut: 600,
      thinkTokens: 200,
      replyTokens: 400,
      ttftSec: 1.0,
      streamingSec: 5.0, // 120 tok/s
      modelDisplayName: "Gemini 3.1 Pro"
    },
    {
      timestampMs: now - 10_000,
      uncachedIn: 100,
      cachedIn: 900,
      totalOut: 50,
      streamingSec: 0.1, // short burst < 0.35s should be excluded from decode speed!
      modelDisplayName: "Gemini 3.1 Pro"
    }
  ]);

  const summary = await collectTelemetry({
    conversationsDir: root,
    tokenPool: { limit5hTokens: 1_000_000, cacheReadWeight: 0.05, cacheDisplayMode: "latest" },
    activeConvId: "conv-active",
    nowMs: now
  });

  // Total out of 2 valid turns = 1600, total streaming = 15s => 106.7 tok/s
  assert.equal(summary.speed.tokPerSec, 106.7);
  assert.equal(summary.speed.sampleCount, 2);
  assert.equal(summary.cache.latestPct, 90);
  assert.equal(summary.tokens.sessionThinkTokens, 600);
  assert.equal(summary.tokens.sessionReplyTokens, 1000);
  assert.equal(summary.window5h.source, "sqlite-estimate");

  await fs.rm(root, { recursive: true, force: true });
});

test("collectTelemetry applies quotaAnchor delta subtraction and auto-recovers to 100% after resetAtMs", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "acs-anchor-tel-"));
  const now = 1_700_000_000_000;
  const anchorSyncedAt = now - 600_000;

  createConvDb(path.join(root, "conv-a.db"), [
    {
      timestampMs: anchorSyncedAt - 60_000, // BEFORE anchor -> must NOT be subtracted again
      uncachedIn: 500_000,
      cachedIn: 0,
      totalOut: 100_000,
      streamingSec: 50,
      modelDisplayName: "Gemini 3.1 Pro"
    },
    {
      timestampMs: anchorSyncedAt + 60_000, // AFTER anchor -> weighted = 100_000
      uncachedIn: 80_000,
      cachedIn: 0,
      totalOut: 20_000,
      streamingSec: 10,
      modelDisplayName: "Gemini 3.1 Pro"
    }
  ]);

  const anchor = {
    source: "dom-sync",
    syncedAtMs: anchorSyncedAt,
    fiveHour: { remainingPct: 45, resetAtMs: now + 3_600_000 },
    weekly: { remainingPct: 77, resetAtMs: now + 86_400_000 }
  };

  const duringWindow = await collectTelemetry({
    conversationsDir: root,
    tokenPool: { limit5hTokens: 1_000_000, limitWeeklyTokens: 5_000_000, cacheReadWeight: 0.05 },
    quotaAnchor: anchor,
    nowMs: now
  });

  // 100_000 / 1_000_000 = 10% delta => 45 - 10 = 35%
  assert.equal(duringWindow.window5h.remainingPct, 35);
  assert.equal(duringWindow.window5h.source, "dom-sync");
  // 100_000 / 5_000_000 = 2% delta => 77 - 2 = 75%
  assert.equal(duringWindow.windowWeekly.remainingPct, 75);

  // After resetAtMs passes, 5h auto-recovers to 100%
  const afterReset = await collectTelemetry({
    conversationsDir: root,
    tokenPool: { limit5hTokens: 1_000_000, limitWeeklyTokens: 5_000_000, cacheReadWeight: 0.05 },
    quotaAnchor: anchor,
    nowMs: anchor.fiveHour.resetAtMs + 5_000
  });
  assert.equal(afterReset.window5h.remainingPct, 100);
  assert.equal(afterReset.window5h.autoRecovered, true);
  assert.equal(afterReset.window5h.source, "auto-reset");

  await fs.rm(root, { recursive: true, force: true });
});

test("evaluateBudgetHook warns via PreInvocation when softGateEnabled and anchored 5h quota drops below warnRemainingPct", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-hook-data-"));
  const convDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-hook-db-"));
  const now = 1_700_000_000_000;

  createConvDb(path.join(convDir, "conv-hook.db"), [
    {
      timestampMs: now - 30_000,
      uncachedIn: 850_000,
      cachedIn: 0,
      totalOut: 50_000,
      streamingSec: 25
    }
  ]);

  await fs.writeFile(
    path.join(dataDir, "studio_config.json"),
    JSON.stringify({
      activeProfileId: "U1",
      profiles: { U1: { id: "U1", quotaAnchor: null } },
      tokenPool: {
        limit5hTokens: 1_000_000,
        warnRemainingPct: 20,
        softGateEnabled: true,
        softGateMode: "warn"
      }
    }),
    "utf8"
  );

  const warned = await evaluateBudgetHook({ dataDir, conversationsDir: convDir, nowMs: now });
  assert.equal(warned.injectSteps.length, 1);
  assert.match(warned.injectSteps[0].systemMessage.systemMessage, /còn 10%/);

  await fs.rm(dataDir, { recursive: true, force: true });
  await fs.rm(convDir, { recursive: true, force: true });
});

test("collectTelemetry skips .db files older than 7 days unless activeConvId, detects -wal updates, and caches repeats", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "acs-cache-tel-"));
  const now = Date.now();
  const oldPath = path.join(root, "conv-old.db");
  const newPath = path.join(root, "conv-new.db");

  createConvDb(oldPath, [
    { timestampMs: now - 10 * 24 * 3600_000, uncachedIn: 400_000, cachedIn: 0, totalOut: 100_000, streamingSec: 20 }
  ]);
  // Backdate OS mtime by 10 days
  const oldDate = new Date(now - 10 * 24 * 3600_000);
  await fs.utimes(oldPath, oldDate, oldDate);

  createConvDb(newPath, [
    { timestampMs: now - 60_000, uncachedIn: 90_000, cachedIn: 0, totalOut: 10_000, streamingSec: 10 }
  ]);

  const first = await collectTelemetry({
    conversationsDir: root,
    tokenPool: { limit5hTokens: 1_000_000 },
    activeConvId: "conv-new",
    nowMs: now
  });
  assert.equal(first.conversationCount, 2);
  assert.equal(first.window5h.weightedTokens, 100_000);

  // Cached repeat returns identical data
  const second = await collectTelemetry({
    conversationsDir: root,
    tokenPool: { limit5hTokens: 1_000_000 },
    activeConvId: "conv-new",
    nowMs: now
  });
  assert.equal(second.window5h.weightedTokens, 100_000);

  // Simulate SQLite -wal file update invalidating cache
  await fs.writeFile(`${newPath}-wal`, Buffer.from("wal-update"));
  const third = await collectTelemetry({
    conversationsDir: root,
    tokenPool: { limit5hTokens: 1_000_000 },
    activeConvId: "conv-new",
    nowMs: now
  });
  assert.equal(third.window5h.weightedTokens, 100_000);

  await fs.rm(root, { recursive: true, force: true });
});
