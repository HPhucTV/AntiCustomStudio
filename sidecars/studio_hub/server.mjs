import http from "node:http";
import { spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { createStore, sanitizeConfigForClient } from "./store.mjs";
import { createMediaManager } from "./media_manager.mjs";
import { listThemes, listSurfaces, listFonts, listGalaxyFxModes, buildThemeCss } from "./themes.mjs";
import { collectTelemetry, getDefaultConversationsDir } from "./telemetry.mjs";
import { parseDurationTextToMs, parseModelSettingsQuotaText } from "./quota_parser.mjs";
import { hashPin, verifyPin, validatePinFormat } from "./pin_auth.mjs";
import { listLockLayouts, listFxTypes } from "./lock_catalog.mjs";
import { triggerAudioNotification } from "./audio_notifier.mjs";
import { listFormCategories, listForms, getFormById, listComboPresets } from "./forms_catalog.mjs";
import {
  getDefaultSkillsDir,
  getDefaultReaDir,
  scanLocalSkills,
  searchSkills,
  listReaProfiles,
  scanReaTools,
  scanProjectWorkspace,
  composePrompt
} from "./skills_rea_indexer.mjs";
import { getDefaultGlossary, mergeGlossary } from "./i18n_catalog.mjs";
import { getDefaultPluginsDir, scanInstalledPlugins } from "./conflict_scanner.mjs";
import {
  probeRuntimes,
  getEnvironmentProfile,
  getHealthSnapshot,
  purgeSafeCache,
  checkLoopbackPort,
  resolveOpenFolderTarget
} from "./system_diag.mjs";
import { createBackupManager } from "./backup_manager.mjs";
import { createCdpBridge } from "./cdp_bridge.mjs";
import { getCdpLauncherStatus, enableCdpAndRestart } from "./cdp_launcher.mjs";

const WEB_DIR = path.resolve(import.meta.dirname, "web");
const STATIC_MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("Payload too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function readBinaryBody(req, maxBytes = 50 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("File too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Filename, x-sidecar-token");
  }
}

function sendJson(res, status, data, req = null) {
  if (req) applyCorsHeaders(req, res);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

export function isAllowedOrigin(origin) {
  if (!origin || origin === "null") return true;
  if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) return true;
  if (/^(plugin|sidecar|app):\/\/[a-z0-9._-]+$/i.test(origin)) return true;
  return false;
}

export function injectGatewayTokenIntoHtml(html, token) {
  if (!token) return html;
  const enc = encodeURIComponent(token);
  return String(html)
    .replace('src="/preload.js"', `src="/preload.js?token=${enc}"`)
    .replace('href="./styles.css"', `href="./styles.css?token=${enc}"`)
    .replace('src="./app.js"', `src="./app.js?token=${enc}"`);
}

export async function startStudioServer({
  store,
  media,
  cdpBridge = null,
  conversationsDir = getDefaultConversationsDir(),
  skillsDir = getDefaultSkillsDir(),
  reaDir = getDefaultReaDir(),
  pluginsDir = getDefaultPluginsDir(),
  workspaceDir = path.resolve(import.meta.dirname, "../.."),
  openFolderDryRun = false,
  disableSdk = !process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN,
  port = Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || process.env.AGY_STUDIO_PORT || 47831),
  host = "127.0.0.1"
}) {
  const sessionToken = crypto.randomBytes(24).toString("hex");
  const sseClients = new Set();
  const startedAt = Date.now();
  const backupManager = createBackupManager({ dataDir: store.dataDir, store, media });

  let cachedTelemetry = null;
  let cachedTelemetryAt = 0;
  let cachedTelemetryKey = "";
  let telemetryInFlight = null;

  async function getTelemetrySummary({ activeConvId = "", force = false, nowMs = undefined } = {}) {
    const cfg = store.getConfig();
    const anchor = store.getActiveQuotaAnchor?.() || null;
    const key = `${activeConvId}|${cfg.activeProfileId}|${cfg.tokenPool?.cacheDisplayMode}|${cfg.tokenPool?.showWeeklyInBar}|${cfg.tokenPool?.limit5hTokens}|${cfg.tokenPool?.windowResetAtMs}|${anchor?.syncedAtMs || 0}|${anchor?.source || ""}`;
    const now = Date.now();
    if (!force && cachedTelemetry && cachedTelemetryKey === key && (now - cachedTelemetryAt) < 2500) {
      return cachedTelemetry;
    }
    if (!force && telemetryInFlight && cachedTelemetryKey === key) {
      return telemetryInFlight;
    }
    cachedTelemetryKey = key;
    const p = collectTelemetry({
      conversationsDir,
      tokenPool: cfg.tokenPool,
      quotaAnchor: anchor,
      activeConvId,
      ...(nowMs !== undefined ? { nowMs } : {})
    }).then((summary) => {
      cachedTelemetry = summary;
      cachedTelemetryAt = Date.now();
      return summary;
    }).finally(() => {
      if (telemetryInFlight === p) telemetryInFlight = null;
    });
    telemetryInFlight = p;
    return p;
  }

  let server = null;
  let sdkHandler = null;
  if (!disableSdk && port !== 0) {
    try {
      const sdk = await import("sidecar_sdk");
      const app = new sdk.SidecarApp();
      app.page("/", () => sdk.Response.html("<html></html>"));
      server = await app.run();
      const listeners = server.listeners("request");
      if (listeners.length > 0) {
        sdkHandler = listeners[0];
        server.removeAllListeners("request");
      }
    } catch {
      server = null;
      sdkHandler = null;
    }
  }

  function broadcast(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of sseClients) {
      client.write(payload);
    }
  }

  function isAuthorized(req) {
    const origin = req.headers.origin || "";
    if (!isAllowedOrigin(origin)) return false;
    const auth = req.headers.authorization || "";
    return auth === `Bearer ${sessionToken}`;
  }

  async function handleRequest(req, res) {
    try {
      applyCorsHeaders(req, res);
      if (req.method === "OPTIONS") {
        res.writeHead(204, { "Cache-Control": "no-store" });
        return res.end();
      }

      const url = new URL(req.url, `http://${host}`);
      const pathname = url.pathname;

      if (pathname === "/preload.js" || pathname.startsWith("/_sidecar/")) {
        if (sdkHandler) {
          return sdkHandler(req, res);
        }
        if (pathname === "/preload.js") {
          res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" });
          return res.end("window.sidecar = window.sidecar || {};");
        }
        return sendJson(res, 200, { views: [{ path: "/", title: "AntiCustom Studio" }] }, req);
      }

      if (req.method === "GET" && pathname === "/api/health") {
        const cdpStatus = cdpBridge?.getStatus?.() || {
          connected: Boolean(cdpBridge?.isConnected?.()),
          state: "inactive",
          attachedCount: 0,
          port: 0,
          portFileFound: false,
          lastError: ""
        };
        return sendJson(res, 200, {
          ok: true,
          version: "0.1.0",
          cdpConnected: Boolean(cdpBridge?.isConnected?.()),
          cdpStatus,
          sessionToken
        });
      }

      if (req.method === "GET" && pathname === "/api/cdp/status") {
        const cdpStatus = cdpBridge?.getStatus?.() || {
          connected: Boolean(cdpBridge?.isConnected?.()),
          state: "inactive",
          attachedCount: 0,
          port: 0,
          portFileFound: false,
          lastError: ""
        };
        return sendJson(res, 200, {
          ...cdpStatus,
          launcher: getCdpLauncherStatus()
        });
      }

      if (req.method === "POST" && pathname === "/api/cdp/enable") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const result = await enableCdpAndRestart({
          dataDir: store.dataDir,
          restart: body.restart !== false,
          dryRun: Boolean(body.dryRun || openFolderDryRun)
        });
        return sendJson(res, result.ok ? 200 : 400, result);
      }

      if (req.method === "POST" && pathname === "/api/studio/open-modal") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const opened = Boolean(await cdpBridge?.openStudioModal?.());
        return sendJson(res, 200, { ok: opened });
      }

      if (req.method === "POST" && pathname === "/api/lock/trigger") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const mode = body.mode === "hud" ? "hud" : "lock";
        const triggered = Boolean(await cdpBridge?.triggerLock?.(mode));
        return sendJson(res, 200, { ok: triggered, mode });
      }

      if (req.method === "POST" && pathname === "/api/chat/insert") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const inserted = Boolean(await cdpBridge?.insertPrompt?.(String(body.prompt || "")));
        return sendJson(res, 200, { ok: inserted });
      }

      if (req.method === "GET" && pathname === "/api/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive"
        });
        res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);
        sseClients.add(res);
        req.on("close", () => sseClients.delete(res));
        return;
      }

      if (req.method === "GET" && pathname === "/api/config") {
        const cfg = store.getConfig();
        return sendJson(res, 200, {
          ...sanitizeConfigForClient(cfg),
          themes: listThemes(),
          surfaces: listSurfaces(),
          fonts: listFonts(),
          galaxyFxModes: listGalaxyFxModes(),
          lockLayouts: listLockLayouts(),
          fxTypes: listFxTypes(),
          compiledCss: buildThemeCss(cfg.theme)
        });
      }

      if (req.method === "PATCH" && pathname === "/api/config") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const updated = sanitizeConfigForClient(await store.patchConfig(body));
        broadcast("config:updated", updated);
        await cdpBridge?.pushDelta?.(updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "POST" && pathname === "/api/config/reset") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const updated = sanitizeConfigForClient(await store.resetDefaults());
        broadcast("config:updated", updated);
        await cdpBridge?.pushDelta?.(updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "POST" && pathname === "/api/profile/switch") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const updated = sanitizeConfigForClient(await store.switchProfile(body.profileId));
        broadcast("config:updated", updated);
        await cdpBridge?.pushDelta?.(updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "PATCH" && pathname.startsWith("/api/profile/")) {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const profileId = pathname.slice("/api/profile/".length);
        const body = await readJsonBody(req);
        const updated = sanitizeConfigForClient(await store.updateProfile(profileId, body));
        broadcast("config:updated", updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "POST" && pathname === "/api/lock/pin") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        if (body.clear === true) {
          const updated = sanitizeConfigForClient(await store.setLockPinHashes("", ""));
          broadcast("config:updated", updated);
          return sendJson(res, 200, { ok: true, hasPin: false });
        }
        if (!validatePinFormat(body.pin)) {
          return sendJson(res, 400, { error: "PIN must be 4 to 32 characters" });
        }
        const { pinHash, pinSalt } = hashPin(body.pin);
        const updated = sanitizeConfigForClient(await store.setLockPinHashes(pinHash, pinSalt));
        broadcast("config:updated", updated);
        return sendJson(res, 200, { ok: true, hasPin: true });
      }

      if (req.method === "POST" && pathname === "/api/lock/verify") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const cfg = store.getConfig();
        const valid = verifyPin(String(body.pin || ""), cfg.lockScreen?.pinHash, cfg.lockScreen?.pinSalt);
        return sendJson(res, 200, { valid });
      }

      if (req.method === "POST" && pathname === "/api/audio/test") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const cfg = store.getConfig();
        const testAudioCfg = {
          ...cfg.audio,
          enabled: true,
          mode: body.mode || (cfg.audio.mode === "off" ? "tts" : cfg.audio.mode)
        };
        const result = triggerAudioNotification(testAudioCfg, {
          text: body.text || cfg.audio.completionText,
          dryRun: body.dryRun === true
        });
        return sendJson(res, 200, result);
      }

      if (req.method === "GET" && pathname === "/api/telemetry/summary") {
        const activeConvId = url.searchParams.get("convId") || cdpBridge?.getActiveConversationId?.() || "";
        const summary = await getTelemetrySummary({ activeConvId });
        return sendJson(res, 200, summary);
      }

      if (req.method === "POST" && pathname === "/api/telemetry/reset-window") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const updated = sanitizeConfigForClient(
          await store.patchConfig({ tokenPool: { windowResetAtMs: Date.now() } })
        );
        const activeConvId = cdpBridge?.getActiveConversationId?.() || "";
        const fresh = await getTelemetrySummary({ activeConvId, force: true });
        broadcast("config:updated", updated);
        await cdpBridge?.pushTelemetry?.(fresh);
        return sendJson(res, 200, { ok: true, config: updated, telemetry: fresh });
      }

      if (req.method === "POST" && pathname === "/api/quota/calibrate") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const nowMs = Date.now();
        let syncResult;
        if (typeof body.rawText === "string" && body.rawText.trim()) {
          const parsed = parseModelSettingsQuotaText(body.rawText, nowMs);
          if (!parsed) {
            return sendJson(res, 400, { error: "Không nhận diện được dữ liệu Quota từ nội dung đã dán." });
          }
          syncResult = await store.syncQuotaAnchor({
            source: "manual",
            groups: parsed.groups,
            fiveHour: parsed.primary.fiveHour,
            weekly: parsed.primary.weekly,
            syncedAtMs: nowMs
          });
        } else {
          const has5h = body.fiveHourPct !== undefined && body.fiveHourPct !== null && body.fiveHourPct !== "";
          const hasWeekly = body.weeklyPct !== undefined && body.weeklyPct !== null && body.weeklyPct !== "";
          if (!has5h && !hasWeekly) {
            return sendJson(res, 400, { error: "Vui lòng nhập ít nhất % Five Hour hoặc % Weekly." });
          }
          const fiveHourMs = parseDurationTextToMs(body.fiveHourRefreshText || "");
          const weeklyMs = parseDurationTextToMs(body.weeklyRefreshText || "");
          syncResult = await store.syncQuotaAnchor({
            source: "manual",
            fiveHour: has5h
              ? {
                  remainingPct: Math.max(0, Math.min(100, Number(body.fiveHourPct))),
                  refreshInText: String(body.fiveHourRefreshText || "").trim(),
                  resetAtMs: fiveHourMs > 0 ? nowMs + fiveHourMs : 0
                }
              : null,
            weekly: hasWeekly
              ? {
                  remainingPct: Math.max(0, Math.min(100, Number(body.weeklyPct))),
                  refreshInText: String(body.weeklyRefreshText || "").trim(),
                  resetAtMs: weeklyMs > 0 ? nowMs + weeklyMs : 0
                }
              : null,
            syncedAtMs: nowMs
          });
        }

        const updated = sanitizeConfigForClient(store.getConfig());
        const activeConvId = cdpBridge?.getActiveConversationId?.() || "";
        const fresh = await getTelemetrySummary({ activeConvId, force: true, nowMs });
        broadcast("config:updated", updated);
        broadcast("telemetry:updated", fresh);
        await cdpBridge?.pushTelemetry?.(fresh);
        return sendJson(res, 200, { ok: true, ...syncResult, config: updated, telemetry: fresh });
      }

      if (req.method === "POST" && pathname === "/api/quota/account-switched") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const nowMs = Date.now();
        const anchor = await store.resetAccountQuota({ nowMs });
        const updated = sanitizeConfigForClient(store.getConfig());
        const activeConvId = cdpBridge?.getActiveConversationId?.() || "";
        const fresh = await getTelemetrySummary({ activeConvId, force: true, nowMs });
        broadcast("config:updated", updated);
        broadcast("telemetry:updated", fresh);
        await cdpBridge?.pushTelemetry?.(fresh);
        return sendJson(res, 200, { ok: true, anchor, config: updated, telemetry: fresh });
      }

      if (req.method === "GET" && pathname === "/api/system/environment") {
        const profile = await getEnvironmentProfile({
          dataDir: store.dataDir,
          workspaceDir,
          port: server.address()?.port || port,
          startedAt
        });
        return sendJson(res, 200, profile);
      }

      if (req.method === "GET" && pathname === "/api/system/diagnostics") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        const cdpPort = Number(process.env.AGY_CDP_PORT || 0);
        const [runtimes, cdpReachable] = await Promise.all([
          probeRuntimes({ forceRefresh }),
          cdpPort ? checkLoopbackPort(cdpPort) : Promise.resolve(false)
        ]);
        return sendJson(res, 200, {
          runtimes,
          sidecarPort: server.address()?.port || port,
          cdpReachable
        });
      }

      if (req.method === "GET" && pathname === "/api/system/health") {
        const snap = await getHealthSnapshot({ dataDir: store.dataDir, startedAt });
        const cfg = store.getConfig();
        return sendJson(res, 200, {
          ...snap,
          gpuSaverMode: Boolean(cfg.health?.gpuSaverMode)
        });
      }

      if (req.method === "POST" && pathname === "/api/system/gpu-saver") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const enabled = Boolean(body.enabled);
        const updated = sanitizeConfigForClient(
          await store.patchConfig({
            health: { gpuSaverMode: enabled },
            theme: { surfaceMode: enabled ? "pure-solid" : "liquid-glass" },
            lockScreen: { fxDensity: enabled ? "low" : "medium" },
            media: { pauseWhenHidden: true }
          })
        );
        broadcast("config:updated", updated);
        await cdpBridge?.pushDelta?.(updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "POST" && pathname === "/api/system/purge-cache") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const result = await purgeSafeCache({ dataDir: store.dataDir, media });
        return sendJson(res, 200, result);
      }

      if (req.method === "POST" && pathname === "/api/system/open-folder") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const target = resolveOpenFolderTarget(body.key, { dataDir: store.dataDir, workspaceDir });
        if (!target) {
          return sendJson(res, 400, { error: "Invalid folder key" });
        }
        await fsp.mkdir(target, { recursive: true });
        if (openFolderDryRun || body.dryRun === true || process.platform !== "win32") {
          return sendJson(res, 200, { opened: false, dryRun: true, target });
        }
        const child = spawn("explorer.exe", [target], { detached: true, stdio: "ignore", windowsHide: true });
        child.unref?.();
        return sendJson(res, 200, { opened: true, target });
      }

      if (req.method === "GET" && pathname === "/api/backup/list") {
        return sendJson(res, 200, { snapshots: await backupManager.listSnapshots() });
      }

      if (req.method === "POST" && pathname === "/api/backup/create") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const snap = await backupManager.createSnapshot();
        return sendJson(res, 201, snap);
      }

      if (req.method === "GET" && pathname === "/api/backup/export") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const bundle = await backupManager.exportBundle();
        return sendJson(res, 200, bundle);
      }

      if (req.method === "POST" && pathname === "/api/backup/restore") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const result = body.id
          ? await backupManager.restoreSnapshot(body.id)
          : await backupManager.restoreFromBundle(body.bundle);
        const updated = sanitizeConfigForClient(store.getConfig());
        broadcast("config:updated", updated);
        await cdpBridge?.pushDelta?.(updated);
        return sendJson(res, 200, { ...result, config: updated });
      }

      if (req.method === "DELETE" && pathname.startsWith("/api/backup/")) {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const id = decodeURIComponent(pathname.slice("/api/backup/".length));
        const deleted = await backupManager.deleteSnapshot(id);
        return sendJson(res, 200, { deleted });
      }

      if (req.method === "GET" && pathname === "/api/catalog/skills") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        const allSkills = await scanLocalSkills({ skillsDir, forceRefresh });
        const result = searchSkills(allSkills, {
          query: url.searchParams.get("q") || "",
          offset: url.searchParams.get("offset") || 0,
          limit: url.searchParams.get("limit") || 50
        });
        return sendJson(res, 200, result);
      }

      if (req.method === "GET" && pathname === "/api/catalog/forms") {
        const category = url.searchParams.get("category") || "";
        const items = listForms({ category });
        return sendJson(res, 200, {
          total: items.length,
          categories: listFormCategories(),
          presets: listComboPresets(),
          items
        });
      }

      if (req.method === "GET" && pathname === "/api/catalog/rea") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        const tools = await scanReaTools({ reaDir, forceRefresh });
        return sendJson(res, 200, {
          total: tools.length,
          profiles: listReaProfiles(),
          tools
        });
      }

      if (req.method === "GET" && pathname === "/api/catalog/plugins") {
        const report = await scanInstalledPlugins({ pluginsDir });
        return sendJson(res, 200, report);
      }

      if (req.method === "GET" && pathname === "/api/i18n/glossary") {
        const cfg = store.getConfig();
        const defaults = getDefaultGlossary();
        const customTerms = cfg.i18n?.customTerms || {};
        return sendJson(res, 200, {
          enabled: Boolean(cfg.i18n?.enabled),
          defaults,
          customTerms,
          merged: mergeGlossary(customTerms)
        });
      }

      if (req.method === "POST" && pathname === "/api/project/scan") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const result = await scanProjectWorkspace(body.workspaceDir || workspaceDir);
        return sendJson(res, 200, result);
      }

      if (req.method === "POST" && pathname === "/api/prompt/compose") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const skills = Array.isArray(body.selectedSkills) ? body.selectedSkills : [];
        const form = body.selectedFormId ? getFormById(body.selectedFormId) : null;
        const reaProfile = listReaProfiles().find((p) => p.id === body.selectedReaProfileId) || null;
        const extraReaTools = Array.isArray(body.selectedReaTools) ? body.selectedReaTools : [];
        const constraints = String(body.customConstraints || "");
        const prompt = composePrompt({ skills, form, reaProfile, extraReaTools, constraints });

        if (body.save === true) {
          const updated = sanitizeConfigForClient(
            await store.patchConfig({
              promptStudio: {
                selectedSkills: skills,
                selectedFormId: body.selectedFormId || "",
                selectedReaProfileId: body.selectedReaProfileId || "",
                selectedReaTools: extraReaTools,
                customConstraints: constraints,
                injectViaHook: Boolean(body.injectViaHook),
                lastComposedPrompt: prompt
              }
            })
          );
          broadcast("config:updated", updated);
        }
        return sendJson(res, 200, { prompt, saved: body.save === true });
      }

      if (req.method === "GET" && pathname === "/api/media/list") {
        return sendJson(res, 200, { items: await media.listMedia() });
      }

      if (req.method === "POST" && pathname === "/api/media/upload") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const filename = decodeURIComponent(req.headers["x-filename"] || "upload.mp4");
        const buf = await readBinaryBody(req);
        const result = await media.saveUpload(filename, buf);
        broadcast("media:updated", result.item);
        return sendJson(res, 201, result);
      }

      if (req.method === "PATCH" && pathname.startsWith("/api/media/")) {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const id = pathname.slice("/api/media/".length);
        const body = await readJsonBody(req);
        const updated = await media.updateFlags(id, body);
        broadcast("media:updated", updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "DELETE" && pathname.startsWith("/api/media/")) {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const id = pathname.slice("/api/media/".length);
        const deleted = await media.deleteMedia(id);
        broadcast("media:updated", { deletedId: id });
        return sendJson(res, 200, { deleted });
      }

      if (req.method === "GET" && pathname.startsWith("/media/user/")) {
        const filename = decodeURIComponent(pathname.slice("/media/user/".length));
        const filePath = media.resolveSafePath("user", filename);
        const mime = media.getMimeType(filename) || "application/octet-stream";
        const stat = await fsp.stat(filePath);
        const range = req.headers.range;

        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (!match) return sendJson(res, 416, { error: "Invalid Range" });
          const start = match[1] ? Number(match[1]) : 0;
          const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
          res.writeHead(206, {
            "Content-Range": `bytes ${start}-${end}/${stat.size}`,
            "Accept-Ranges": "bytes",
            "Content-Length": end - start + 1,
            "Content-Type": mime,
            "Cache-Control": "public, max-age=86400"
          });
          return fs.createReadStream(filePath, { start, end, highWaterMark: 65536 }).pipe(res);
        }

        res.writeHead(200, {
          "Accept-Ranges": "bytes",
          "Content-Length": stat.size,
          "Content-Type": mime,
          "Cache-Control": "public, max-age=86400"
        });
        return fs.createReadStream(filePath, { highWaterMark: 65536 }).pipe(res);
      }

      if (req.method === "GET") {
        const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const target = path.resolve(WEB_DIR, rel);
        if (target.startsWith(WEB_DIR + path.sep) && fs.existsSync(target)) {
          const ext = path.extname(target);
          if (rel === "index.html") {
            const gatewayToken = url.searchParams.get("token")
              || url.searchParams.get("_sidecar_token")
              || process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN
              || "";
            const rawHtml = await fsp.readFile(target, "utf8");
            const html = injectGatewayTokenIntoHtml(rawHtml, gatewayToken);
            res.writeHead(200, {
              "Content-Type": STATIC_MIME[ext],
              "Cache-Control": "no-store"
            });
            return res.end(html);
          }
          res.writeHead(200, {
            "Content-Type": STATIC_MIME[ext] || "application/octet-stream",
            "Cache-Control": "no-store"
          });
          return fs.createReadStream(target).pipe(res);
        }
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
  }

  if (server) {
    server.on("request", handleRequest);
  } else {
    server = http.createServer(handleRequest);
    await new Promise((resolve) => server.listen(port, host, resolve));
  }
  const actualPort = server.address().port;

  return {
    port: actualPort,
    sessionToken,
    close: () =>
      new Promise((resolve) => {
        for (const client of sseClients) client.end();
        server.close(resolve);
      })
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dataDir = process.env.PLUGIN_DATA || path.resolve(import.meta.dirname, "../../data");
  const conversationsDir = getDefaultConversationsDir();
  const store = await createStore(dataDir);
  const media = await createMediaManager(dataDir);

  let latestTelemetry = null;
  let activePort = 0;

  const cdpBridge = createCdpBridge({
    getSnapshot: () => sanitizeConfigForClient(store.getConfig()),
    getTelemetry: () => latestTelemetry,
    getMediaInfo: (cfg) => {
      const id = cfg?.media?.activeId;
      if (!id) return null;
      const item = (media.listMediaSync?.() || []).find((m) => m.id === id);
      if (!item || !activePort) return null;
      return {
        id: item.id,
        kind: item.kind,
        url: `http://127.0.0.1:${activePort}/media/user/${encodeURIComponent(item.filename)}`
      };
    },
    getGlossary: (cfg) => mergeGlossary(cfg?.i18n?.customTerms || {}),
    getSidecarPort: () => activePort,
    onInvoke: async (payload) => {
      if (payload?.action === "verifyPin") {
        const cfg = store.getConfig();
        return { valid: verifyPin(String(payload.pin || ""), cfg.lockScreen?.pinHash, cfg.lockScreen?.pinSalt) };
      }
      if (payload?.action === "syncQuotaDom") {
        const nowMs = Date.now();
        const parsed = parseModelSettingsQuotaText(String(payload.rawText || ""), nowMs);
        if (!parsed) return { ok: false, reason: "no_quota_found" };
        const res = await store.syncQuotaAnchor({
          source: "dom-sync",
          groups: parsed.groups,
          fiveHour: parsed.primary.fiveHour,
          weekly: parsed.primary.weekly,
          syncedAtMs: nowMs
        });
        const activeConvId = cdpBridge.getActiveConversationId?.() || "";
        latestTelemetry = await collectTelemetry({
          conversationsDir,
          tokenPool: store.getConfig().tokenPool,
          quotaAnchor: res.anchor,
          activeConvId,
          nowMs
        });
        await cdpBridge.pushTelemetry(latestTelemetry);
        return { ok: true, accountSwitched: res.accountSwitched, switchReason: res.switchReason };
      }
      return { ok: true };
    }
  });

  const srv = await startStudioServer({ store, media, conversationsDir, cdpBridge });
  activePort = srv.port;
  cdpBridge.startPolling(2500);

  let lastTelemetrySig = "";
  let telemetryTickBusy = false;
  const refreshTelemetryTick = async () => {
    if (telemetryTickBusy) return;
    telemetryTickBusy = true;
    try {
      const activeConvId = (await cdpBridge.refreshActiveConversationId?.()) || cdpBridge.getActiveConversationId?.() || "";
      latestTelemetry = await collectTelemetry({
        conversationsDir,
        tokenPool: store.getConfig().tokenPool,
        quotaAnchor: store.getActiveQuotaAnchor(),
        activeConvId
      });
      const sig = `${latestTelemetry.window5h.remainingPct}:${latestTelemetry.windowWeekly.remainingPct}:${latestTelemetry.speed.tokPerSec}:${latestTelemetry.cache.displayPct}:${latestTelemetry.context.pct}:${latestTelemetry.activeConvId || ""}`;
      if (cdpBridge.isConnected() && sig !== lastTelemetrySig) {
        lastTelemetrySig = sig;
        await cdpBridge.pushTelemetry(latestTelemetry);
      }
    } catch {
      // Ignore transient telemetry read errors
    } finally {
      telemetryTickBusy = false;
    }
  };
  setTimeout(() => { void refreshTelemetryTick(); }, 100).unref?.();
  const telemetryTimer = setInterval(() => {
    void refreshTelemetryTick();
  }, 4000);
  telemetryTimer.unref?.();

  const shutdown = async () => {
    clearInterval(telemetryTimer);
    await cdpBridge.stop().catch(() => {});
    await srv.close().catch(() => {});
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown());
  process.once("SIGINT", () => void shutdown());

  console.log(`[AntiCustom Studio] listening on http://127.0.0.1:${srv.port}`);
}
