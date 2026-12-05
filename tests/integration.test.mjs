import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStore } from "../sidecars/studio_hub/store.mjs";
import { createMediaManager } from "../sidecars/studio_hub/media_manager.mjs";
import { startStudioServer } from "../sidecars/studio_hub/server.mjs";

test("end-to-end Phase 1 workflow: boot -> telemetry -> upload -> switch profile -> patch tokenPool", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-e2e-"));
  const brainDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-e2e-brain-"));
  const convDir = path.join(brainDir, "conv-e2e", ".system_generated", "logs");
  await fs.mkdir(convDir, { recursive: true });
  const nowStr = new Date().toISOString();
  await fs.writeFile(
    path.join(convDir, "transcript.jsonl"),
    [
      JSON.stringify({ step_index: 1, source: "USER", status: "DONE", created_at: new Date(Date.now() - 2000).toISOString() }),
      JSON.stringify({ step_index: 2, source: "MODEL", status: "DONE", created_at: nowStr, model: "gemini-4-hydrogen", input_tokens: 20000, cache_read_tokens: 80000, output_tokens: 220 })
    ].join("\n"),
    "utf8"
  );

  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, brainDir, port: 0 });

  try {
    const base = `http://127.0.0.1:${srv.port}`;
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes("AntiCustom Studio"));

    const tel = await (await fetch(`${base}/api/telemetry/summary`)).json();
    assert.equal(tel.cache.hitPct, 80.0);
    assert.equal(tel.context.fillPct, 10.0);
    assert.ok(tel.compact.speedLabel.includes("tok/s"));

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
    await fs.rm(brainDir, { recursive: true, force: true });
  }
});
