import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../sidecars/studio_hub/store.mjs";
import { createMediaManager } from "../sidecars/studio_hub/media_manager.mjs";
import { startStudioServer } from "../sidecars/studio_hub/server.mjs";
import { handleStopHook } from "../hooks/stop_notify.mjs";
import { evaluateBudgetHook } from "../hooks/pre_invocation_budget.mjs";

function pbVarint(fieldNum, val) {
  let v = BigInt(val);
  const out = [];
  let tag = BigInt((fieldNum << 3) | 0);
  while (tag >= 0x80n) { out.push(Number((tag & 0x7fn) | 0x80n)); tag >>= 7n; }
  out.push(Number(tag));
  while (v >= 0x80n) { out.push(Number((v & 0x7fn) | 0x80n)); v >>= 7n; }
  out.push(Number(v));
  return Buffer.from(out);
}
function pbBytes(fieldNum, buf) {
  let len = BigInt(buf.length);
  const out = [];
  let tag = BigInt((fieldNum << 3) | 2);
  while (tag >= 0x80n) { out.push(Number((tag & 0x7fn) | 0x80n)); tag >>= 7n; }
  out.push(Number(tag));
  while (len >= 0x80n) { out.push(Number((len & 0x7fn) | 0x80n)); len >>= 7n; }
  out.push(Number(len));
  return Buffer.concat([Buffer.from(out), buf]);
}

test("end-to-end Phase 1 workflow: boot -> SQLite telemetry -> upload -> switch profile -> patch tokenPool", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-e2e-"));
  const conversationsDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-e2e-db-"));
  const db = new DatabaseSync(path.join(conversationsDir, "conv-e2e.db"));
  db.exec("CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type TEXT, status TEXT, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER);");
  const nowSec = Math.floor(Date.now() / 1000);
  db.prepare("INSERT INTO steps VALUES (1, 'PLANNER_RESPONSE', 'DONE', ?)").run(pbBytes(1, pbVarint(1, nowSec)));
  const usage = Buffer.concat([pbVarint(2, 20000), pbVarint(3, 220), pbVarint(5, 80000)]);
  const m1 = Buffer.concat([pbBytes(4, usage), pbBytes(9, pbBytes(10, pbVarint(4, 1_000_000))), pbBytes(12, pbVarint(1, 2))]);
  const top = Buffer.concat([pbBytes(1, m1), pbVarint(2, 1)]);
  db.prepare("INSERT INTO gen_metadata VALUES (0, ?, ?)").run(top, top.length);
  db.close();

  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, conversationsDir, port: 0 });

  try {
    const base = `http://127.0.0.1:${srv.port}`;
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes("AntiCustom Studio"));

    const tel = await (await fetch(`${base}/api/telemetry/summary`)).json();
    assert.equal(tel.cache.latestPct, 80.0);
    assert.equal(tel.context.pct, 10.0);
    assert.equal(tel.speed.tokPerSec, 110.0);

    const upload = await fetch(`${base}/api/media/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${health.sessionToken}`,
        "X-Filename": "bg_2k.png"
      },
      body: Buffer.from("png-bytes")
    });
    assert.equal(upload.status, 201);

    const sw = await fetch(`${base}/api/profile/switch`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${health.sessionToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ profileId: "U3" })
    });
    assert.equal(sw.status, 200);

    const cfg = await (await fetch(`${base}/api/config`)).json();
    assert.equal(cfg.activeProfileId, "U3");
    assert.equal(cfg.theme.id, "prism-aurora");
    assert.ok(cfg.compiledCss.includes("--acs-aurora-left"));
  } finally {
    await srv.close();
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(conversationsDir, { recursive: true, force: true });
  }
});

test("end-to-end Phase 2 workflow: PIN set/verify -> lock layout -> audio test -> Stop hook debounce", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-e2e-p2-"));
  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, port: 0 });

  try {
    const base = `http://127.0.0.1:${srv.port}`;
    const { sessionToken } = await (await fetch(`${base}/api/health`)).json();

    const setPin = await fetch(`${base}/api/lock/pin`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pin: "8842" })
    });
    assert.equal((await setPin.json()).hasPin, true);

    const wrong = await (await fetch(`${base}/api/lock/verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pin: "1111" })
    })).json();
    assert.equal(wrong.valid, false);

    const right = await (await fetch(`${base}/api/lock/verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pin: "8842" })
    })).json();
    assert.equal(right.valid, true);

    await fetch(`${base}/api/config`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ lockScreen: { layoutId: "cyberpunk-hud", fxType: "aurora" } })
    });

    const cfg = await (await fetch(`${base}/api/config`)).json();
    assert.equal(cfg.lockScreen.layoutId, "cyberpunk-hud");
    assert.equal(cfg.lockScreen.pinHash, undefined);
    assert.equal(cfg.lockScreen.hasPin, true);

    const audioTest = await (await fetch(`${base}/api/audio/test`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ dryRun: true, text: "Phase 2 OK" })
    })).json();
    assert.equal(audioTest.triggered, true);

    await handleStopHook({
      payload: { conversationId: "c-p2", executionNum: 1, terminationReason: "NO_TOOL_CALL", fullyIdle: true },
      dataDir: dir,
      nowMs: 20000,
      dryRun: true
    });
    const st = JSON.parse(await fs.readFile(path.join(dir, "stop_state.json"), "utf8"));
    assert.equal(st.lastNotifiedAt, 20000);
  } finally {
    await srv.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("end-to-end Phase 3 workflow: forms 70 -> compose + save -> PreInvocation hook -> conflict scan", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-e2e-p3-"));
  const pluginsDir = path.join(dir, "plugins");
  await fs.mkdir(path.join(pluginsDir, "p1"), { recursive: true });
  await fs.mkdir(path.join(pluginsDir, "p2"), { recursive: true });
  await fs.writeFile(path.join(pluginsDir, "p1", "plugin.json"), JSON.stringify({ name: "dup" }), "utf8");
  await fs.writeFile(path.join(pluginsDir, "p2", "plugin.json"), JSON.stringify({ name: "dup" }), "utf8");

  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, pluginsDir, port: 0 });

  try {
    const base = `http://127.0.0.1:${srv.port}`;
    const { sessionToken } = await (await fetch(`${base}/api/health`)).json();

    const forms = await (await fetch(`${base}/api/catalog/forms`)).json();
    assert.equal(forms.total, 70);

    const comp = await (await fetch(`${base}/api/prompt/compose`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        selectedSkills: ["test-driven-development"],
        selectedFormId: "dev-01",
        selectedReaProfileId: "managed-runtimes",
        customConstraints: "Zero deps",
        injectViaHook: true,
        save: true
      })
    })).json();
    assert.equal(comp.saved, true);

    const hookOut = await evaluateBudgetHook({ dataDir: dir });
    assert.equal(hookOut.injectSteps.length, 1);
    assert.ok(hookOut.injectSteps[0].systemMessage.systemMessage.includes("Zero deps"));

    const plugRes = await (await fetch(`${base}/api/catalog/plugins`)).json();
    assert.equal(plugRes.total, 2);
    assert.equal(plugRes.conflicts.length, 1);
    assert.equal(plugRes.conflicts[0].type, "duplicate_plugin_name");
  } finally {
    await srv.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("end-to-end Phase 4 workflow: backup -> change theme -> restore by id -> purge cache", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-e2e-p4-"));
  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, openFolderDryRun: true, port: 0 });

  try {
    const base = `http://127.0.0.1:${srv.port}`;
    const { sessionToken } = await (await fetch(`${base}/api/health`)).json();

    await fetch(`${base}/api/config`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ theme: { id: "aurora-mesh" } })
    });

    const snap = await (await fetch(`${base}/api/backup/create`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}` }
    })).json();

    await fetch(`${base}/api/config`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ theme: { id: "tokyo-night" } })
    });

    const restored = await (await fetch(`${base}/api/backup/restore`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id: snap.id })
    })).json();
    assert.equal(restored.restored, true);
    assert.equal(restored.config.theme.id, "aurora-mesh");

    await fs.writeFile(path.join(dir, "studio_config.json.tmp.1234.aa"), "tmp", "utf8");
    const purged = await (await fetch(`${base}/api/system/purge-cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}` }
    })).json();
    assert.equal(purged.removedTmp, 1);
  } finally {
    await srv.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});
