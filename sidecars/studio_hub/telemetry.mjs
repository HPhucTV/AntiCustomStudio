import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getDefaultBrainDir() {
  return path.join(os.homedir(), ".gemini", "antigravity", "brain");
}

export function inferContextLimit(model, override = 0) {
  if (Number(override) > 0) return Number(override);
  const name = String(model || "").toLowerCase();
  if (name.includes("gemini")) return 1000000;
  return 200000;
}

export function formatModelLabel(model) {
  const raw = String(model || "").trim();
  if (!raw) return "Unknown Model";
  return raw
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

function parseTimestampMs(ts) {
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : null;
}

export function parseTranscriptText(rawText, convId = "unknown") {
  const lines = String(rawText || "").split(/\r?\n/);
  const modelTurns = [];
  let prevStepMs = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      continue;
    }

    const createdMs = parseTimestampMs(obj.created_at);
    if (obj.source === "MODEL" && obj.status === "DONE") {
      const inputTokens = Math.max(0, Number(obj.input_tokens) || 0);
      const cacheReadTokens = Math.max(0, Number(obj.cache_read_tokens) || 0);
      const outputTokens = Math.max(0, Number(obj.output_tokens) || 0);
      const elapsedSec = createdMs !== null && prevStepMs !== null ? (createdMs - prevStepMs) / 1000 : null;

      modelTurns.push({
        convId,
        stepIndex: Number(obj.step_index) || 0,
        createdMs,
        model: String(obj.model || ""),
        inputTokens,
        cacheReadTokens,
        outputTokens,
        elapsedSec
      });
    }
    if (createdMs !== null) {
      prevStepMs = createdMs;
    }
  }

  return modelTurns;
}

export function computeDecodeSpeed(turns) {
  let weightedOutput = 0;
  let totalSec = 0;
  let validSamples = 0;

  for (const t of turns) {
    if (t.elapsedSec === null) continue;
    if (t.outputTokens < 50) continue;
    if (t.elapsedSec < 0.35 || t.elapsedSec > 180) continue;
    const speed = t.outputTokens / t.elapsedSec;
    if (speed > 800 || !Number.isFinite(speed)) continue;

    weightedOutput += t.outputTokens;
    totalSec += t.elapsedSec;
    validSamples += 1;
  }

  return {
    tokPerSec: validSamples > 0 && totalSec > 0 ? Number((weightedOutput / totalSec).toFixed(1)) : null,
    validSamples
  };
}

export async function collectTelemetry({
  brainDir = getDefaultBrainDir(),
  tokenPool = {},
  nowMs = Date.now(),
  maxFiles = 40
} = {}) {
  const limit5hTokens = Math.max(10000, Number(tokenPool.limit5hTokens ?? 10000000));
  const cacheReadWeight = Math.min(1, Math.max(0, Number(tokenPool.cacheReadWeight ?? 0.1)));
  const contextWindowOverride = Math.max(0, Number(tokenPool.contextWindowOverride ?? 0));
  const warnRemainingPct = Math.min(99, Math.max(1, Number(tokenPool.warnRemainingPct ?? 20)));

  let entries = [];
  try {
    const dirs = await fs.readdir(brainDir, { withFileTypes: true });
    for (const d of dirs) {
      if (!d.isDirectory()) continue;
      const tPath = path.join(brainDir, d.name, ".system_generated", "logs", "transcript.jsonl");
      try {
        const st = await fs.stat(tPath);
        if (nowMs - st.mtimeMs <= DAY_MS) {
          entries.push({ convId: d.name, path: tPath, mtimeMs: st.mtimeMs });
        }
      } catch {
        // Skip conversations without transcript.jsonl
      }
    }
  } catch {
    entries = [];
  }

  entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
  entries = entries.slice(0, maxFiles);

  const allTurns5h = [];
  let activeConvId = entries[0]?.convId || null;
  let activeConvTurns = [];

  const windowStartMs = nowMs - FIVE_HOURS_MS;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    try {
      const raw = await fs.readFile(entry.path, "utf8");
      const turns = parseTranscriptText(raw, entry.convId);
      if (i === 0) activeConvTurns = turns;
      for (const t of turns) {
        if (t.createdMs !== null && t.createdMs >= windowStartMs && t.createdMs <= nowMs + 60000) {
          allTurns5h.push(t);
        }
      }
    } catch {
      // Ignore unreadable transcript
    }
  }

  let rawInputTokens = 0;
  let rawCacheReadTokens = 0;
  let rawOutputTokens = 0;
  let weightedUsedTokens = 0;
  let oldestTurnMs = null;

  for (const t of allTurns5h) {
    rawInputTokens += t.inputTokens;
    rawCacheReadTokens += t.cacheReadTokens;
    rawOutputTokens += t.outputTokens;
    weightedUsedTokens += t.inputTokens + Math.round(t.cacheReadTokens * cacheReadWeight) + t.outputTokens;
    if (t.createdMs !== null && (oldestTurnMs === null || t.createdMs < oldestTurnMs)) {
      oldestTurnMs = t.createdMs;
    }
  }

  const usedRatio = weightedUsedTokens / limit5hTokens;
  const remainingPct = Number(Math.max(0, Math.min(100, (1 - usedRatio) * 100)).toFixed(1));
  const resetInMinutes = oldestTurnMs !== null
    ? Math.max(0, Math.ceil((oldestTurnMs + FIVE_HOURS_MS - nowMs) / 60000))
    : 300;
  const elapsedWindowHours = oldestTurnMs !== null
    ? Math.max(0.1, (nowMs - oldestTurnMs) / 3600000)
    : 1;
  const emaTokensPerHour = Math.round(weightedUsedTokens / elapsedWindowHours);

  const status = remainingPct <= 5 ? "critical" : remainingPct <= warnRemainingPct ? "warning" : "healthy";

  // Active conversation cache hit & context fill (fallback to 5h turns if active has no model turns)
  const cacheSourceTurns = activeConvTurns.length > 0 ? activeConvTurns : allTurns5h;
  let convInput = 0;
  let convCache = 0;
  for (const t of cacheSourceTurns) {
    convInput += t.inputTokens;
    convCache += t.cacheReadTokens;
  }
  const cacheDenominator = convInput + convCache;
  const cacheHitPct = cacheDenominator > 0 ? Number(((convCache / cacheDenominator) * 100).toFixed(1)) : 0;

  const findLatestValidTurn = (list) => {
    for (let j = list.length - 1; j >= 0; j--) {
      const item = list[j];
      if ((item.inputTokens + item.cacheReadTokens + item.outputTokens) > 0 && item.model) {
        return item;
      }
    }
    return list[list.length - 1] || null;
  };
  const latestTurn = findLatestValidTurn(activeConvTurns) || findLatestValidTurn(allTurns5h);
  const contextUsedTokens = latestTurn
    ? latestTurn.inputTokens + latestTurn.cacheReadTokens + latestTurn.outputTokens
    : 0;
  const contextLimitTokens = inferContextLimit(latestTurn?.model, contextWindowOverride);
  const contextFillPct = contextLimitTokens > 0
    ? Number(Math.min(100, (contextUsedTokens / contextLimitTokens) * 100).toFixed(1))
    : 0;

  const decodeSpeed = computeDecodeSpeed(allTurns5h.length > 0 ? allTurns5h : activeConvTurns);

  const summary = {
    window5h: {
      limitTokens: limit5hTokens,
      usedTokens: weightedUsedTokens,
      rawInputTokens,
      rawCacheReadTokens,
      rawOutputTokens,
      remainingPct,
      resetInMinutes,
      emaTokensPerHour,
      status
    },
    decodeSpeed,
    cache: {
      hitPct: cacheHitPct,
      cacheReadTokens: convCache,
      totalInputTokens: cacheDenominator
    },
    context: {
      usedTokens: contextUsedTokens,
      limitTokens: contextLimitTokens,
      fillPct: contextFillPct,
      model: latestTurn?.model || "",
      modelLabel: formatModelLabel(latestTurn?.model || "")
    },
    activeConversationId: activeConvId,
    scannedFiles: entries.length,
    updatedAt: new Date(nowMs).toISOString()
  };

  return {
    ...summary,
    compact: formatCompactTelemetry(summary)
  };
}

export function formatCompactTelemetry(summary) {
  const poolPct = Math.round(summary.window5h?.remainingPct ?? 100);
  const speed = summary.decodeSpeed?.tokPerSec;
  const cachePct = Number(summary.cache?.hitPct ?? 0).toFixed(1);
  const ctxPct = Math.round(summary.context?.fillPct ?? 0);

  return {
    poolLabel: `5h ${poolPct}%`,
    speedLabel: speed !== null && speed !== undefined ? `${speed.toFixed(1)} tok/s` : "— tok/s",
    cacheLabel: `Cache ${cachePct}%`,
    contextLabel: `${ctxPct}%`
  };
}
