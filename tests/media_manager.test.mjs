import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createMediaManager } from "../sidecars/studio_hub/media_manager.mjs";

test("blocks path traversal and rejects unsupported extensions", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-media-"));
  const mgr = await createMediaManager(dir);

  assert.throws(() => mgr.resolveSafePath("user", "../../Windows/System32/cmd.exe"), /Path traversal/);
  await assert.rejects(() => mgr.saveUpload("malware.exe", Buffer.from("MZ")), /Unsupported media type/);

  await fs.rm(dir, { recursive: true, force: true });
});

test("deduplicates uploads by MD5 and tracks +PL and lock flags", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-media-"));
  const mgr = await createMediaManager(dir);
  const bytes = Buffer.from("fake-mp4-binary-payload");

  const first = await mgr.saveUpload("anime_rain.mp4", bytes);
  const second = await mgr.saveUpload("duplicate_copy.mp4", bytes);

  assert.equal(first.item.kind, "video");
  assert.equal(first.deduplicated, false);
  assert.equal(second.deduplicated, true);
  assert.equal(second.item.id, first.item.id);

  const updated = await mgr.updateFlags(first.item.id, { inPlaylist: true, isLockScreen: true });
  assert.equal(updated.inPlaylist, true);
  assert.equal(updated.isLockScreen, true);

  await mgr.deleteMedia(first.item.id);
  assert.equal((await mgr.listMedia()).length, 0);
  await fs.rm(dir, { recursive: true, force: true });
});
