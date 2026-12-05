import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStore } from "../sidecars/studio_hub/store.mjs";
import { createMediaManager } from "../sidecars/studio_hub/media_manager.mjs";
import { startStudioServer, isAllowedOrigin } from "../sidecars/studio_hub/server.mjs";

test("server enforces Bearer token, Origin guard, Range 206, and telemetry API", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-srv-"));
  const conversationsDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-srv-db-"));
  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, conversationsDir, openFolderDryRun: true, port: 0, host: "127.0.0.1" });

  try {
    const base = `http://127.0.0.1:${srv.port}`;

    assert.equal(isAllowedOrigin("plugin://anti-custom-studio"), true);
    assert.equal(isAllowedOrigin("http://127.0.0.1:47831"), true);
    assert.equal(isAllowedOrigin("https://evil.example"), false);

    // Unauthorized PATCH must return 401
    const unauth = await fetch(`${base}/api/config`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: { id: "tokyo-night" } })
    });
    assert.equal(unauth.status, 401);

    // Malicious Origin rejected even with Bearer token
    const badOrigin = await fetch(`${base}/api/config`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Origin": "https://evil.example",
        "Authorization": `Bearer ${srv.sessionToken}`
      },
      body: JSON.stringify({ theme: { id: "tokyo-night" } })
    });
    assert.equal(badOrigin.status, 401);

    // Authorized PATCH succeeds
    const authRes = await fetch(`${base}/api/config`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${srv.sessionToken}`
      },
      body: JSON.stringify({ theme: { id: "tokyo-night" } })
    });
    assert.equal(authRes.status, 200);
    const body = await authRes.json();
    assert.equal(body.theme.id, "tokyo-night");

    // Telemetry endpoint returns structured metrics
    const telRes = await fetch(`${base}/api/telemetry/summary`);
    assert.equal(telRes.status, 200);
    const tel = await telRes.json();
    assert.equal(tel.window5h.remainingPct, 100);
    assert.equal(tel.speed.tokPerSec, 0);

    // Quota manual calibration & account-switched reset endpoints
    const calRes = await fetch(`${base}/api/quota/calibrate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ fiveHourPct: 45, fiveHourRefreshText: "4 hours, 14 minutes", weeklyPct: 77, weeklyRefreshText: "3 days, 1 hour" })
    });
    assert.equal(calRes.status, 200);
    const calBody = await calRes.json();
    assert.equal(calBody.telemetry.window5h.remainingPct, 45);
    assert.equal(calBody.telemetry.windowWeekly.remainingPct, 77);
    assert.equal(calBody.telemetry.window5h.source, "manual");

    const swAccRes = await fetch(`${base}/api/quota/account-switched`, {
      method: "POST",
      headers: { Authorization: `Bearer ${srv.sessionToken}` }
    });
    assert.equal(swAccRes.status, 200);
    const swAccBody = await swAccRes.json();
    assert.equal(swAccBody.telemetry.window5h.remainingPct, 100);
    assert.equal(swAccBody.telemetry.window5h.source, "account-reset");

    // Upload & Range 206 test
    const saved = await media.saveUpload("clip.mp4", Buffer.from("0123456789ABCDEF"));
    const rangeRes = await fetch(`${base}/media/user/${saved.item.filename}`, {
      headers: { Range: "bytes=4-9" }
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get("content-range"), "bytes 4-9/16");
    assert.equal(await rangeRes.text(), "456789");

    // Lock PIN set/verify/clear & sanitized config check
    const setPin = await fetch(`${base}/api/lock/pin`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ pin: "2026" })
    });
    assert.equal((await setPin.json()).hasPin, true);

    const cfgAfterPin = await (await fetch(`${base}/api/config`)).json();
    assert.equal(cfgAfterPin.lockScreen.hasPin, true);
    assert.equal(cfgAfterPin.lockScreen.pinHash, undefined);
    assert.equal(cfgAfterPin.lockLayouts.length, 8);

    const badPin = await (await fetch(`${base}/api/lock/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ pin: "0000" })
    })).json();
    assert.equal(badPin.valid, false);

    const goodPin = await (await fetch(`${base}/api/lock/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ pin: "2026" })
    })).json();
    assert.equal(goodPin.valid, true);

    // Audio test dryRun
    const audioRes = await (await fetch(`${base}/api/audio/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ dryRun: true, text: "Test OK" })
    })).json();
    assert.equal(audioRes.triggered, true);
    assert.equal(audioRes.dryRun, true);

    // Phase 3 catalog & prompt compose routes
    const formsRes = await (await fetch(`${base}/api/catalog/forms`)).json();
    assert.equal(formsRes.total, 70);
    assert.equal(formsRes.presets.length, 6);

    const glossaryRes = await (await fetch(`${base}/api/i18n/glossary`)).json();
    assert.ok(Object.keys(glossaryRes.merged).length >= 50);

    const composeRes = await (await fetch(`${base}/api/prompt/compose`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({
        selectedSkills: ["brainstorming"],
        selectedFormId: "rea-02",
        selectedReaProfileId: "electron-js",
        customConstraints: "Zero dependencies",
        save: true
      })
    })).json();
    assert.equal(composeRes.saved, true);
    assert.ok(composeRes.prompt.includes("brainstorming"));
    assert.ok(composeRes.prompt.includes("Zero dependencies"));

    // Phase 4 system, health, gpu-saver, open-folder & backup routes
    const envRes = await (await fetch(`${base}/api/system/environment`)).json();
    assert.equal(envRes.nodeVersion, process.version);

    const diagRes = await (await fetch(`${base}/api/system/diagnostics`)).json();
    assert.ok(diagRes.runtimes.some((r) => r.id === "node" && r.ok === true));

    const healthRes = await (await fetch(`${base}/api/system/health`)).json();
    assert.ok(healthRes.rssMB > 0);

    const unauthGpu = await fetch(`${base}/api/system/gpu-saver`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true })
    });
    assert.equal(unauthGpu.status, 401);

    const gpuRes = await (await fetch(`${base}/api/system/gpu-saver`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ enabled: true })
    })).json();
    assert.equal(gpuRes.theme.surfaceMode, "pure-solid");
    assert.equal(gpuRes.health.gpuSaverMode, true);

    const openOk = await (await fetch(`${base}/api/system/open-folder`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ key: "backups" })
    })).json();
    assert.equal(openOk.dryRun, true);
    assert.ok(openOk.target.endsWith("backups"));

    const openBad = await fetch(`${base}/api/system/open-folder`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ key: "../../Windows" })
    });
    assert.equal(openBad.status, 400);

    const snap = await (await fetch(`${base}/api/backup/create`, {
      method: "POST",
      headers: { Authorization: `Bearer ${srv.sessionToken}` }
    })).json();
    assert.ok(snap.id.startsWith("acs-backup-"));

    const exp = await (await fetch(`${base}/api/backup/export`, {
      headers: { Authorization: `Bearer ${srv.sessionToken}` }
    })).json();
    assert.equal(exp.payload.config.lockScreen.pinHash, undefined);

    const listBak = await (await fetch(`${base}/api/backup/list`)).json();
    assert.equal(listBak.snapshots.length, 1);

    // Sidecar gateway CORS, preload.js, _sidecar/info, token injection, and CDP endpoints
    const optRes = await fetch(`${base}/api/config`, {
      method: "OPTIONS",
      headers: { Origin: "plugin://anti-custom-studio" }
    });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get("access-control-allow-origin"), "plugin://anti-custom-studio");

    const preloadRes = await fetch(`${base}/preload.js`);
    assert.equal(preloadRes.status, 200);
    assert.ok((await preloadRes.text()).includes("window.sidecar"));

    const sidecarInfo = await (await fetch(`${base}/_sidecar/info`)).json();
    assert.ok(Array.isArray(sidecarInfo.views));

    const htmlToken = await (await fetch(`${base}/?token=abc123`)).text();
    assert.ok(htmlToken.includes("./styles.css?token=abc123"));
    assert.ok(htmlToken.includes("./app.js?token=abc123"));

    const cdpStat = await (await fetch(`${base}/api/cdp/status`)).json();
    assert.equal(cdpStat.connected, false);

    const cdpEnableUnauth = await fetch(`${base}/api/cdp/enable`, { method: "POST" });
    assert.equal(cdpEnableUnauth.status, 401);

    const cdpEnableOk = await (await fetch(`${base}/api/cdp/enable`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${srv.sessionToken}` },
      body: JSON.stringify({ dryRun: true })
    })).json();
    assert.equal(cdpEnableOk.dryRun, true);

    const resetUnauth = await fetch(`${base}/api/telemetry/reset-window`, { method: "POST" });
    assert.equal(resetUnauth.status, 401);

    const resetOk = await (await fetch(`${base}/api/telemetry/reset-window`, {
      method: "POST",
      headers: { Authorization: `Bearer ${srv.sessionToken}` }
    })).json();
    assert.equal(resetOk.ok, true);
    assert.ok(resetOk.config.tokenPool.windowResetAtMs > 0);
  } finally {
    await srv.close();
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(conversationsDir, { recursive: true, force: true });
  }
});
