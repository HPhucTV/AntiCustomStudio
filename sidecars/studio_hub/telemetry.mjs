import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { formatCountdown, modelTierMultiplier } from "./quota_parser.mjs";

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_DECODE_STREAMING_SEC = 0.35;
const MAX_CACHE_ENTRIES = 512;
const convDbCache = new Map();

export function clearTelemetryCache() {
  convDbCache.clear();
}

function getCachedDbTurns(cacheKey) {
  if (!convDbCache.has(cacheKey)) return null;
  const val = convDbCache.get(cacheKey);
  convDbCache.delete(cacheKey);
  convDbCache.set(cacheKey, val);
  return val;
}

function setCachedDbTurns(cacheKey, turns) {
  if (convDbCache.has(cacheKey)) convDbCache.delete(cacheKey);
  while (convDbCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = convDbCache.keys().next().value;
    convDbCache.delete(oldestKey);
  }
  convDbCache.set(cacheKey, turns);
}

export function getDefaultConversationsDir() {
  return path.join(os.homedir(), ".gemini", "antigravity", "conversations");
}

function readVarint(buf, pos) {
  let val = 0n;
  let shift = 0n;
  let offset = pos;
  while (offset < buf.length) {
    const b = buf[offset];
    offset += 1;
    val |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return [val, offset];
    }
    shift += 7n;
    if (shift > 63n) break;
  }
  return [val, offset];
}

export function parsePbMap(buf) {
  const fields = new Map();
  if (!Buffer.isBuffer(buf) || buf.length === 0) return fields;
  let pos = 0;
  while (pos < buf.length) {
    const [tag, afterTag] = readVarint(buf, pos);
    pos = afterTag;
    const fieldNum = Number(tag >> 3n);
    const wireType = Number(tag & 7n);
    if (fieldNum <= 0) break;

    let value;
    if (wireType === 0) {
      const [v, nextPos] = readVarint(buf, pos);
      value = v;
      pos = nextPos;
    } else if (wireType === 1) {
      if (pos + 8 > buf.length) break;
      value = buf.subarray(pos, pos + 8);
      pos += 8;
    } else if (wireType === 2) {
      const [lenBig, afterLen] = readVarint(buf, pos);
      const len = Number(lenBig);
      pos = afterLen;
      if (!Number.isFinite(len) || len < 0 || pos + len > buf.length) break;
      value = buf.subarray(pos, pos + len);
      pos += len;
    } else if (wireType === 5) {
      if (pos + 4 > buf.length) break;
      value = buf.subarray(pos, pos + 4);
      pos += 4;
    } else {
      break;
    }

    if (!fields.has(fieldNum)) fields.set(fieldNum, []);
    fields.get(fieldNum).push(value);
  }
  return fields;
}

function decodePackedVarints(buf) {
  const out = [];
  if (!Buffer.isBuffer(buf)) return out;
  let pos = 0;
  while (pos < buf.length) {
    const [v, nextPos] = readVarint(buf, pos);
    out.push(Number(v));
    if (nextPos <= pos) break;
    pos = nextPos;
  }
  return out;
}

function decodeDurationSec(buf) {
  if (!Buffer.isBuffer(buf)) return 0;
  const m = parsePbMap(buf);
  const sec = Number(m.get(1)?.[0] || 0n);
  const nanos = Number(m.get(2)?.[0] || 0n);
  if (!Number.isFinite(sec) || !Number.isFinite(nanos)) return 0;
  return Math.max(0, sec + nanos / 1e9);
}

function decodeStepTimestampMs(metadataBuf) {
  if (!Buffer.isBuffer(metadataBuf)) return 0;
  const m = parsePbMap(metadataBuf);
  const tsBuf = m.get(1)?.[0];
  if (!Buffer.isBuffer(tsBuf)) return 0;
  const tsMap = parsePbMap(tsBuf);
  const sec = Number(tsMap.get(1)?.[0] || 0n);
  const nanos = Number(tsMap.get(2)?.[0] || 0n);
  if (!Number.isFinite(sec) || sec <= 0) return 0;
  return sec * 1000 + Math.floor((Number.isFinite(nanos) ? nanos : 0) / 1e6);
}

export function decodeGenMetadataBlob(buf, idx = 0) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return null;
  const top = parsePbMap(buf);
  const stepIndices = [];
  for (const item of top.get(2) || []) {
    if (Buffer.isBuffer(item)) {
      stepIndices.push(...decodePackedVarints(item));
    } else if (typeof item === "bigint") {
      stepIndices.push(Number(item));
    }
  }

  const m1Buf = top.get(1)?.[0];
  if (!Buffer.isBuffer(m1Buf)) return null;
  const m1 = parsePbMap(m1Buf);

  const usageBuf = m1.get(4)?.[0];
  const usage = Buffer.isBuffer(usageBuf) ? parsePbMap(usageBuf) : new Map();

  const uncachedIn = Number(usage.get(2)?.[0] || 0n);
  const totalOut = Number(usage.get(3)?.[0] || 0n);
  const cachedIn = Number(usage.get(5)?.[0] || 0n);
  const thinkTokens = Number(usage.get(9)?.[0] || 0n);
  const replyTokens = Number(usage.get(10)?.[0] || 0n);

  let maxContextTokens = 0;
  const m9Buf = m1.get(9)?.[0];
  if (Buffer.isBuffer(m9Buf)) {
    const m9 = parsePbMap(m9Buf);
    const m10Buf = m9.get(10)?.[0];
    if (Buffer.isBuffer(m10Buf)) {
      const m10 = parsePbMap(m10Buf);
      maxContextTokens = Number(m10.get(4)?.[0] || 0n);
    }
  }

  const ttftSec = decodeDurationSec(m1.get(11)?.[0]);
  const streamingSec = decodeDurationSec(m1.get(12)?.[0]);
  const rawModelId = Buffer.isBuffer(m1.get(19)?.[0]) ? m1.get(19)[0].toString("utf8") : "";
  const modelDisplayName = Buffer.isBuffer(m1.get(21)?.[0]) ? m1.get(21)[0].toString("utf8") : "";

  return {
    idx,
    stepIndices,
    uncachedIn,
    cachedIn,
    totalOut,
    thinkTokens,
    replyTokens,
    maxContextTokens,
    ttftSec,
    streamingSec,
    rawModelId,
    modelDisplayName
  };
}

export function readConversationDb(dbPath, fallbackMtimeMs = 0) {
  let db = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    db.exec("PRAGMA busy_timeout = 150;");

    const stepTsMap = new Map();
    const stepRows = db.prepare("SELECT idx, metadata FROM steps ORDER BY idx ASC").all();
    for (const row of stepRows) {
      const metaBuf = Buffer.isBuffer(row.metadata) ? row.metadata : Buffer.from(row.metadata || []);
      const tsMs = decodeStepTimestampMs(metaBuf);
      if (tsMs > 0) {
        stepTsMap.set(Number(row.idx), tsMs);
      }
    }

    const genRows = db.prepare("SELECT idx, data FROM gen_metadata ORDER BY idx ASC").all();
    const turns = [];
    for (const row of genRows) {
      const dataBuf = Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data || []);
      const parsed = decodeGenMetadataBlob(dataBuf, Number(row.idx));
      if (!parsed) continue;

      let timestampMs = 0;
      for (const sIdx of parsed.stepIndices) {
        if (stepTsMap.has(sIdx)) {
          timestampMs = stepTsMap.get(sIdx);
          break;
        }
      }
      if (!timestampMs && stepTsMap.has(parsed.idx)) {
        timestampMs = stepTsMap.get(parsed.idx);
      }
      if (!timestampMs) {
        timestampMs = fallbackMtimeMs;
      }

      turns.push({
        ...parsed,
        timestampMs
      });
    }

    return turns;
  } catch {
    return [];
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
}

function listConversationDbFiles(conversationsDir) {
  if (!conversationsDir || !fs.existsSync(conversationsDir)) return [];
  const entries = fs.readdirSync(conversationsDir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".db")) continue;
    const convId = entry.name.slice(0, -3);
    const fullPath = path.join(conversationsDir, entry.name);
    let dbMtimeMs = 0;
    let dbSize = 0;
    let walMtimeMs = 0;
    let walSize = 0;
    try {
      const st = fs.statSync(fullPath);
      dbMtimeMs = Number(st.mtimeMs) || 0;
      dbSize = Number(st.size) || 0;
    } catch {}
    try {
      const wst = fs.statSync(`${fullPath}-wal`);
      walMtimeMs = Number(wst.mtimeMs) || 0;
      walSize = Number(wst.size) || 0;
    } catch {}
    const hasActiveWal = walSize > 0;
    const effectiveMtimeMs = hasActiveWal ? Math.max(dbMtimeMs, walMtimeMs) : dbMtimeMs;
    const cacheKey = hasActiveWal
      ? `${fullPath}|${dbMtimeMs}|${dbSize}|${walMtimeMs}|${walSize}`
      : `${fullPath}|${dbMtimeMs}|${dbSize}|0|0`;
    files.push({ convId, fullPath, mtimeMs: dbMtimeMs, effectiveMtimeMs, cacheKey });
  }
  files.sort((a, b) => b.effectiveMtimeMs - a.effectiveMtimeMs);
  return files;
}

function computeTurnWeight(turn, cacheReadWeight) {
  const tier = modelTierMultiplier(turn.modelDisplayName, turn.rawModelId);
  const raw = (turn.uncachedIn || 0) + (turn.totalOut || 0) + (turn.cachedIn || 0) * cacheReadWeight;
  return raw * tier;
}

function computeAnchoredWindow({
  anchorEntry,
  syncedAtMs,
  source,
  turns,
  limitTokens,
  cacheReadWeight,
  fallbackWindowMs,
  fallbackResetAtMs,
  nowMs
}) {
  if (anchorEntry && Number.isFinite(Number(anchorEntry.remainingPct))) {
    const anchorResetAt = Number(anchorEntry.resetAtMs || 0);
    if (anchorResetAt > 0 && nowMs >= anchorResetAt) {
      const postResetTurns = turns.filter((t) => t.timestampMs > anchorResetAt && t.timestampMs <= nowMs);
      let weightedAfterReset = 0;
      for (const t of postResetTurns) {
        weightedAfterReset += computeTurnWeight(t, cacheReadWeight);
      }
      const deltaPct = limitTokens > 0 ? (weightedAfterReset / limitTokens) * 100 : 0;
      const remainingPct = Math.max(0, Math.min(100, Math.round((100 - deltaPct) * 10) / 10));
      return {
        remainingPct,
        usedPct: Math.round((100 - remainingPct) * 10) / 10,
        resetAtMs: postResetTurns.length > 0 ? postResetTurns[0].timestampMs + fallbackWindowMs : 0,
        countdownText: postResetTurns.length > 0 ? formatCountdown(postResetTurns[0].timestampMs + fallbackWindowMs, nowMs) : "Đã reset",
        source: "auto-reset",
        weightedTokens: Math.round(weightedAfterReset),
        limitTokens,
        syncedAtMs: anchorResetAt,
        autoRecovered: true
      };
    }

    const sinceMs = Number(syncedAtMs || 0);
    let weightedDelta = 0;
    for (const t of turns) {
      if (t.timestampMs > sinceMs && t.timestampMs <= nowMs) {
        weightedDelta += computeTurnWeight(t, cacheReadWeight);
      }
    }
    const deltaPct = limitTokens > 0 ? (weightedDelta / limitTokens) * 100 : 0;
    const remainingPct = Math.max(0, Math.min(100, Math.round((anchorEntry.remainingPct - deltaPct) * 10) / 10));
    return {
      remainingPct,
      usedPct: Math.round((100 - remainingPct) * 10) / 10,
      resetAtMs: anchorResetAt,
      countdownText: anchorResetAt > 0 ? formatCountdown(anchorResetAt, nowMs) : "--",
      source: source || "dom-sync",
      weightedTokens: Math.round(weightedDelta),
      limitTokens,
      syncedAtMs: sinceMs,
      autoRecovered: false
    };
  }

  const windowStart = Math.max(nowMs - fallbackWindowMs, Number(fallbackResetAtMs || 0));
  const inWindow = turns.filter((t) => t.timestampMs >= windowStart && t.timestampMs <= nowMs);
  let weightedSum = 0;
  for (const t of inWindow) {
    weightedSum += computeTurnWeight(t, cacheReadWeight);
  }
  const remainingPct = limitTokens > 0
    ? Math.max(0, Math.min(100, Math.round((1 - weightedSum / limitTokens) * 1000) / 10))
    : 100;
  const resetAtMs = inWindow.length > 0 ? inWindow[0].timestampMs + fallbackWindowMs : 0;
  return {
    remainingPct,
    usedPct: Math.round((100 - remainingPct) * 10) / 10,
    resetAtMs,
    countdownText: resetAtMs > 0 ? formatCountdown(resetAtMs, nowMs) : "--",
    source: "sqlite-estimate",
    weightedTokens: Math.round(weightedSum),
    limitTokens,
    syncedAtMs: 0,
    autoRecovered: false
  };
}

export async function collectTelemetry({
  conversationsDir = getDefaultConversationsDir(),
  tokenPool = {},
  quotaAnchor = null,
  activeConvId = "",
  nowMs = Date.now()
} = {}) {
  const limit5hTokens = Number(tokenPool.limit5hTokens || 50_000_000);
  const limitWeeklyTokens = Number(tokenPool.limitWeeklyTokens || limit5hTokens * 5);
  const cacheReadWeight = Number.isFinite(Number(tokenPool.cacheReadWeight))
    ? Number(tokenPool.cacheReadWeight)
    : 0.05;
  const contextWindowOverride = Number(tokenPool.contextWindowOverride || 0);
  const cacheDisplayMode = tokenPool.cacheDisplayMode === "session" ? "session" : "latest";
  const showWeeklyInBar = tokenPool.showWeeklyInBar === true;

  const dbFiles = listConversationDbFiles(conversationsDir);
  const cutoffMs = nowMs - SEVEN_DAYS_MS - 3_600_000;
  const selectedFiles = dbFiles.filter((f) => f.convId === activeConvId || f.effectiveMtimeMs >= cutoffMs);
  if (selectedFiles.length === 0 && dbFiles.length > 0) {
    selectedFiles.push(dbFiles[0]);
  }

  const allTurns = [];
  const convTurnsMap = new Map();

  for (const file of selectedFiles) {
    let turns = getCachedDbTurns(file.cacheKey);
    if (!turns) {
      await new Promise((r) => setImmediate(r));
      turns = readConversationDb(file.fullPath, file.effectiveMtimeMs);
      setCachedDbTurns(file.cacheKey, turns);
    }
    if (turns.length > 0) {
      convTurnsMap.set(file.convId, turns);
      for (const t of turns) {
        allTurns.push({ ...t, convId: file.convId });
      }
    }
  }

  allTurns.sort((a, b) => a.timestampMs - b.timestampMs || a.idx - b.idx);

  let targetConvId = activeConvId && convTurnsMap.has(activeConvId) ? activeConvId : "";
  if (!targetConvId && dbFiles.length > 0) {
    const withTurns = dbFiles.find((f) => convTurnsMap.has(f.convId));
    targetConvId = withTurns ? withTurns.convId : dbFiles[0].convId;
  }

  const activeTurns = targetConvId ? convTurnsMap.get(targetConvId) || [] : [];
  const latestTurn = activeTurns.length > 0 ? activeTurns[activeTurns.length - 1] : null;

  // Pure decode speed (excluding TTFT, filtering bursts < 0.35s)
  const validSpeedTurns = activeTurns.filter((t) => t.streamingSec >= MIN_DECODE_STREAMING_SEC && t.totalOut > 0);
  const recentSpeedTurns = validSpeedTurns.slice(-5);
  let tokPerSec = 0;
  if (recentSpeedTurns.length > 0) {
    const sumOut = recentSpeedTurns.reduce((s, t) => s + t.totalOut, 0);
    const sumSec = recentSpeedTurns.reduce((s, t) => s + t.streamingSec, 0);
    tokPerSec = sumSec > 0 ? Math.round((sumOut / sumSec) * 10) / 10 : 0;
  }
  const lastValidSpeedTurn = validSpeedTurns.length > 0 ? validSpeedTurns[validSpeedTurns.length - 1] : null;
  const lastTokPerSec = lastValidSpeedTurn
    ? Math.round((lastValidSpeedTurn.totalOut / lastValidSpeedTurn.streamingSec) * 10) / 10
    : 0;

  // TTFT average (last 5 turns with ttftSec > 0)
  const ttftTurns = activeTurns.filter((t) => t.ttftSec > 0).slice(-5);
  const avgTtftSec = ttftTurns.length > 0
    ? Math.round((ttftTurns.reduce((s, t) => s + t.ttftSec, 0) / ttftTurns.length) * 100) / 100
    : 0;

  // Cache hit rate: latest turn vs entire session
  let latestCachePct = 0;
  for (let i = activeTurns.length - 1; i >= 0; i -= 1) {
    const t = activeTurns[i];
    const totalIn = t.uncachedIn + t.cachedIn;
    if (totalIn > 0) {
      latestCachePct = Math.round((t.cachedIn / totalIn) * 1000) / 10;
      break;
    }
  }
  const sessionUncachedIn = activeTurns.reduce((s, t) => s + t.uncachedIn, 0);
  const sessionCachedIn = activeTurns.reduce((s, t) => s + t.cachedIn, 0);
  const sessionTotalIn = sessionUncachedIn + sessionCachedIn;
  const sessionCachePct = sessionTotalIn > 0
    ? Math.round((sessionCachedIn / sessionTotalIn) * 1000) / 10
    : 0;
  const displayCachePct = cacheDisplayMode === "session" ? sessionCachePct : latestCachePct;

  // Think vs Reply tokens
  const sessionThinkTokens = activeTurns.reduce((s, t) => s + t.thinkTokens, 0);
  const sessionReplyTokens = activeTurns.reduce((s, t) => s + t.replyTokens, 0);
  const sessionTotalOut = activeTurns.reduce((s, t) => s + t.totalOut, 0);

  // Context window occupancy
  const contextUsedTokens = latestTurn
    ? latestTurn.uncachedIn + latestTurn.cachedIn + latestTurn.totalOut
    : 0;
  const detectedMaxContext = latestTurn?.maxContextTokens || 1_000_000;
  const maxContextTokens = contextWindowOverride > 0 ? contextWindowOverride : detectedMaxContext;
  const contextPct = maxContextTokens > 0
    ? Math.min(100, Math.round((contextUsedTokens / maxContextTokens) * 1000) / 10)
    : 0;

  // 5h & Weekly quota windows with quotaAnchor support
  const window5h = computeAnchoredWindow({
    anchorEntry: quotaAnchor?.fiveHour || null,
    syncedAtMs: quotaAnchor?.syncedAtMs || 0,
    source: quotaAnchor?.source || "sqlite-estimate",
    turns: allTurns,
    limitTokens: limit5hTokens,
    cacheReadWeight,
    fallbackWindowMs: FIVE_HOURS_MS,
    fallbackResetAtMs: tokenPool.windowResetAtMs || 0,
    nowMs
  });

  const windowWeekly = computeAnchoredWindow({
    anchorEntry: quotaAnchor?.weekly || null,
    syncedAtMs: quotaAnchor?.syncedAtMs || 0,
    source: quotaAnchor?.source || "sqlite-estimate",
    turns: allTurns,
    limitTokens: limitWeeklyTokens,
    cacheReadWeight,
    fallbackWindowMs: SEVEN_DAYS_MS,
    fallbackResetAtMs: 0,
    nowMs
  });

  return {
    collectedAtMs: nowMs,
    activeConvId: targetConvId,
    conversationCount: dbFiles.length,
    modelDisplayName: latestTurn?.modelDisplayName || "",
    rawModelId: latestTurn?.rawModelId || "",
    speed: {
      tokPerSec,
      lastTokPerSec,
      avgTtftSec,
      sampleCount: recentSpeedTurns.length
    },
    cache: {
      latestPct: latestCachePct,
      sessionPct: sessionCachePct,
      displayPct: displayCachePct,
      displayMode: cacheDisplayMode,
      sessionCachedIn,
      sessionUncachedIn
    },
    context: {
      usedTokens: contextUsedTokens,
      maxTokens: maxContextTokens,
      pct: contextPct
    },
    tokens: {
      latestIn: latestTurn ? latestTurn.uncachedIn + latestTurn.cachedIn : 0,
      latestOut: latestTurn ? latestTurn.totalOut : 0,
      latestThink: latestTurn ? latestTurn.thinkTokens : 0,
      latestReply: latestTurn ? latestTurn.replyTokens : 0,
      sessionThinkTokens,
      sessionReplyTokens,
      sessionTotalOut
    },
    window5h,
    windowWeekly,
    quotaGroups: quotaAnchor?.groups || null,
    showWeeklyInBar
  };
}
