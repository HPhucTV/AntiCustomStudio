import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStore, sanitizeConfigForClient } from "../sidecars/studio_hub/store.mjs";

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
  assert.equal(cfg.tokenPool.limit5hTokens, 50000000);
  assert.equal(cfg.tokenPool.cacheReadWeight, 0.05);
  assert.equal(cfg.tokenPool.softGateEnabled, false);
  assert.equal(Object.keys(cfg.profiles).length, 8);
  assert.equal(cfg.profiles.U1.themeId, "prism-aurora");
  assert.equal(cfg.profiles.U1.avatarSize, 28);
  assert.equal(cfg.profiles.U1.avatarRadius, 50);
  assert.equal(cfg.profiles.U1.enableGreetingReplace, true);
  assert.equal(cfg.profiles.U8.avatarSize, 28);
  assert.equal(cfg.profiles.U8.avatarRadius, 50);
  assert.equal(cfg.profiles.U8.enableGreetingReplace, true);
  assert.equal(cfg.theme.galaxyFx, "auto");
  assert.equal(cfg.theme.prebakedGlass, true);
  assert.equal(cfg.theme.wideTableScroll, true);
  assert.equal(cfg.media.bgPosition, "center 30%");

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

test("store manages lockScreen/audio defaults and strips pinHash/pinSalt for clients", async () => {
  const dir = await makeTempDir();
  const store = await createStore(dir);
  const initial = store.getConfig();

  assert.equal(initial.lockScreen.layoutId, "macos-frosted");
  assert.equal(initial.lockScreen.fxType, "neon_rain");
  assert.equal(initial.audio.mode, "tts");
  assert.equal(initial.promptStudio.selectedReaProfileId, "mobile-android");
  assert.equal(initial.i18n.enabled, false);
  assert.equal(initial.health.gpuSaverMode, false);
  assert.equal(sanitizeConfigForClient(initial).lockScreen.hasPin, false);

  await store.patchConfig({ lockScreen: { pinHash: "evil", pinSalt: "evil", fxType: "aurora" } });
  assert.equal(store.getConfig().lockScreen.pinHash, "");
  assert.equal(store.getConfig().lockScreen.fxType, "aurora");

  await store.setLockPinHashes("abc123", "salt456");
  const clientView = sanitizeConfigForClient(store.getConfig());
  assert.equal(clientView.lockScreen.hasPin, true);
  assert.equal(clientView.lockScreen.pinHash, undefined);
  assert.equal(clientView.lockScreen.pinSalt, undefined);

  const replaced = await store.replaceConfig({
    theme: { id: "cyber-neon" },
    lockScreen: { pinHash: "forged", pinSalt: "forged" }
  });
  assert.equal(replaced.theme.id, "cyber-neon");
  assert.equal(replaced.lockScreen.pinHash, "abc123");
  assert.equal(replaced.lockScreen.pinSalt, "salt456");

  await fs.rm(dir, { recursive: true, force: true });
});

test("store migrates legacy 10M/0.1 tokenPool once while preserving custom limits", async () => {
  const dir = await makeTempDir();
  await fs.writeFile(
    path.join(dir, "studio_config.json"),
    JSON.stringify({ tokenPool: { limit5hTokens: 10000000, cacheReadWeight: 0.1 } }),
    "utf8"
  );
  const migrated = await createStore(dir);
  assert.equal(migrated.getConfig().tokenPool.limit5hTokens, 50000000);
  assert.equal(migrated.getConfig().tokenPool.cacheReadWeight, 0.05);
  assert.equal(migrated.getConfig().tokenPool.calibratedV2, true);

  await migrated.patchConfig({ tokenPool: { limit5hTokens: 25000000, cacheReadWeight: 0.2 } });
  const reloaded = await createStore(dir);
  assert.equal(reloaded.getConfig().tokenPool.limit5hTokens, 25000000);
  assert.equal(reloaded.getConfig().tokenPool.cacheReadWeight, 0.2);

  await fs.rm(dir, { recursive: true, force: true });
});
