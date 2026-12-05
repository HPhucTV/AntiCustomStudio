import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStore } from "../sidecars/studio_hub/store.mjs";
import { createMediaManager } from "../sidecars/studio_hub/media_manager.mjs";
import {
  probeTool,
  getHealthSnapshot,
  purgeSafeCache,
  resolveOpenFolderTarget
} from "../sidecars/studio_hub/system_diag.mjs";
import { createBackupManager } from "../sidecars/studio_hub/backup_manager.mjs";

test("probeTool returns ok for node and ok:false without throwing for missing binary", async () => {
  const ok = await probeTool(process.execPath, ["--version"]);
  assert.equal(ok.ok, true);
  assert.ok(ok.version.startsWith("v"));

  const bad = await probeTool("definitely-nonexistent-binary-acs-test", ["--version"]);
  assert.equal(bad.ok, false);
  assert.ok(bad.error);
});

test("getHealthSnapshot and purgeSafeCache remove tmp/orphan files while keeping indexed media and backups", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-health-"));
  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const backup = createBackupManager({ dataDir: dir, store, media });

  const saved = await media.saveUpload("keep.png", Buffer.from("indexed-png"));
  await backup.createSnapshot();

  // Create orphan media and tmp file
  await fs.writeFile(path.join(dir, "user_media", "orphan.png"), Buffer.from("orphan-bytes"));
  await fs.writeFile(path.join(dir, "studio_config.json.tmp.999.abcd"), "tmp", "utf8");

  const snap = await getHealthSnapshot({ dataDir: dir });
  assert.equal(snap.mediaFiles, 2);
  assert.equal(snap.tmpFiles, 1);
  assert.ok(snap.backupBytes > 0);

  const purged = await purgeSafeCache({ dataDir: dir, media });
  assert.equal(purged.removedTmp, 1);
  assert.equal(purged.removedOrphans, 1);
  assert.ok(purged.freedBytes > 0);

  // Indexed media and backups remain intact
  const remainingMedia = await fs.readdir(path.join(dir, "user_media"));
  assert.deepEqual(remainingMedia, [saved.item.filename]);
  assert.equal((await backup.listSnapshots()).length, 1);

  await fs.rm(dir, { recursive: true, force: true });
});

test("resolveOpenFolderTarget enforces whitelist and rejects traversal", () => {
  const dataDir = path.join(os.tmpdir(), "acs-data");
  const workspaceDir = path.join(os.tmpdir(), "acs-ws");
  assert.equal(resolveOpenFolderTarget("data", { dataDir, workspaceDir }), path.resolve(dataDir));
  assert.equal(resolveOpenFolderTarget("backups", { dataDir, workspaceDir }), path.resolve(dataDir, "backups"));
  assert.equal(resolveOpenFolderTarget("../../Windows", { dataDir, workspaceDir }), null);
  assert.equal(resolveOpenFolderTarget("unknown", { dataDir, workspaceDir }), null);
});

test("backup_manager validates SHA-256, preserves PIN on restore, strips PIN from export, and rotates to <=10", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-bak-"));
  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const backup = createBackupManager({ dataDir: dir, store, media });

  await store.setLockPinHashes("realHash123", "realSalt456");
  await store.patchConfig({ theme: { id: "cyber-neon" } });

  const exported = await backup.exportBundle();
  assert.equal(exported.payload.config.lockScreen.pinHash, undefined);
  assert.equal(exported.payload.config.lockScreen.pinSalt, undefined);
  assert.equal(backup.validateBundle(exported).valid, true);

  const badBundle = structuredClone(exported);
  badBundle.payload.config.theme.id = "tampered";
  assert.equal(backup.validateBundle(badBundle).valid, false);

  const snap1 = await backup.createSnapshot();
  let list = await backup.listSnapshots();
  assert.equal(list.length, 1);
  assert.equal(list[0].valid, true);

  // Tamper snapshot file on disk -> list reports valid:false
  const snapPath = path.join(backup.backupsDir, snap1.id);
  const raw = JSON.parse(await fs.readFile(snapPath, "utf8"));
  raw.payload.config.theme.id = "corrupted";
  await fs.writeFile(snapPath, JSON.stringify(raw), "utf8");
  list = await backup.listSnapshots();
  assert.equal(list[0].valid, false);

  // Path traversal rejected
  await assert.rejects(() => backup.restoreSnapshot("../evil.json"), /Invalid snapshot ID/);

  // Restore valid exported bundle after changing theme, verify existing PIN preserved
  await store.patchConfig({ theme: { id: "tokyo-night" } });
  const restored = await backup.restoreFromBundle(exported);
  assert.equal(restored.restored, true);
  assert.equal(store.getConfig().theme.id, "cyber-neon");
  assert.equal(store.getConfig().lockScreen.pinHash, "realHash123");
  assert.equal(store.getConfig().lockScreen.pinSalt, "realSalt456");

  // Rotation keeps <= 10 snapshots
  for (let i = 0; i < 12; i++) {
    await backup.createSnapshot();
  }
  assert.ok((await backup.listSnapshots()).length <= 10);

  await fs.rm(dir, { recursive: true, force: true });
});
