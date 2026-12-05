import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const REA_PROFILES = [
  {
    id: "mobile-android",
    name: "[Mobile] Android APK / DEX / JNI & ADB Runtime",
    description: "Dịch ngược APK, giải mã tài nguyên, tra class/method Java/Kotlin, JNI bindings và hook Frida/ADB.",
    match: /(android|apk|adb|frida|jeb|apktool|flutter|dart)/i
  },
  {
    id: "electron-js",
    name: "[Electron / JS] ASAR, Web Bundle & Browser Runtime",
    description: "Phân tích app.asar, Electron fuses, contextBridge, IPC, web bundle và phiên trình duyệt.",
    match: /(javascript|electron|web|browser|playwright|v8)/i
  },
  {
    id: "native-binary",
    name: "[Native] PE / ELF / Mach-O & Decompilation",
    description: "Phân tích hàm native, pseudocode, DWARF, hardening, PE/ELF/Mach-O và crash dump.",
    match: /(native|procedure|dwarf|elf|pe_|macho|rizin|gdb|cutter|address|xref|binary|decompile|apple_ips|crash)/i
  },
  {
    id: "firmware-iot",
    name: "[Firmware / IoT] UEFI, ESP32 & Embedded",
    description: "Trích xuất firmware, UEFI NVRAM, ESP32 NVS, vector table và devicetree.",
    match: /(firmware|uefi|esp|devicetree|kernel|nvram)/i
  },
  {
    id: "managed-runtimes",
    name: "[Managed] .NET, Java, Python, Go, Rust & WASM",
    description: "Kiểm tra assembly quản lý, IL2CPP, Go/Rust metadata, pyc, BEAM, Maven/Gradle và WASM.",
    match: /(managed|il2cpp|go_binary|rust_binary|python_pyc|erlang|wasm|nuget|vsix|maven|deb_package|evm)/i
  },
  {
    id: "network-signals",
    name: "[Network] PCAP, HAR, SAZ & Signal Decoding",
    description: "Phân tích gói tin PCAP/TShark, HAR/SAZ/qlog và giải mã tín hiệu số.",
    match: /(packet|pcap|network|signal|api_contract|endpoints)/i
  },
  {
    id: "data-containers",
    name: "[Data & Containers] SQLite, OCI & Artifact Inventory",
    description: "Kiểm kê archive/OCI image layout, snapshot SQLite, entropy, YARA và release exposure.",
    match: /(sqlite|oci|artifact|yara|entropy|shortcut|ntfs|exposure|model_artifact|gpu_code)/i
  },
  {
    id: "dynamic-runtime",
    name: "[Orchestration] Evidence, Trace, Compare & Build Env",
    description: "Truy vết feature, so sánh phiên bản, quản lý Evidence/Unknowns và build environment.",
    match: /(evidence|unknown|trace|compare|build|guidance|call_path|navigation|analysis_view|analysis_settings|session)/i
  }
];

let skillsCache = { dir: "", at: 0, items: [] };
let reaCache = { dir: "", at: 0, items: [] };
const CACHE_TTL_MS = 5 * 60 * 1000;

export function getDefaultSkillsDir() {
  return path.join(os.homedir(), ".gemini", "config", "skills");
}

export function getDefaultReaDir() {
  return path.join(os.homedir(), ".gemini", "antigravity", "mcp", "rea");
}

export function parseSkillFrontmatter(text, fallbackName = "") {
  const raw = String(text || "");
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw);
  if (!match) {
    return { name: fallbackName, description: "" };
  }
  const block = match[1];
  let name = fallbackName;
  let description = "";

  const nameMatch = /^name:\s*["']?([^"'\r\n]+)["']?/m.exec(block);
  if (nameMatch) name = nameMatch[1].trim();

  const descLine = /^description:\s*(.*)$/m.exec(block);
  if (descLine) {
    const val = descLine[1].trim();
    if (val === ">-" || val === ">" || val === "|" || val === "|-") {
      const after = block.slice(descLine.index + descLine[0].length).split(/\r?\n/);
      const collected = [];
      for (const line of after) {
        if (!line.trim()) {
          if (collected.length > 0) break;
          continue;
        }
        if (!/^\s+/.test(line)) break;
        collected.push(line.trim());
      }
      description = collected.join(" ").trim();
    } else {
      description = val.replace(/^["']|["']$/g, "").trim();
    }
  }
  return { name: name || fallbackName, description };
}

async function readHead(filePath, maxBytes = 2048) {
  const fh = await fs.open(filePath, "r");
  try {
    const buf = Buffer.alloc(maxBytes);
    const { bytesRead } = await fh.read(buf, 0, maxBytes, 0);
    return buf.subarray(0, bytesRead).toString("utf8");
  } finally {
    await fh.close();
  }
}

export async function scanLocalSkills({ skillsDir = getDefaultSkillsDir(), forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && skillsCache.dir === skillsDir && now - skillsCache.at < CACHE_TTL_MS && skillsCache.items.length > 0) {
    return skillsCache.items;
  }

  let dirs = [];
  try {
    dirs = (await fs.readdir(skillsDir, { withFileTypes: true }))
      .filter((d) => d.isDirectory() && !d.name.startsWith("."))
      .map((d) => d.name);
  } catch {
    return [];
  }

  const items = [];
  const BATCH = 64;
  for (let i = 0; i < dirs.length; i += BATCH) {
    const slice = dirs.slice(i, i + BATCH);
    const results = await Promise.all(
      slice.map(async (dirName) => {
        const skillPath = path.join(skillsDir, dirName, "SKILL.md");
        try {
          const head = await readHead(skillPath, 2048);
          const meta = parseSkillFrontmatter(head, dirName);
          return {
            id: dirName,
            name: meta.name,
            description: meta.description,
            path: skillPath
          };
        } catch {
          return null;
        }
      })
    );
    for (const r of results) {
      if (r) items.push(r);
    }
  }

  items.sort((a, b) => a.name.localeCompare(b.name));
  skillsCache = { dir: skillsDir, at: now, items };
  return items;
}

export function searchSkills(items, { query = "", offset = 0, limit = 50 } = {}) {
  const q = String(query || "").trim().toLowerCase();
  const filtered = q
    ? items.filter((s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q))
    : items;
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  return {
    total: filtered.length,
    offset: safeOffset,
    limit: safeLimit,
    items: filtered.slice(safeOffset, safeOffset + safeLimit)
  };
}

export function listReaProfiles() {
  return REA_PROFILES.map(({ id, name, description }) => ({ id, name, description }));
}

export function classifyReaTool(toolName) {
  for (const prof of REA_PROFILES) {
    if (prof.match.test(toolName)) return prof.id;
  }
  return "dynamic-runtime";
}

export async function scanReaTools({ reaDir = getDefaultReaDir(), forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && reaCache.dir === reaDir && now - reaCache.at < CACHE_TTL_MS && reaCache.items.length > 0) {
    return reaCache.items;
  }

  let files = [];
  try {
    files = (await fs.readdir(reaDir, { withFileTypes: true }))
      .filter((f) => f.isFile() && f.name.endsWith(".json"))
      .map((f) => f.name);
  } catch {
    return [];
  }

  const tools = [];
  const BATCH = 64;
  for (let i = 0; i < files.length; i += BATCH) {
    const slice = files.slice(i, i + BATCH);
    const parsed = await Promise.all(
      slice.map(async (file) => {
        try {
          const raw = await fs.readFile(path.join(reaDir, file), "utf8");
          const obj = JSON.parse(raw);
          const name = String(obj.name || file.replace(/\.json$/i, ""));
          return {
            name,
            description: String(obj.description || "").slice(0, 220),
            profileId: classifyReaTool(name)
          };
        } catch {
          return null;
        }
      })
    );
    for (const t of parsed) {
      if (t) tools.push(t);
    }
  }

  tools.sort((a, b) => a.name.localeCompare(b.name));
  reaCache = { dir: reaDir, at: now, items: tools };
  return tools;
}

export async function scanProjectWorkspace(workspaceDir) {
  const dir = path.resolve(workspaceDir || process.cwd());
  let files = [];
  try {
    files = await fs.readdir(dir);
  } catch {
    files = [];
  }
  const set = new Set(files.map((f) => f.toLowerCase()));
  const detectedStack = [];

  if (set.has("plugin.json")) detectedStack.push("Antigravity Plugin");
  if (set.has("package.json")) detectedStack.push("Node.js / JavaScript");
  if (set.has("cargo.toml")) detectedStack.push("Rust / Cargo");
  if (set.has("pyproject.toml") || set.has("requirements.txt")) detectedStack.push("Python");
  if (set.has("go.mod")) detectedStack.push("Go");
  if (set.has("pubspec.yaml")) detectedStack.push("Flutter / Dart");
  if (set.has("pom.xml") || set.has("build.gradle")) detectedStack.push("Java / Gradle");

  let suggestedPresetId = "code-senior";
  const suggestedSkills = ["test-driven-development", "systematic-debugging"];
  if (set.has("plugin.json")) {
    suggestedPresetId = "studio-full-rea";
    suggestedSkills.unshift("plugin", "agy-customizations");
  } else if (set.has("cargo.toml")) {
    suggestedPresetId = "re-binary";
    suggestedSkills.unshift("rust-pro");
  } else if (set.has("package.json")) {
    suggestedSkills.unshift("nodejs-best-practices");
  }

  return {
    workspaceDir: dir,
    detectedStack: detectedStack.length > 0 ? detectedStack : ["Generic Workspace"],
    suggestedPresetId,
    suggestedSkills
  };
}

export function composePrompt({
  skills = [],
  form = null,
  reaProfile = null,
  extraReaTools = [],
  constraints = ""
} = {}) {
  const sections = [];
  if (skills.length > 0) {
    sections.push(`### 1. Skills áp dụng\n${skills.map((s) => `- \`${s}\``).join("\n")}`);
  }
  if (form) {
    sections.push(`### 2. Form nhiệm vụ: ${form.title}\n${form.template}`);
  }
  if (reaProfile || extraReaTools.length > 0) {
    const lines = [];
    if (reaProfile) {
      lines.push(`- **Hồ sơ:** ${reaProfile.name} — ${reaProfile.description}`);
    }
    if (extraReaTools.length > 0) {
      lines.push(`- **Tools ưu tiên:** ${extraReaTools.map((t) => `\`${t}\``).join(", ")}`);
    }
    sections.push(`### 3. Bộ công cụ REA\n${lines.join("\n")}`);
  }
  const cleanConstraints = String(constraints || "").trim();
  if (cleanConstraints) {
    sections.push(`### 4. Ràng buộc riêng cho hội thoại này\n${cleanConstraints}`);
  }

  return sections.join("\n\n").trim();
}
