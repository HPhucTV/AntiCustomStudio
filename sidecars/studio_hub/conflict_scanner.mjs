import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const ALLOWED_MANIFEST_KEYS = new Set([
  "name",
  "displayName",
  "version",
  "description",
  "logo",
  "suggestedPrompts",
  "author",
  "homepage",
  "repository",
  "disabled"
]);

export function getDefaultPluginsDir() {
  return path.join(os.homedir(), ".gemini", "config", "plugins");
}

export function stripJsonComments(raw) {
  const src = String(raw || "");
  let out = "";
  let inStr = false;
  let escaped = false;
  let inLine = false;
  let inBlock = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];

    if (inLine) {
      if (ch === "\n") {
        inLine = false;
        out += ch;
      }
      continue;
    }
    if (inBlock) {
      if (ch === "*" && next === "/") {
        inBlock = false;
        i++;
      }
      continue;
    }
    if (inStr) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === "/" && next === "/") {
      inLine = true;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlock = true;
      i++;
      continue;
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

async function readJsonSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(stripJsonComments(raw));
  } catch {
    return null;
  }
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function scanInstalledPlugins({ pluginsDir = getDefaultPluginsDir() } = {}) {
  let dirs = [];
  try {
    dirs = (await fs.readdir(pluginsDir, { withFileTypes: true }))
      .filter((d) => d.isDirectory() && !d.name.startsWith("."))
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return { pluginsDir, total: 0, plugins: [], conflicts: [] };
  }

  const plugins = [];
  const conflicts = [];
  const nameOwners = new Map();
  const mcpOwners = new Map();

  for (const dir of dirs) {
    const root = path.join(pluginsDir, dir);
    const manifestPath = (await exists(path.join(root, "plugin.json")))
      ? path.join(root, "plugin.json")
      : (await exists(path.join(root, ".antigravity-plugin", "plugin.json")))
        ? path.join(root, ".antigravity-plugin", "plugin.json")
        : null;

    const manifest = manifestPath ? await readJsonSafe(manifestPath) : null;
    const pluginName = String(manifest?.name || dir);
    const displayName = String(manifest?.displayName || pluginName);
    const version = String(manifest?.version || "—");

    if (manifest) {
      const unknownKeys = Object.keys(manifest).filter((k) => !ALLOWED_MANIFEST_KEYS.has(k));
      if (unknownKeys.length > 0) {
        conflicts.push({
          type: "unknown_manifest_keys",
          severity: "warning",
          pluginDir: dir,
          detail: `Các khóa ngoài chuẩn trong plugin.json bị bỏ qua: ${unknownKeys.join(", ")}`
        });
      }
    }

    if (nameOwners.has(pluginName)) {
      conflicts.push({
        type: "duplicate_plugin_name",
        severity: "error",
        pluginDir: dir,
        detail: `Trùng tên plugin "${pluginName}" với thư mục "${nameOwners.get(pluginName)}" (Antigravity sẽ bỏ qua bản trùng).`
      });
    } else {
      nameOwners.set(pluginName, dir);
    }

    const mcp = await readJsonSafe(path.join(root, "mcp_config.json"));
    const mcpServers = mcp?.mcpServers ? Object.keys(mcp.mcpServers) : [];
    for (const srv of mcpServers) {
      if (mcpOwners.has(srv)) {
        conflicts.push({
          type: "duplicate_mcp_server",
          severity: "error",
          pluginDir: dir,
          detail: `Trùng tên MCP server "${srv}" với plugin "${mcpOwners.get(srv)}".`
        });
      } else {
        mcpOwners.set(srv, dir);
      }
    }

    const hasRootHooks = await exists(path.join(root, "hooks.json"));
    const hasNestedHooks = await exists(path.join(root, "hooks", "hooks.json"));
    if (manifestPath && hasNestedHooks && !hasRootHooks) {
      conflicts.push({
        type: "misplaced_hooks_json",
        severity: "warning",
        pluginDir: dir,
        detail: `Native plugin "${dir}" đặt hooks/hooks.json thay vì đặt hooks.json ở thư mục gốc.`
      });
    }

    const hasSkills = await exists(path.join(root, "skills"));
    const hasSidecars = await exists(path.join(root, "sidecars"));

    plugins.push({
      dir,
      name: pluginName,
      displayName,
      version,
      description: String(manifest?.description || "").slice(0, 180),
      customizationLink: `customization://${dir}`,
      mcpServers,
      hasHooks: hasRootHooks,
      hasSkills,
      hasSidecars
    });
  }

  return {
    pluginsDir,
    total: plugins.length,
    plugins,
    conflicts
  };
}
