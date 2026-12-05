const UNIT_MS = {
  day: 24 * 60 * 60 * 1000,
  days: 24 * 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  hour: 60 * 60 * 1000,
  hours: 60 * 60 * 1000,
  hr: 60 * 60 * 1000,
  hrs: 60 * 60 * 1000,
  h: 60 * 60 * 1000,
  minute: 60 * 1000,
  minutes: 60 * 1000,
  min: 60 * 1000,
  mins: 60 * 1000,
  m: 60 * 1000,
  second: 1000,
  seconds: 1000,
  sec: 1000,
  secs: 1000,
  s: 1000
};

export function parseDurationTextToMs(text) {
  const input = String(text || "").trim().toLowerCase();
  if (!input) return 0;
  if (/less than\s+1\s+min|<\s*1\s*min/i.test(input)) {
    return 30 * 1000;
  }

  let totalMs = 0;
  let matched = false;
  const regex = /(\d+(?:\.\d+)?)\s*(days?|hours?|hrs?|minutes?|mins?|seconds?|secs?|d|h|m|s)\b/gi;
  let m;
  while ((m = regex.exec(input)) !== null) {
    const val = Number(m[1]);
    const unit = String(m[2]).toLowerCase();
    const mult = UNIT_MS[unit];
    if (Number.isFinite(val) && val >= 0 && mult) {
      totalMs += Math.round(val * mult);
      matched = true;
    }
  }
  return matched ? totalMs : 0;
}

function extractLimitEntry(sectionText, labelRegex, nowMs) {
  const match = labelRegex.exec(sectionText);
  if (!match) return null;

  const startIdx = match.index;
  // Slice a bounded window after the label up to the next limit label or 420 chars
  const after = sectionText.slice(startIdx, startIdx + 420);
  const nextLabel = after.slice(match[0].length).search(/(?:Weekly Limit Remaining|Five Hour Limit Remaining|5-Hour Limit Remaining|Gemini Models|Claude and GPT Models)/i);
  const block = nextLabel >= 0 ? after.slice(0, match[0].length + nextLabel) : after;

  const pctMatch = block.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
  if (!pctMatch) return null;
  const remainingPct = Math.max(0, Math.min(100, Number(pctMatch[1])));

  let refreshInText = "";
  let resetAtMs = 0;
  const refreshMatch = block.match(/(?:refresh(?:es)?|reset(?:s)?)\s+in\s+([^\n.]+)/i);
  if (refreshMatch) {
    refreshInText = refreshMatch[1].trim();
    const ms = parseDurationTextToMs(refreshInText);
    if (ms > 0) {
      resetAtMs = nowMs + ms;
    }
  }

  return {
    remainingPct,
    refreshInText,
    resetAtMs
  };
}

function splitModelSections(rawText) {
  const text = String(rawText || "").replace(/\r\n/g, "\n");
  const headers = [];
  const headerRegex = /(Gemini Models|Claude and GPT Models|Claude\s*&\s*GPT Models)/gi;
  let m;
  while ((m = headerRegex.exec(text)) !== null) {
    const label = m[1].toLowerCase();
    const key = label.includes("gemini") ? "gemini" : "claudeGpt";
    headers.push({ key, index: m.index });
  }

  if (headers.length === 0) {
    return { generic: text };
  }

  const sections = {};
  for (let i = 0; i < headers.length; i += 1) {
    const start = headers[i].index;
    const end = i + 1 < headers.length ? headers[i + 1].index : text.length;
    sections[headers[i].key] = text.slice(start, end);
  }
  return sections;
}

export function parseModelSettingsQuotaText(rawText, nowMs = Date.now()) {
  const text = String(rawText || "");
  if (!text.trim()) return null;

  const sections = splitModelSections(text);
  const fiveHourRegex = /(?:Five\s*Hour|5-Hour)\s*Limit\s*Remaining/i;
  const weeklyRegex = /Weekly\s*Limit\s*Remaining/i;

  const parseGroup = (chunk) => {
    if (!chunk) return null;
    const fiveHour = extractLimitEntry(chunk, fiveHourRegex, nowMs);
    const weekly = extractLimitEntry(chunk, weeklyRegex, nowMs);
    if (!fiveHour && !weekly) return null;
    return { fiveHour, weekly };
  };

  const groups = {};
  if (sections.gemini) {
    const parsed = parseGroup(sections.gemini);
    if (parsed) groups.gemini = parsed;
  }
  if (sections.claudeGpt) {
    const parsed = parseGroup(sections.claudeGpt);
    if (parsed) groups.claudeGpt = parsed;
  }
  if (!groups.gemini && !groups.claudeGpt && sections.generic) {
    const parsed = parseGroup(sections.generic);
    if (parsed) groups.gemini = parsed;
  }

  const primary = groups.gemini || groups.claudeGpt || null;
  if (!primary) return null;

  return {
    groups,
    primary,
    detectedAtMs: nowMs
  };
}

export function detectAccountSwitch(prevAnchor, nextScan, nowMs = Date.now()) {
  if (!prevAnchor || !nextScan?.primary) {
    return { switched: false, reason: null };
  }

  const prev5h = prevAnchor.fiveHour;
  const next5h = nextScan.primary.fiveHour;
  if (prev5h && next5h) {
    const oldNotExpired = Number(prev5h.resetAtMs || 0) > nowMs + 60_000;
    const jumpedUp = next5h.remainingPct - prev5h.remainingPct >= 15;
    if (oldNotExpired && jumpedUp) {
      return { switched: true, reason: "5h_quota_jumped_before_reset" };
    }

    if (
      oldNotExpired &&
      Number(next5h.resetAtMs || 0) > 0 &&
      Math.abs(next5h.resetAtMs - prev5h.resetAtMs) > 25 * 60_000 &&
      Math.abs(next5h.remainingPct - prev5h.remainingPct) >= 5
    ) {
      return { switched: true, reason: "5h_reset_window_shifted" };
    }
  }

  const prevWeekly = prevAnchor.weekly;
  const nextWeekly = nextScan.primary.weekly;
  if (prevWeekly && nextWeekly) {
    const oldWeeklyNotExpired = Number(prevWeekly.resetAtMs || 0) > nowMs + 60_000;
    const jumpedUp = nextWeekly.remainingPct - prevWeekly.remainingPct >= 10;
    if (oldWeeklyNotExpired && jumpedUp) {
      return { switched: true, reason: "weekly_quota_jumped_before_reset" };
    }
  }

  return { switched: false, reason: null };
}

export function modelTierMultiplier(modelDisplayName = "", rawModelId = "") {
  const combined = `${modelDisplayName} ${rawModelId}`.toLowerCase();
  if (!combined.trim()) return 1.0;
  if (/\bopus\b/.test(combined)) return 1.8;
  if (/\bsonnet\b|\bgpt\b|\bo1\b|\bo3\b|\bclaude\b/.test(combined)) {
    return 1.2;
  }
  if (/\bflash-lite\b|\blite\b|\bmini\b|\bhaiku\b/.test(combined)) {
    return 0.35;
  }
  if (/\bflash\b/.test(combined)) return 0.5;
  if (/\bpro\b|\bhigh\b/.test(combined)) return 1.0;
  return 1.0;
}

export function formatCountdown(resetAtMs, nowMs = Date.now()) {
  const target = Number(resetAtMs || 0);
  if (!target) return "--";
  const diff = target - nowMs;
  if (diff <= 0) return "Đã reset";
  const totalMinutes = Math.floor(diff / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}n ${hours}g`;
  if (hours > 0) return `${hours}g ${mins}p`;
  if (mins > 0) return `${mins}p`;
  return "< 1p";
}
