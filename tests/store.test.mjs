import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStore } from "../sidecars/studio_hub/store.mjs";

async function makeTempDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), "acs-store-"));
}

test("store initializes defaults with prism-aurora, tokenPool, and U1-U8 profiles", async () => {
  const dir = await makeTempDir();
  const store = await createStore(dir);
  const cfg = store.getConfig();

  assert.equal(cfg.schemaVersion, 1);
  assert.equal(cfg.activeProfileId, "U1");
  assert.equal(cfg.theme.id, "prism-aurora");
  assert.equal(cfg.tokenPool.limit5hTokens, 10000000);
  assert.equal(cfg.tokenPool.softGateEnabled, false);
  assert.equal(Object.keys(cfg.profiles).length, 8);
  assert.equal(cfg.profiles.U1.themeId, "prism-aurora");

  const updated = await store.patchConfig({
    theme: { id: "cyber-neon", opacity: 0.72 },
    tokenPool: { limit5hTokens: 1000000 }
  });
  assert.equal(updated.theme.id, "cyber-neon");
  assert.equal(updated.theme.opacity, 0.72);
  assert.equal(updated.tokenPool.limit5hTokens, 1000000);

  const reloaded = await createStore(dir);
  assert.equal(reloaded.getConfig().theme.id, "cyber-neon");
  assert.equal(reloaded.getConfig().tokenPool.limit5hTokens, 1000000);
  await fs.rm(dir, { recursive: true, force: true });
});

test("store switches U1-U8 profile and recovers from corrupt JSON", async () => {
  const dir = await makeTempDir();
  const store = await createStore(dir);
  await store.updateProfile("U2", { studioTitle: "Aurora Lab", operatorId: "#0099", themeId: "tokyo-night" });
  const switched = await store.switchProfile("U2");

  assert.equal(switched.activeProfileId, "U2");
  assert.equal(switched.profiles.U2.studioTitle, "Aurora Lab");
  assert.equal(switched.theme.id, "tokyo-night");

  await fs.writeFile(path.join(dir, "studio_config.json"), "{broken json", "utf8");
  const recovered = await createStore(dir);
  assert.equal(recovered.getConfig().activeProfileId, "U1");

  const files = await fs.readdir(dir);
  assert.ok(files.some((f) => f.startsWith("studio_config.corrupt.")));
  await fs.rm(dir, { recursive: true, force: true });
});
