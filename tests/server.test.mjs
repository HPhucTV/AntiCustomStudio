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
  const brainDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-srv-brain-"));
  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, brainDir, port: 0, host: "127.0.0.1" });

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
    assert.equal(tel.compact.poolLabel, "5h 100%");
    assert.equal(tel.compact.speedLabel, "— tok/s");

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
  } finally {
    await srv.close();
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(brainDir, { recursive: true, force: true });
  }
});
