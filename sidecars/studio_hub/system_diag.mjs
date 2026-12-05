import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";

let runtimeCache = { at: 0, items: null };
const RUNTIME_CACHE_TTL_MS = 60 * 1000;

export function probeTool(cmd, args = ["--version"], { timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    try {
      execFile(
        cmd,
        args,
        { timeout: timeoutMs, windowsHide: true, shell: false },
        (err, stdout, stderr) => {
          const combined = `${stdout || ""}\n${stderr || ""}`.trim();
          const firstLine = combined
            .split(/\r?\n/)
            .map((l) => l.trim())
            .find(Boolean) || "";
          const version = firstLine.slice(0, 120);
          if (err) {
            resolve({ ok: false, version: "", error: err.code || err.message || "failed" });
            return;
          }
          resolve({ ok: true, version, error: "" });
        }
      );
    } catch (err) {
      resolve({ ok: false, version: "", error: err?.message || "failed" });
    }
  });
}

export async function probeRuntimes({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && runtimeCache.items && now - runtimeCache.at < RUNTIME_CACHE_TTL_MS) {
    return structuredClone(runtimeCache.items);
  }

  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const specs = [
    { id: "node", label: "Node.js", cmd: process.execPath, args: ["--version"] },
    { id: "npm", label: "npm", cmd: npmCmd, args: ["--version"] },
    { id: "cargo", label: "Rust / Cargo", cmd: "cargo", args: ["--version"] },
    { id: "python", label: "Python", cmd: "python", args: ["--version"] },
    { id: "git", label: "Git", cmd: "git", args: ["--version"] },
    { id: "agy", label: "Antigravity CLI (agy)", cmd: "agy", args: ["--version"] }
  ];

  const items = await Promise.all(
    specs.map(async (s) => {
      const res = await probeTool(s.cmd, s.args);
      return { id: s.id, label: s.label, ok: res.ok, version: res.version };
    })
  );

  runtimeCache = { at: now, items };
  return structuredClone(items);
}

export async function getEnvironmentProfile({
  dataDir,
  workspaceDir,
  port = 0,
  startedAt = Date.now()
} = {}) {
  const localAppData = process.env.LOCALAPPDATA || "";
  const antigravityInstallDir = localAppData
    ? path.join(localAppData, "Programs", "Antigravity")
    : "";
  let antigravityVersion = "Không xác định";
  if (antigravityInstallDir) {
    try {
      const raw = await fs.readFile(path.join(antigravityInstallDir, "version"), "utf8");
      if (raw.trim()) antigravityVersion = raw.trim();
    } catch {
      // Keep fallback
    }
  }

  const geminiRoot = path.join(os.homedir(), ".gemini");
  const configDir = path.join(geminiRoot, "config");

  return {
    platform: `${process.platform} (${os.release()})`,
    arch: process.arch,
    nodeVersion: process.version,
    antigravityVersion,
    antigravityInstallDir,
    configDir,
    pluginsDir: path.join(configDir, "plugins"),
    skillsDir: path.join(configDir, "skills"),
    dataDir: dataDir || "",
    workspaceDir: workspaceDir || "",
    sidecarPort: Number(port) || 0,
    cdpPortConfigured: Number(process.env.AGY_CDP_PORT || 0),
    uptimeSec: Math.max(0, Math.round((Date.now() - startedAt) / 1000))
  };
}

async function sumDirStats(dirPath) {
  let bytes = 0;
  let files = 0;
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const e of entries) {
      if (!e.isFile()) continue;
      try {
        const st = await fs.stat(path.join(dirPath, e.name));
        bytes += st.size;
        files += 1;
      } catch {
        // Skip disappearing file
      }
    }
  } catch {
    // Directory may not exist yet
  }
  return { bytes, files };
}

export async function getHealthSnapshot({ dataDir, startedAt = Date.now() } = {}) {
  const mem = process.memoryUsage();
  const mediaStats = await sumDirStats(path.join(dataDir, "user_media"));
  const backupStats = await sumDirStats(path.join(dataDir, "backups"));

  let tmpFiles = 0;
  try {
    const rootEntries = await fs.readdir(dataDir, { withFileTypes: true });
    tmpFiles = rootEntries.filter((e) => e.isFile() && e.name.includes(".tmp.")).length;
  } catch {
    tmpFiles = 0;
  }

  return {
    rssMB: Number((mem.rss / (1024 * 1024)).toFixed(1)),
    heapUsedMB: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
    heapTotalMB: Number((mem.heapTotal / (1024 * 1024)).toFixed(1)),
    uptimeSec: Math.max(0, Math.round((Date.now() - startedAt) / 1000)),
    mediaBytes: mediaStats.bytes,
    mediaFiles: mediaStats.files,
    backupBytes: backupStats.bytes,
    tmpFiles
  };
}

export async function purgeSafeCache({ dataDir, media }) {
  let removedTmp = 0;
  let removedOrphans = 0;
  let freedBytes = 0;

  try {
    const rootEntries = await fs.readdir(dataDir, { withFileTypes: true });
    for (const e of rootEntries) {
      if (!e.isFile() || !e.name.includes(".tmp.")) continue;
      const full = path.join(dataDir, e.name);
      try {
        const st = await fs.stat(full);
        await fs.unlink(full);
        removedTmp += 1;
        freedBytes += st.size;
      } catch {
        // Ignore
      }
    }
  } catch {
    // Ignore
  }

  const userMediaDir = path.join(dataDir, "user_media");
  const indexed = new Set((await media.listMedia()).map((m) => m.filename));
  try {
    const mediaEntries = await fs.readdir(userMediaDir, { withFileTypes: true });
    for (const e of mediaEntries) {
      if (!e.isFile() || indexed.has(e.name)) continue;
      const full = path.join(userMediaDir, e.name);
      try {
        const st = await fs.stat(full);
        await fs.unlink(full);
        removedOrphans += 1;
        freedBytes += st.size;
      } catch {
        // Ignore
      }
    }
  } catch {
    // Ignore
  }

  return { removedTmp, removedOrphans, freedBytes };
}

export function checkLoopbackPort(port, timeoutMs = 300) {
  const num = Number(port);
  if (!num || num <= 0 || num > 65535) return Promise.resolve(false);

  return new Promise((resolve) => {
    const sock = net.connect({ host: "127.0.0.1", port: num });
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => finish(true));
    sock.once("timeout", () => finish(false));
    sock.once("error", () => finish(false));
  });
}

export function resolveOpenFolderTarget(key, { dataDir, workspaceDir } = {}) {
  const configDir = path.join(os.homedir(), ".gemini", "config");
  const map = {
    data: dataDir ? path.resolve(dataDir) : null,
    media: dataDir ? path.resolve(dataDir, "user_media") : null,
    backups: dataDir ? path.resolve(dataDir, "backups") : null,
    workspace: workspaceDir ? path.resolve(workspaceDir) : null,
    plugins: path.join(configDir, "plugins"),
    skills: path.join(configDir, "skills")
  };
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
}
