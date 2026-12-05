import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const BACKUP_FORMAT = "anti-custom-studio-backup";
const MAX_SNAPSHOTS = 10;
const ID_PATTERN = /^acs-backup-[\w-]+\.json$/;

function computePayloadSha256(payload) {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function formatStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    "-",
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds())
  ].join("");
}

async function writeAtomicJson(filePath, data) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

export function createBackupManager({ dataDir, store, media }) {
  const backupsDir = path.resolve(dataDir, "backups");

  function resolveSnapshotPath(id) {
    if (typeof id !== "string" || !ID_PATTERN.test(id)) {
      throw new Error("Invalid snapshot ID");
    }
    const resolved = path.resolve(backupsDir, id);
    if (!resolved.startsWith(backupsDir + path.sep)) {
      throw new Error("Invalid snapshot path");
    }
    return resolved;
  }

  async function exportBundle() {
    const config = store.getConfig();
    if (config.lockScreen) {
      delete config.lockScreen.pinHash;
      delete config.lockScreen.pinSalt;
    }
    const payload = {
      config,
      mediaIndex: await media.listMedia()
    };
    return {
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      appVersion: "0.1.0",
      payload,
      sha256: computePayloadSha256(payload)
    };
  }

  function validateBundle(bundle) {
    if (!bundle || typeof bundle !== "object") {
      return { valid: false, reason: "Invalid bundle object" };
    }
    if (bundle.format !== BACKUP_FORMAT) {
      return { valid: false, reason: "Unsupported backup format" };
    }
    if (bundle.schemaVersion !== 1) {
      return { valid: false, reason: "Unsupported schemaVersion" };
    }
    if (!bundle.payload || typeof bundle.payload !== "object" || !bundle.payload.config) {
      return { valid: false, reason: "Missing payload config" };
    }
    const expected = computePayloadSha256(bundle.payload);
    if (bundle.sha256 !== expected) {
      return { valid: false, reason: "SHA-256 checksum mismatch" };
    }
    return { valid: true, reason: "" };
  }

  async function rotateSnapshots() {
    let files = [];
    try {
      const entries = await fs.readdir(backupsDir, { withFileTypes: true });
      for (const e of entries) {
        if (!e.isFile() || !ID_PATTERN.test(e.name)) continue;
        const full = path.join(backupsDir, e.name);
        const st = await fs.stat(full);
        files.push({ name: e.name, full, mtimeMs: st.mtimeMs });
      }
    } catch {
      return;
    }
    files.sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));
    for (const old of files.slice(MAX_SNAPSHOTS)) {
      try {
        await fs.unlink(old.full);
      } catch {
        // Ignore
      }
    }
  }

  async function createSnapshot() {
    await fs.mkdir(backupsDir, { recursive: true });
    const bundle = await exportBundle();
    const rand = crypto.randomBytes(2).toString("hex");
    const id = `acs-backup-${formatStamp()}-${rand}.json`;
    const filePath = resolveSnapshotPath(id);
    await writeAtomicJson(filePath, bundle);
    const st = await fs.stat(filePath);
    await rotateSnapshots();
    return {
      id,
      createdAt: bundle.createdAt,
      sizeBytes: st.size,
      sha256: bundle.sha256
    };
  }

  async function listSnapshots() {
    let entries = [];
    try {
      entries = await fs.readdir(backupsDir, { withFileTypes: true });
    } catch {
      return [];
    }

    const list = [];
    for (const e of entries) {
      if (!e.isFile() || !ID_PATTERN.test(e.name)) continue;
      const full = path.join(backupsDir, e.name);
      try {
        const st = await fs.stat(full);
        const raw = await fs.readFile(full, "utf8");
        const bundle = JSON.parse(raw);
        const check = validateBundle(bundle);
        list.push({
          id: e.name,
          createdAt: bundle.createdAt || new Date(st.mtimeMs).toISOString(),
          sizeBytes: st.size,
          sha256: String(bundle.sha256 || ""),
          valid: check.valid,
          mtimeMs: st.mtimeMs
        });
      } catch {
        list.push({
          id: e.name,
          createdAt: "",
          sizeBytes: 0,
          sha256: "",
          valid: false,
          mtimeMs: 0
        });
      }
    }

    list.sort((a, b) => b.mtimeMs - a.mtimeMs || b.id.localeCompare(a.id));
    return list.map(({ mtimeMs: _m, ...rest }) => rest);
  }

  async function restoreFromBundle(bundle) {
    const check = validateBundle(bundle);
    if (!check.valid) {
      throw new Error(check.reason);
    }
    const safety = await createSnapshot();
    await store.replaceConfig(bundle.payload.config);
    return {
      restored: true,
      safetySnapshotId: safety.id,
      mediaIndexRestored: false
    };
  }

  async function restoreSnapshot(id) {
    const filePath = resolveSnapshotPath(id);
    const bundle = JSON.parse(await fs.readFile(filePath, "utf8"));
    return restoreFromBundle(bundle);
  }

  async function deleteSnapshot(id) {
    const filePath = resolveSnapshotPath(id);
    try {
      await fs.unlink(filePath);
      return true;
    } catch (err) {
      if (err.code === "ENOENT") return false;
      throw err;
    }
  }

  return {
    backupsDir,
    exportBundle,
    validateBundle,
    createSnapshot,
    listSnapshots,
    restoreFromBundle,
    restoreSnapshot,
    deleteSnapshot
  };
}
