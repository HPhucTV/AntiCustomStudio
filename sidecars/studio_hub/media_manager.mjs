import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const MIME_MAP = {
  ".mp4": { mime: "video/mp4", kind: "video" },
  ".webm": { mime: "video/webm", kind: "video" },
  ".png": { mime: "image/png", kind: "image" },
  ".jpg": { mime: "image/jpeg", kind: "image" },
  ".jpeg": { mime: "image/jpeg", kind: "image" },
  ".webp": { mime: "image/webp", kind: "image" }
};

export async function createMediaManager(dataDir) {
  const userMediaDir = path.resolve(dataDir, "user_media");
  const indexPath = path.resolve(dataDir, "media_index.json");
  await fs.mkdir(userMediaDir, { recursive: true });

  let items = [];
  try {
    items = JSON.parse(await fs.readFile(indexPath, "utf8"));
  } catch {
    items = [];
  }

  async function persist() {
    const tmp = `${indexPath}.tmp.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
    await fs.writeFile(tmp, JSON.stringify(items, null, 2), "utf8");
    await fs.rename(tmp, indexPath);
  }

  function resolveSafePath(scope, filename) {
    if (scope !== "user") {
      throw new Error(`Unsupported scope: ${scope}`);
    }
    const cleanName = path.basename(String(filename || ""));
    if (!cleanName || cleanName !== filename || filename.includes("..")) {
      throw new Error("Path traversal detected");
    }
    const resolved = path.resolve(userMediaDir, cleanName);
    if (!resolved.startsWith(userMediaDir + path.sep)) {
      throw new Error("Path traversal detected");
    }
    return resolved;
  }

  return {
    resolveSafePath,
    getMimeType(filename) {
      const ext = path.extname(String(filename || "")).toLowerCase();
      return MIME_MAP[ext]?.mime || null;
    },
    async listMedia() {
      return structuredClone(items);
    },
    listMediaSync() {
      return structuredClone(items);
    },
    async saveUpload(originalName, buffer) {
      const ext = path.extname(String(originalName || "")).toLowerCase();
      const meta = MIME_MAP[ext];
      if (!meta) {
        throw new Error(`Unsupported media type: ${ext}`);
      }
      const md5 = crypto.createHash("md5").update(buffer).digest("hex");
      const existing = items.find((i) => i.md5 === md5);
      if (existing) {
        return { deduplicated: true, item: structuredClone(existing) };
      }
      const base = path.basename(originalName, ext).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) || "media";
      const storedName = `${base}_${md5.slice(0, 8)}${ext}`;
      const targetPath = resolveSafePath("user", storedName);
      await fs.writeFile(targetPath, buffer);

      const item = {
        id: `med_${md5.slice(0, 12)}`,
        title: path.basename(originalName, ext),
        filename: storedName,
        scope: "user",
        kind: meta.kind,
        mime: meta.mime,
        size: buffer.byteLength,
        md5,
        inPlaylist: false,
        isLockScreen: false,
        createdAt: new Date().toISOString()
      };
      items.unshift(item);
      await persist();
      return { deduplicated: false, item: structuredClone(item) };
    },
    async updateFlags(id, flags) {
      const idx = items.findIndex((i) => i.id === id);
      if (idx < 0) {
        throw new Error(`Media not found: ${id}`);
      }
      if (typeof flags.inPlaylist === "boolean") items[idx].inPlaylist = flags.inPlaylist;
      if (typeof flags.isLockScreen === "boolean") items[idx].isLockScreen = flags.isLockScreen;
      await persist();
      return structuredClone(items[idx]);
    },
    async deleteMedia(id) {
      const idx = items.findIndex((i) => i.id === id);
      if (idx < 0) return false;
      const [removed] = items.splice(idx, 1);
      try {
        await fs.unlink(resolveSafePath("user", removed.filename));
      } catch {
        // File already absent
      }
      await persist();
      return true;
    }
  };
}
