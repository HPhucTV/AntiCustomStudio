# AntiCustom Studio — Phase 1 (MVP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng hoàn chỉnh **Phase 1 (MVP)** cho plugin **AntiCustom Studio** (`anti-custom-studio`): khung Native Antigravity Plugin + Aux-Pane Sidecar, bộ lưu trữ cấu hình atomic & 8 hồ sơ `U1–U8`, bộ máy Chủ đề & Màu sắc (6 presets, 3 surface modes, 8 font packs), Kho Ảnh nền & Video MP4 với HTTP `Range 206` streaming + MD5 deduplication, Studio Dashboard UI, và Optional CDP Runtime Styler.

**Architecture:** Kiến trúc 3 lớp tách biệt, không phụ thuộc thư viện ngoài (`zero dependencies`), không chạm `app.asar`: (1) Gói Plugin chuẩn Antigravity (`plugin.json`, `sidecar.json`, `rules/AGENTS.md`, `SKILL.md`); (2) Backend Sidecar Node.js v24 ESM chạy trên `127.0.0.1` phục vụ REST API có Bearer token, SSE hot-reload và `Range 206` Media Server; (3) Lớp `runtime/engine.js` tùy chọn gắn qua CDP khi người dùng bật `--remote-debugging-port`, tự động thoái hóa êm về chế độ Aux Pane nếu không có CDP.

**Tech Stack:** Node.js `v24.22.3` (ESM, `node:http`, `node:fs/promises`, `node:crypto`, `node:test`, `node:assert/strict`), HTML5/CSS3/Vanilla ESM, Antigravity CLI `agy 1.5.2`, PowerShell 5.1.

---

## Bản đồ Cấu trúc Tệp Phase 1

| Tệp | Trách nhiệm đơn nhiệm |
| :--- | :--- |
| `plugin.json` | Manifest chính thức của Antigravity plugin (`name`, `displayName`, `version`, `description`, `logo`, `suggestedPrompts`) |
| `assets/logo.svg` | Biểu tượng vector vuông `128x128` nền trong suốt |
| `rules/AGENTS.md` | Quy tắc ngữ cảnh gắn vào agent khi plugin đang bật |
| `skills/anti-custom-studio/SKILL.md` | Skill kích hoạt bằng `/anti-custom-studio` |
| `sidecars/studio_hub/sidecar.json` | Khai báo Web UI Aux Pane cho `studio_hub` |
| `sidecars/studio_hub/store.mjs` | Đọc/ghi cấu hình atomic + quản lý 8 hồ sơ `U1–U8` |
| `sidecars/studio_hub/themes.mjs` | Danh mục 6 themes, 3 surface modes, 8 font packs & bộ sinh CSS variables |
| `sidecars/studio_hub/media_manager.mjs` | Quản lý media cục bộ, chống path traversal, MD5 dedup, `+PL` & `Đ.Nhập` |
| `sidecars/studio_hub/server.mjs` | HTTP API `127.0.0.1`, Bearer + Origin guard, SSE bus, `Range 206` streaming |
| `sidecars/studio_hub/cdp_bridge.mjs` | Quét cổng CDP & lọc trang Antigravity hợp lệ (bỏ qua localhost dev servers) |
| `runtime/engine.js` | Áp CSS theme, Pre-baked Canvas Glass & lớp `<video>` 60fps (`document.hidden` auto-pause) |
| `sidecars/studio_hub/web/index.html` | Giao diện Studio Dashboard SPA (Sidebar 13 mục, Phase 1 hoạt động, P2–P4 gắn nhãn lộ trình) |
| `sidecars/studio_hub/web/styles.css` | Giao diện tối cyber-glass chuẩn Studio |
| `sidecars/studio_hub/web/app.js` | Kết nối API/SSE, chuyển đổi Theme, Media grid, hồ sơ `U1–U8` |
| `scripts/install-local.ps1` | Cài đặt/kiểm định plugin vào `~/.gemini/config/plugins/` bằng `agy` |
| `tests/*.test.mjs` | Bộ kiểm thử tự động `node --test` cho từng module |

---

### Task 1: Plugin Manifest & Antigravity Bundle Scaffolding

**Files:**
- Create: `plugin.json`
- Create: `assets/logo.svg`
- Create: `rules/AGENTS.md`
- Create: `skills/anti-custom-studio/SKILL.md`
- Create: `sidecars/studio_hub/sidecar.json`
- Test: `tests/manifest.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/manifest.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

test("plugin.json uses only official Antigravity top-level fields", async () => {
  const allowedKeys = new Set([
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
  const raw = await fs.readFile(path.join(ROOT, "plugin.json"), "utf8");
  const parsed = JSON.parse(raw);

  assert.equal(parsed.name, "anti-custom-studio");
  assert.ok(Array.isArray(parsed.suggestedPrompts));
  assert.ok(parsed.suggestedPrompts.length <= 3);
  for (const key of Object.keys(parsed)) {
    assert.ok(allowedKeys.has(key), `Unexpected top-level field: ${key}`);
  }
});

test("sidecar.json configures AUX_PANE web UI", async () => {
  const raw = await fs.readFile(path.join(ROOT, "sidecars/studio_hub/sidecar.json"), "utf8");
  const parsed = JSON.parse(raw);

  assert.equal(parsed.command, "node");
  assert.deepEqual(parsed.args, ["server.mjs"]);
  assert.equal(parsed.has_web_ui, true);
  assert.equal(parsed.ui_config?.views?.[0]?.entrypoint, "SIDECAR_UI_ENTRYPOINT_AUX_PANE");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/manifest.test.mjs`
Expected: FAIL with `ENOENT: no such file or directory, open '...\plugin.json'`

- [ ] **Step 3: Write minimal implementation**

Create `plugin.json`:
```json
{
  "name": "anti-custom-studio",
  "displayName": "AntiCustom Studio",
  "version": "0.1.0",
  "description": "Bộ tùy biến giao diện Liquid Glass 60fps, kho Video MP4/Ảnh 2K, hồ sơ U1-U8 và xưởng Prompt Skill-Form-REA không xâm lấn cho Google Antigravity 2.0.",
  "logo": "assets/logo.svg",
  "suggestedPrompts": [
    "/anti-custom-studio Mở bảng điều khiển AntiCustom Studio trong khung phụ",
    "/anti-custom-studio Đổi chủ đề Cyber Neon hoặc Liquid Glass",
    "/anti-custom-studio Chuyển hồ sơ cá nhân hóa U1-U8"
  ]
}
```

Create `assets/logo.svg`:
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="acg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#6366f1"/>
    </linearGradient>
  </defs>
  <rect x="14" y="14" width="100" height="100" rx="24" fill="#0b1220" stroke="url(#acg)" stroke-width="6"/>
  <path d="M64 34 L90 88 H76 L64 62 L52 88 H38 Z" fill="url(#acg)"/>
  <circle cx="64" cy="84" r="6" fill="#38bdf8"/>
</svg>
```

Create `sidecars/studio_hub/sidecar.json`:
```json
{
  "command": "node",
  "args": ["server.mjs"],
  "display_name": "AntiCustom Studio",
  "description": "Bảng điều khiển giao diện Liquid Glass, kho Video MP4/Ảnh 2K và hồ sơ U1–U8.",
  "has_web_ui": true,
  "restart_policy": "always",
  "ui_config": {
    "display_name": "AntiCustom Studio",
    "views": [
      {
        "title": "AntiCustom Studio",
        "path": "/",
        "entrypoint": "SIDECAR_UI_ENTRYPOINT_AUX_PANE"
      }
    ]
  }
}
```

Create `rules/AGENTS.md`:
```markdown
# AntiCustom Studio Plugin Rules

When the user asks to open or configure **AntiCustom Studio**, surface the Aux Pane link `[AntiCustom Studio](sidecar://anti-custom-studio/studio_hub/)` if the plugin is enabled.
Never edit `~/.gemini/config/config.json` directly or patch Antigravity's `app.asar`.
```

Create `skills/anti-custom-studio/SKILL.md`:
```markdown
---
name: anti-custom-studio
description: Mở và hướng dẫn sử dụng bảng điều khiển AntiCustom Studio (giao diện, hình nền/video MP4, hồ sơ U1-U8) trong khung phụ Antigravity.
---

# AntiCustom Studio

Khi người dùng gọi `/anti-custom-studio`, hãy kiểm tra sidecar `anti-custom-studio/studio_hub` và cung cấp liên kết mở nhanh:

[AntiCustom Studio](sidecar://anti-custom-studio/studio_hub/)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/manifest.test.mjs`
Expected: PASS (`2` tests passing, `0` failures)

- [ ] **Step 5: Commit**

```bash
git add plugin.json assets/logo.svg sidecars/studio_hub/sidecar.json rules/AGENTS.md skills/anti-custom-studio/SKILL.md tests/manifest.test.mjs
git commit -m "feat(phase1): scaffold Antigravity plugin manifest and studio_hub sidecar"
```

---

### Task 2: Atomic Config Store & U1–U8 Profile Manager

**Files:**
- Create: `sidecars/studio_hub/store.mjs`
- Test: `tests/store.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/store.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStore } from "../sidecars/studio_hub/store.mjs";

async function makeTempDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), "acs-store-"));
}

test("store initializes defaults with U1-U8 profiles and persists atomically", async () => {
  const dir = await makeTempDir();
  const store = await createStore(dir);
  const cfg = store.getConfig();

  assert.equal(cfg.schemaVersion, 1);
  assert.equal(cfg.activeProfileId, "U1");
  assert.equal(Object.keys(cfg.profiles).length, 8);
  assert.equal(cfg.profiles.U1.studioTitle, "AntiCustom Studio");

  const updated = await store.patchConfig({
    theme: { id: "liquid-glass", opacity: 0.72 }
  });
  assert.equal(updated.theme.id, "liquid-glass");
  assert.equal(updated.theme.opacity, 0.72);

  const reloaded = await createStore(dir);
  assert.equal(reloaded.getConfig().theme.id, "liquid-glass");
  await fs.rm(dir, { recursive: true, force: true });
});

test("store switches U1-U8 profile and recovers from corrupt JSON", async () => {
  const dir = await makeTempDir();
  const store = await createStore(dir);
  await store.updateProfile("U2", { studioTitle: "Night Lab", operatorId: "#0099" });
  const switched = await store.switchProfile("U2");

  assert.equal(switched.activeProfileId, "U2");
  assert.equal(switched.profiles.U2.studioTitle, "Night Lab");

  await fs.writeFile(path.join(dir, "studio_config.json"), "{broken json", "utf8");
  const recovered = await createStore(dir);
  assert.equal(recovered.getConfig().activeProfileId, "U1");

  const files = await fs.readdir(dir);
  assert.ok(files.some((f) => f.startsWith("studio_config.corrupt.")));
  await fs.rm(dir, { recursive: true, force: true });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/store.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `sidecars/studio_hub/store.mjs`

- [ ] **Step 3: Write minimal implementation**

```javascript
// sidecars/studio_hub/store.mjs
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const PROFILE_IDS = ["U1", "U2", "U3", "U4", "U5", "U6", "U7", "U8"];

export function createDefaultConfig() {
  const profiles = {};
  for (const id of PROFILE_IDS) {
    profiles[id] = {
      id,
      studioTitle: "AntiCustom Studio",
      greeting: "Chào mừng chủ nhân về nhà",
      operatorId: id === "U1" ? "#0042" : `#00${id.slice(1)}0`,
      avatarUrl: "",
      themeId: "cyber-neon",
      surfaceMode: "liquid-glass",
      fontId: "auto",
      wallpaperId: null,
      lockLayoutId: "macos-frosted"
    };
  }
  return {
    schemaVersion: 1,
    activeProfileId: "U1",
    profiles,
    theme: {
      id: "cyber-neon",
      surfaceMode: "liquid-glass",
      fontId: "auto",
      opacity: 0.82,
      blurPx: 14,
      syncTitlebar: true,
      customFontName: ""
    },
    media: {
      activeId: null,
      lockScreenId: null,
      playlistIds: [],
      playlistIntervalSec: 300,
      pauseWhenHidden: true
    }
  };
}

function deepMerge(target, source) {
  const out = structuredClone(target);
  for (const [k, v] of Object.entries(source || {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) {
      out[k] = deepMerge(out[k], v);
    } else if (v !== undefined) {
      out[k] = structuredClone(v);
    }
  }
  return out;
}

async function writeAtomicJson(filePath, data) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
  const payload = JSON.stringify(data, null, 2);
  await fs.writeFile(tmpPath, payload, "utf8");
  await fs.rename(tmpPath, filePath);
}

export async function createStore(dataDir) {
  await fs.mkdir(dataDir, { recursive: true });
  const configPath = path.join(dataDir, "studio_config.json");
  let config = createDefaultConfig();

  try {
    const raw = await fs.readFile(configPath, "utf8");
    const parsed = JSON.parse(raw);
    config = deepMerge(config, parsed);
  } catch (err) {
    if (err.code !== "ENOENT") {
      try {
        const corruptPath = path.join(dataDir, `studio_config.corrupt.${Date.now()}.json`);
        await fs.rename(configPath, corruptPath);
      } catch {
        // Ignore if file disappeared concurrently
      }
    }
    await writeAtomicJson(configPath, config);
  }

  return {
    dataDir,
    configPath,
    getConfig() {
      return structuredClone(config);
    },
    async patchConfig(partial) {
      config = deepMerge(config, partial);
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    },
    async updateProfile(profileId, partial) {
      if (!PROFILE_IDS.includes(profileId)) {
        throw new Error(`Invalid profile ID: ${profileId}`);
      }
      config.profiles[profileId] = deepMerge(config.profiles[profileId], partial);
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    },
    async switchProfile(profileId) {
      if (!PROFILE_IDS.includes(profileId)) {
        throw new Error(`Invalid profile ID: ${profileId}`);
      }
      config.activeProfileId = profileId;
      const p = config.profiles[profileId];
      config.theme.id = p.themeId;
      config.theme.surfaceMode = p.surfaceMode;
      config.theme.fontId = p.fontId;
      config.media.activeId = p.wallpaperId;
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    },
    async resetDefaults() {
      config = createDefaultConfig();
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    }
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/store.test.mjs`
Expected: PASS (`2` tests passing, `0` failures)

- [ ] **Step 5: Commit**

```bash
git add sidecars/studio_hub/store.mjs tests/store.test.mjs
git commit -m "feat(phase1): add atomic config store and U1-U8 profile manager"
```

---

### Task 3: Theme, Surface & Typography Registry

**Files:**
- Create: `sidecars/studio_hub/themes.mjs`
- Test: `tests/themes.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/themes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { listThemes, listSurfaces, listFonts, buildThemeCss } from "../sidecars/studio_hub/themes.mjs";

test("exposes 6 curated themes, 3 surface modes, and 8 font packs", () => {
  assert.equal(listThemes().length, 6);
  assert.equal(listSurfaces().length, 3);
  assert.equal(listFonts().length, 8);
});

test("buildThemeCss sanitizes custom font and avoids global :has() selectors", () => {
  const css = buildThemeCss({
    id: "cyber-neon",
    surfaceMode: "liquid-glass",
    fontId: "custom",
    customFontName: "JetBrains Mono; } body { display: none;",
    opacity: 0.75,
    blurPx: 16
  });

  assert.ok(css.includes("--acs-accent: #38bdf8"));
  assert.ok(!css.includes(":has("));
  assert.ok(!css.includes("display: none"));
  assert.ok(css.includes("JetBrains Mono"));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/themes.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `sidecars/studio_hub/themes.mjs`

- [ ] **Step 3: Write minimal implementation**

```javascript
// sidecars/studio_hub/themes.mjs
const THEMES = [
  { id: "cyber-neon", name: "Cyber Neon · Night City", mode: "dark", bg: "#080c14", surface: "rgba(15, 23, 42, 0.72)", border: "rgba(56, 189, 248, 0.28)", accent: "#38bdf8", text: "#e2e8f0", muted: "#94a3b8", defaultFont: "cyberpunk" },
  { id: "liquid-glass", name: "Liquid Glass · Crystal", mode: "dark", bg: "#090d16", surface: "rgba(255, 255, 255, 0.06)", border: "rgba(255, 255, 255, 0.16)", accent: "#60a5fa", text: "#f8fafc", muted: "#94a3b8", defaultFont: "clean-sans" },
  { id: "tokyo-night", name: "Tokyo Neon Grid", mode: "dark", bg: "#100c1e", surface: "rgba(24, 18, 43, 0.78)", border: "rgba(168, 85, 247, 0.34)", accent: "#c084fc", text: "#f3e8ff", muted: "#a78bfa", defaultFont: "cyberpunk" },
  { id: "minimal-obsidian", name: "Minimal Obsidian", mode: "dark", bg: "#0b0d12", surface: "rgba(17, 20, 28, 0.88)", border: "rgba(148, 163, 184, 0.18)", accent: "#e2e8f0", text: "#f1f5f9", muted: "#64748b", defaultFont: "native" },
  { id: "aurora-mesh", name: "Aurora Mesh", mode: "dark", bg: "#061317", surface: "rgba(10, 30, 36, 0.74)", border: "rgba(16, 185, 129, 0.30)", accent: "#34d399", text: "#ecfdf5", muted: "#6ee7b7", defaultFont: "clean-sans" },
  { id: "organic-biophilic", name: "Organic Biophilic · Light", mode: "light", bg: "#f4f7f5", surface: "rgba(255, 255, 255, 0.84)", border: "rgba(21, 128, 61, 0.22)", accent: "#15803d", text: "#0f172a", muted: "#475569", defaultFont: "biophilic" }
];

const SURFACES = [
  { id: "liquid-glass", name: "Liquid Glass", blurMultiplier: 1.0, alphaOffset: 0 },
  { id: "soft-frost", name: "Soft Frost", blurMultiplier: 0.65, alphaOffset: 0.12 },
  { id: "pure-solid", name: "Pure Solid (Tiết kiệm GPU)", blurMultiplier: 0, alphaOffset: 0.28 }
];

const FONTS = [
  { id: "auto", name: "Tự động theo Theme", stack: "inherit" },
  { id: "native", name: "Hệ thống mặc định", stack: "'Segoe UI', system-ui, sans-serif" },
  { id: "cyberpunk", name: "Cyberpunk Tech", stack: "'Rajdhani', 'Bahnschrift', 'Segoe UI', sans-serif" },
  { id: "biophilic", name: "Organic Sans", stack: "'Plus Jakarta Sans', 'Segoe UI', sans-serif" },
  { id: "lxgw-wenkai", name: "LXGW WenKai", stack: "'LXGW WenKai', 'Segoe UI', sans-serif" },
  { id: "editorial-serif", name: "Editorial Serif", stack: "'Georgia', 'Cambria', serif" },
  { id: "geek-mono", name: "Geek Mono", stack: "'JetBrains Mono', 'Cascadia Code', monospace" },
  { id: "custom", name: "Font cục bộ tùy chỉnh", stack: "sans-serif" }
];

export function listThemes() {
  return THEMES.map((t) => ({ ...t }));
}

export function listSurfaces() {
  return SURFACES.map((s) => ({ ...s }));
}

export function listFonts() {
  return FONTS.map((f) => ({ ...f }));
}

export function sanitizeFontName(name) {
  return String(name || "").replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 64);
}

export function buildThemeCss(themeConfig = {}) {
  const theme = THEMES.find((t) => t.id === themeConfig.id) || THEMES[0];
  const surface = SURFACES.find((s) => s.id === themeConfig.surfaceMode) || SURFACES[0];
  const resolvedFontId = themeConfig.fontId === "auto" ? theme.defaultFont : themeConfig.fontId;
  let fontStack = (FONTS.find((f) => f.id === resolvedFontId) || FONTS[1]).stack;

  if (themeConfig.fontId === "custom") {
    const clean = sanitizeFontName(themeConfig.customFontName);
    fontStack = clean ? `'${clean}', 'Segoe UI', sans-serif` : FONTS[1].stack;
  }

  const opacity = Math.min(1, Math.max(0.15, Number(themeConfig.opacity ?? 0.82)));
  const blurPx = surface.id === "pure-solid" ? 0 : Math.min(24, Math.max(0, Number(themeConfig.blurPx ?? 14) * surface.blurMultiplier));

  return `:root[data-acs-theme="${theme.id}"] {
  --acs-bg: ${theme.bg};
  --acs-surface: ${theme.surface};
  --acs-border: ${theme.border};
  --acs-accent: ${theme.accent};
  --acs-text: ${theme.text};
  --acs-muted: ${theme.muted};
  --acs-font: ${fontStack};
  --acs-opacity: ${opacity};
  --acs-blur: ${blurPx.toFixed(1)}px;
}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/themes.test.mjs`
Expected: PASS (`2` tests passing, `0` failures)

- [ ] **Step 5: Commit**

```bash
git add sidecars/studio_hub/themes.mjs tests/themes.test.mjs
git commit -m "feat(phase1): add 6 themes, 3 surface modes, and 8 typography packs"
```

---

### Task 4: Local Media Manager & Security Guards

**Files:**
- Create: `sidecars/studio_hub/media_manager.mjs`
- Test: `tests/media_manager.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/media_manager.test.mjs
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

  assert.equal(first.kind, "video");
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/media_manager.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `sidecars/studio_hub/media_manager.mjs`

- [ ] **Step 3: Write minimal implementation**

```javascript
// sidecars/studio_hub/media_manager.mjs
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
    const tmp = `${indexPath}.tmp.${process.pid}`;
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
      const ext = path.extname(filename).toLowerCase();
      return MIME_MAP[ext]?.mime || null;
    },
    async listMedia() {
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/media_manager.test.mjs`
Expected: PASS (`2` tests passing, `0` failures)

- [ ] **Step 5: Commit**

```bash
git add sidecars/studio_hub/media_manager.mjs tests/media_manager.test.mjs
git commit -m "feat(phase1): add media manager with MD5 dedup and path traversal guard"
```

---

### Task 5: Loopback HTTP API, SSE Bus & `Range 206` Media Server

**Files:**
- Create: `sidecars/studio_hub/server.mjs`
- Test: `tests/server.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/server.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStore } from "../sidecars/studio_hub/store.mjs";
import { createMediaManager } from "../sidecars/studio_hub/media_manager.mjs";
import { startStudioServer } from "../sidecars/studio_hub/server.mjs";

test("server enforces Bearer token on writes and streams Range 206 media", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-srv-"));
  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, port: 0, host: "127.0.0.1" });

  try {
    const base = `http://127.0.0.1:${srv.port}`;

    // Unauthorized PATCH must return 401
    const unauth = await fetch(`${base}/api/config`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: { id: "tokyo-night" } })
    });
    assert.equal(unauth.status, 401);

    // Authorized PATCH succeeds
    const authRes = await fetch(`${base}/api/config`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${srv.sessionToken}`
      },
      body: JSON.stringify({ theme: { id: "tokyo-night" } })
    });
    assert.equal(authRes.status, 200);
    const body = await authRes.json();
    assert.equal(body.theme.id, "tokyo-night");

    // Upload & Range 206 test
    const saved = await media.saveUpload("clip.mp4", Buffer.from("0123456789ABCDEF"));
    const rangeRes = await fetch(`${base}/media/user/${saved.item.filename}`, {
      headers: { Range: "bytes=4-9" }
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get("content-range"), "bytes 4-9/16");
    assert.equal(await rangeRes.text(), "456789");
  } finally {
    await srv.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/server.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `sidecars/studio_hub/server.mjs`

- [ ] **Step 3: Write minimal implementation**

```javascript
// sidecars/studio_hub/server.mjs
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { createStore } from "./store.mjs";
import { createMediaManager } from "./media_manager.mjs";
import { listThemes, listSurfaces, listFonts, buildThemeCss } from "./themes.mjs";

const WEB_DIR = path.resolve(import.meta.dirname, "web");
const STATIC_MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("Payload too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function readBinaryBody(req, maxBytes = 50 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("File too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

export async function startStudioServer({ store, media, cdpBridge = null, port = 47831, host = "127.0.0.1" }) {
  const sessionToken = crypto.randomBytes(24).toString("hex");
  const sseClients = new Set();

  function broadcast(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      res.write(payload);
    }
  }

  function isAuthorized(req) {
    const auth = req.headers.authorization || "";
    const origin = req.headers.origin || "";
    if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) {
      return false;
    }
    return auth === `Bearer ${sessionToken}`;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${host}`);
      const pathname = url.pathname;

      if (req.method === "GET" && pathname === "/api/health") {
        return sendJson(res, 200, {
          ok: true,
          version: "0.1.0",
          cdpConnected: Boolean(cdpBridge?.isConnected?.()),
          sessionToken
        });
      }

      if (req.method === "GET" && pathname === "/api/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive"
        });
        res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);
        sseClients.add(res);
        req.on("close", () => sseClients.delete(res));
        return;
      }

      if (req.method === "GET" && pathname === "/api/config") {
        const cfg = store.getConfig();
        return sendJson(res, 200, {
          ...cfg,
          themes: listThemes(),
          surfaces: listSurfaces(),
          fonts: listFonts(),
          compiledCss: buildThemeCss(cfg.theme)
        });
      }

      if (req.method === "PATCH" && pathname === "/api/config") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const updated = await store.patchConfig(body);
        broadcast("config:updated", updated);
        await cdpBridge?.pushDelta?.(updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "POST" && pathname === "/api/profile/switch") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const body = await readJsonBody(req);
        const updated = await store.switchProfile(body.profileId);
        broadcast("config:updated", updated);
        await cdpBridge?.pushDelta?.(updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "GET" && pathname === "/api/media/list") {
        return sendJson(res, 200, { items: await media.listMedia() });
      }

      if (req.method === "POST" && pathname === "/api/media/upload") {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const filename = decodeURIComponent(req.headers["x-filename"] || "upload.mp4");
        const buf = await readBinaryBody(req);
        const result = await media.saveUpload(filename, buf);
        broadcast("media:updated", result.item);
        return sendJson(res, 201, result);
      }

      if (req.method === "PATCH" && pathname.startsWith("/api/media/")) {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const id = pathname.slice("/api/media/".length);
        const body = await readJsonBody(req);
        const updated = await media.updateFlags(id, body);
        broadcast("media:updated", updated);
        return sendJson(res, 200, updated);
      }

      if (req.method === "DELETE" && pathname.startsWith("/api/media/")) {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized" });
        const id = pathname.slice("/api/media/".length);
        const deleted = await media.deleteMedia(id);
        broadcast("media:updated", { deletedId: id });
        return sendJson(res, 200, { deleted });
      }

      if (req.method === "GET" && pathname.startsWith("/media/user/")) {
        const filename = decodeURIComponent(pathname.slice("/media/user/".length));
        const filePath = media.resolveSafePath("user", filename);
        const mime = media.getMimeType(filename) || "application/octet-stream";
        const stat = await fsp.stat(filePath);
        const range = req.headers.range;

        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (!match) return sendJson(res, 416, { error: "Invalid Range" });
          const start = match[1] ? Number(match[1]) : 0;
          const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
          res.writeHead(206, {
            "Content-Range": `bytes ${start}-${end}/${stat.size}`,
            "Accept-Ranges": "bytes",
            "Content-Length": end - start + 1,
            "Content-Type": mime,
            "Cache-Control": "public, max-age=86400"
          });
          return fs.createReadStream(filePath, { start, end, highWaterMark: 65536 }).pipe(res);
        }

        res.writeHead(200, {
          "Accept-Ranges": "bytes",
          "Content-Length": stat.size,
          "Content-Type": mime,
          "Cache-Control": "public, max-age=86400"
        });
        return fs.createReadStream(filePath, { highWaterMark: 65536 }).pipe(res);
      }

      // Static Dashboard UI
      if (req.method === "GET") {
        const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const target = path.resolve(WEB_DIR, rel);
        if (target.startsWith(WEB_DIR + path.sep) && fs.existsSync(target)) {
          const ext = path.extname(target);
          res.writeHead(200, { "Content-Type": STATIC_MIME[ext] || "application/octet-stream" });
          return fs.createReadStream(target).pipe(res);
        }
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const actualPort = server.address().port;

  return {
    port: actualPort,
    sessionToken,
    close: () => new Promise((resolve) => {
      for (const client of sseClients) client.end();
      server.close(resolve);
    })
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dataDir = process.env.PLUGIN_DATA || path.resolve(import.meta.dirname, "../../data");
  const store = await createStore(dataDir);
  const media = await createMediaManager(dataDir);
  const port = Number(process.env.AGY_STUDIO_PORT || 47831);
  const srv = await startStudioServer({ store, media, port });
  console.log(`[AntiCustom Studio] listening on http://127.0.0.1:${srv.port}`);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/server.test.mjs`
Expected: PASS (`1` test passing, `0` failures)

- [ ] **Step 5: Commit**

```bash
git add sidecars/studio_hub/server.mjs tests/server.test.mjs
git commit -m "feat(phase1): add loopback HTTP API, SSE bus, and Range 206 media server"
```

---

### Task 6: Aux-Pane Studio Dashboard Web UI

**Files:**
- Create: `sidecars/studio_hub/web/index.html`
- Create: `sidecars/studio_hub/web/styles.css`
- Create: `sidecars/studio_hub/web/app.js`
- Test: `tests/web_ui.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/web_ui.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const WEB_DIR = path.resolve(import.meta.dirname, "../sidecars/studio_hub/web");

test("Studio Dashboard HTML includes all 3 sidebar groups and Phase 1 views", async () => {
  const html = await fs.readFile(path.join(WEB_DIR, "index.html"), "utf8");
  assert.ok(html.includes("HỆ THỐNG"));
  assert.ok(html.includes("CÔNG CỤ"));
  assert.ok(html.includes("GIAO DIỆN"));
  assert.ok(html.includes("Chủ đề &amp; Màu sắc") || html.includes("Chủ đề & Màu sắc"));
  assert.ok(html.includes("Ảnh nền &amp; Video") || html.includes("Ảnh nền & Video"));
  assert.ok(html.includes("Cá nhân hóa (U1–U8)"));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/web_ui.test.mjs`
Expected: FAIL with `ENOENT` for `sidecars/studio_hub/web/index.html`

- [ ] **Step 3: Write minimal implementation**

Create `sidecars/studio_hub/web/index.html`:
```html
<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AntiCustom Studio</title>
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <div class="studio-shell">
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-title" id="brandTitle">AntiCustom Studio</span>
        <span class="badge">v0.1</span>
      </div>
      <div class="nav-group">HỆ THỐNG</div>
      <button class="nav-item" data-view="overview">Tổng quan <span class="tag">P4</span></button>
      <button class="nav-item" data-view="profile-env">Hồ sơ & Môi trường <span class="tag">P4</span></button>
      <button class="nav-item" data-view="health">Sức khỏe & Tối ưu <span class="tag">P4</span></button>
      <button class="nav-item" data-view="system">Quản trị Máy tính <span class="tag">P4</span></button>
      <button class="nav-item" data-view="backup">Bảo mật & Sao lưu <span class="tag">P4</span></button>

      <div class="nav-group">CÔNG CỤ</div>
      <button class="nav-item" data-view="plugins">Plug-ins mở rộng <span class="tag">P3</span></button>
      <button class="nav-item" data-view="skill-rea">Skill • Form • REA <span class="tag">P3</span></button>
      <button class="nav-item" data-view="i18n">Nội dung & Việt hóa <span class="tag">P3</span></button>

      <div class="nav-group">GIAO DIỆN</div>
      <button class="nav-item active" data-view="themes">Chủ đề & Màu sắc</button>
      <button class="nav-item" data-view="media">Ảnh nền & Video</button>
      <button class="nav-item" data-view="lockscreen">Màn hình đăng nhập <span class="tag">P2</span></button>
      <button class="nav-item" data-view="audio">Giọng đọc & Thông báo <span class="tag">P2</span></button>
      <button class="nav-item" data-view="profiles">Cá nhân hóa (U1–U8)</button>
    </aside>

    <main class="workspace">
      <header class="topbar">
        <span id="cdpBadge" class="status-pill">Chế độ Aux Pane</span>
        <span id="activeProfileBadge" class="status-pill">Hồ sơ: U1</span>
      </header>
      <section id="viewContainer" class="view-container"></section>
    </main>
  </div>
  <script type="module" src="/app.js"></script>
</body>
</html>
```

Create `sidecars/studio_hub/web/styles.css`:
```css
:root {
  --bg: #080c14;
  --panel: rgba(15, 23, 42, 0.78);
  --border: rgba(56, 189, 248, 0.22);
  --accent: #38bdf8;
  --text: #e2e8f0;
  --muted: #94a3b8;
}
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Segoe UI', system-ui, sans-serif; background: var(--bg); color: var(--text); }
.studio-shell { display: grid; grid-template-columns: 230px 1fr; min-height: 100vh; }
.sidebar { border-right: 1px solid var(--border); padding: 14px 10px; background: #0a0f1a; display: flex; flex-direction: column; gap: 4px; }
.brand { display: flex; align-items: center; justify-content: space-between; padding: 6px 8px 12px; font-weight: 700; }
.badge { font-size: 11px; padding: 2px 6px; border-radius: 6px; background: rgba(56, 189, 248, 0.16); color: var(--accent); }
.nav-group { margin-top: 10px; padding: 4px 8px; font-size: 11px; color: var(--muted); letter-spacing: 0.06em; }
.nav-item { display: flex; justify-content: space-between; align-items: center; width: 100%; border: 1px solid transparent; background: transparent; color: var(--text); padding: 8px 10px; border-radius: 8px; cursor: pointer; text-align: left; font-size: 13px; }
.nav-item:hover { background: rgba(255, 255, 255, 0.05); }
.nav-item.active { background: rgba(56, 189, 248, 0.14); border-color: var(--border); color: #fff; }
.tag { font-size: 10px; color: var(--muted); border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 4px; padding: 1px 4px; }
.workspace { display: flex; flex-direction: column; padding: 16px; gap: 14px; }
.topbar { display: flex; justify-content: flex-end; gap: 8px; }
.status-pill { font-size: 12px; padding: 4px 10px; border-radius: 999px; background: var(--panel); border: 1px solid var(--border); }
.card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
.card { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.btn { background: var(--accent); color: #06101d; border: none; border-radius: 8px; padding: 7px 12px; font-weight: 600; cursor: pointer; }
.btn-ghost { background: rgba(255, 255, 255, 0.06); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px; cursor: pointer; }
```

Create `sidecars/studio_hub/web/app.js`:
```javascript
let sessionToken = "";
let state = null;
let mediaItems = [];
let activeView = "themes";

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  const res = await fetch(path, { ...options, headers });
  return res.json();
}

function render() {
  const container = document.getElementById("viewContainer");
  document.getElementById("activeProfileBadge").textContent = `Hồ sơ: ${state.activeProfileId}`;
  const profile = state.profiles[state.activeProfileId];
  document.getElementById("brandTitle").textContent = profile?.studioTitle || "AntiCustom Studio";

  if (activeView === "themes") {
    container.innerHTML = `
      <h2>Chủ đề & Màu sắc</h2>
      <div class="card-grid">
        ${state.themes.map((t) => `
          <div class="card">
            <strong>${t.name}</strong>
            <small>${t.mode.toUpperCase()} • ${t.accent}</small>
            <button class="btn" data-theme="${t.id}">${state.theme.id === t.id ? "Đang dùng" : "Áp dụng"}</button>
          </div>
        `).join("")}
      </div>`;
    container.querySelectorAll("[data-theme]").forEach((btn) => {
      btn.onclick = async () => {
        await api("/api/config", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ theme: { id: btn.dataset.theme } })
        });
        await refresh();
      };
    });
    return;
  }

  if (activeView === "media") {
    container.innerHTML = `
      <h2>Ảnh nền & Video MP4</h2>
      <input type="file" id="mediaUpload" accept=".mp4,.webm,.png,.jpg,.jpeg,.webp" />
      <div class="card-grid">
        ${mediaItems.map((m) => `
          <div class="card">
            <strong>${m.title}</strong>
            <small>${m.kind.toUpperCase()} • ${(m.size / 1024).toFixed(1)} KB</small>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn" data-apply="${m.id}">${state.media.activeId === m.id ? "Đang dùng" : "Áp dụng"}</button>
              <button class="btn-ghost" data-pl="${m.id}">${m.inPlaylist ? "✓ PL" : "+PL"}</button>
              <button class="btn-ghost" data-lock="${m.id}">${m.isLockScreen ? "✓ Đ.Nhập" : "Đ.Nhập"}</button>
              <button class="btn-ghost" data-del="${m.id}">Xóa</button>
            </div>
          </div>
        `).join("")}
      </div>`;
    document.getElementById("mediaUpload").onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await fetch("/api/media/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${sessionToken}`, "X-Filename": encodeURIComponent(file.name) },
        body: await file.arrayBuffer()
      });
      await refresh();
    };
    container.querySelectorAll("[data-apply]").forEach((b) => {
      b.onclick = async () => {
        await api("/api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: { activeId: b.dataset.apply } }) });
        await refresh();
      };
    });
    container.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => { await api(`/api/media/${b.dataset.del}`, { method: "DELETE" }); await refresh(); };
    });
    return;
  }

  if (activeView === "profiles") {
    container.innerHTML = `
      <h2>Cá nhân hóa (U1–U8)</h2>
      <div class="card-grid">
        ${Object.values(state.profiles).map((p) => `
          <div class="card">
            <strong>${p.id} — ${p.studioTitle}</strong>
            <small>${p.operatorId} • ${p.greeting}</small>
            <button class="btn" data-profile="${p.id}">${state.activeProfileId === p.id ? "Đang kích hoạt" : "Chuyển hồ sơ"}</button>
          </div>
        `).join("")}
      </div>`;
    container.querySelectorAll("[data-profile]").forEach((b) => {
      b.onclick = async () => {
        await api("/api/profile/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profileId: b.dataset.profile }) });
        await refresh();
      };
    });
    return;
  }

  container.innerHTML = `<div class="card"><h3>Phân hệ thuộc lộ trình Phase tiếp theo</h3><p>Module này đã được đặc tả đầy đủ trong tài liệu thiết kế và sẽ được kích hoạt ở các Phase 2–4.</p></div>`;
}

async function refresh() {
  const health = await api("/api/health");
  sessionToken = health.sessionToken;
  document.getElementById("cdpBadge").textContent = health.cdpConnected ? "CDP Đã kết nối" : "Chế độ Aux Pane";
  state = await api("/api/config");
  mediaItems = (await api("/api/media/list")).items || [];
  render();
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".nav-item").forEach((n) => n.classList.remove("active"));
    btn.classList.add("active");
    activeView = btn.dataset.view;
    render();
  };
});

await refresh();
const events = new EventSource("/api/events");
events.addEventListener("config:updated", refresh);
events.addEventListener("media:updated", refresh);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/web_ui.test.mjs`
Expected: PASS (`1` test passing, `0` failures)

- [ ] **Step 5: Commit**

```bash
git add sidecars/studio_hub/web/index.html sidecars/studio_hub/web/styles.css sidecars/studio_hub/web/app.js tests/web_ui.test.mjs
git commit -m "feat(phase1): add Studio Dashboard Aux-Pane web UI"
```

---

### Task 7: Optional CDP Bridge & Runtime 60fps Engine

**Files:**
- Create: `sidecars/studio_hub/cdp_bridge.mjs`
- Create: `runtime/engine.js`
- Test: `tests/cdp_bridge.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/cdp_bridge.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { isAntigravityUiTarget } from "../sidecars/studio_hub/cdp_bridge.mjs";

test("CDP target filter accepts Antigravity UI pages and ignores local dev servers", () => {
  assert.equal(isAntigravityUiTarget({ type: "page", url: "https://127.0.0.1:5387/workbench.html" }), true);
  assert.equal(isAntigravityUiTarget({ type: "page", url: "app://antigravity/index.html" }), true);
  assert.equal(isAntigravityUiTarget({ type: "page", url: "http://127.0.0.1:3000/" }), false);
  assert.equal(isAntigravityUiTarget({ type: "page", url: "http://localhost:5173/" }), false);
  assert.equal(isAntigravityUiTarget({ type: "background_page", url: "https://127.0.0.1:5387/" }), false);
});

test("runtime/engine.js handles document.hidden pause and clean teardown", async () => {
  const src = await fs.readFile(path.resolve(import.meta.dirname, "../runtime/engine.js"), "utf8");
  assert.ok(src.includes("visibilitychange"));
  assert.ok(src.includes("teardown"));
  assert.ok(!src.includes(":has("));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/cdp_bridge.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `sidecars/studio_hub/cdp_bridge.mjs`

- [ ] **Step 3: Write minimal implementation**

Create `sidecars/studio_hub/cdp_bridge.mjs`:
```javascript
// sidecars/studio_hub/cdp_bridge.mjs
export function isAntigravityUiTarget(target) {
  if (!target || target.type !== "page" || typeof target.url !== "string") {
    return false;
  }
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(target.url)) {
    return false;
  }
  return /^https:\/\/127\.0\.0\.1:\d+/i.test(target.url)
    || target.url.includes("workbench")
    || target.url.includes("launchpad")
    || target.url.startsWith("app://");
}

export function createCdpBridge({ port = Number(process.env.AGY_CDP_PORT || 0) } = {}) {
  let connected = false;
  return {
    isConnected() {
      return connected;
    },
    async attachIfAvailable() {
      if (!port) {
        connected = false;
        return false;
      }
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        const targets = await res.json();
        connected = Array.isArray(targets) && targets.some(isAntigravityUiTarget);
        return connected;
      } catch {
        connected = false;
        return false;
      }
    },
    async pushDelta() {
      return connected;
    }
  };
}
```

Create `runtime/engine.js`:
```javascript
// runtime/engine.js
const STYLE_ATTR = "data-anticustom-studio";

export function createRuntimeEngine(doc = document) {
  let videoEl = null;
  let styleEl = null;

  function onVisibilityChange() {
    if (!videoEl) return;
    if (doc.hidden) {
      videoEl.pause();
    } else {
      videoEl.play().catch(() => {});
    }
  }

  return {
    applyTheme(cssText, themeId) {
      doc.documentElement.setAttribute("data-acs-theme", themeId || "cyber-neon");
      if (!styleEl) {
        styleEl = doc.createElement("style");
        styleEl.setAttribute(STYLE_ATTR, "theme");
        doc.head.appendChild(styleEl);
      }
      styleEl.textContent = cssText;
    },
    applyVideoWallpaper(mediaUrl) {
      if (!mediaUrl) {
        if (videoEl) {
          videoEl.pause();
          videoEl.remove();
          videoEl = null;
        }
        return;
      }
      if (!videoEl) {
        videoEl = doc.createElement("video");
        videoEl.setAttribute(STYLE_ATTR, "wallpaper-video");
        videoEl.autoplay = true;
        videoEl.loop = true;
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.style.cssText = "position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1;pointer-events:none;";
        doc.body.prepend(videoEl);
        doc.addEventListener("visibilitychange", onVisibilityChange);
      }
      if (videoEl.src !== mediaUrl) {
        videoEl.src = mediaUrl;
      }
    },
    teardown() {
      doc.removeEventListener("visibilitychange", onVisibilityChange);
      doc.documentElement.removeAttribute("data-acs-theme");
      doc.querySelectorAll(`[${STYLE_ATTR}]`).forEach((el) => el.remove());
      videoEl = null;
      styleEl = null;
    }
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/cdp_bridge.test.mjs`
Expected: PASS (`2` tests passing, `0` failures)

- [ ] **Step 5: Commit**

```bash
git add sidecars/studio_hub/cdp_bridge.mjs runtime/engine.js tests/cdp_bridge.test.mjs
git commit -m "feat(phase1): add optional CDP bridge filter and 60fps runtime engine"
```

---

### Task 8: End-to-End Integration Verification & Local Install Script

**Files:**
- Create: `scripts/install-local.ps1`
- Create: `tests/integration.test.mjs`

- [ ] **Step 1: Write the failing test**

```javascript
// tests/integration.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStore } from "../sidecars/studio_hub/store.mjs";
import { createMediaManager } from "../sidecars/studio_hub/media_manager.mjs";
import { startStudioServer } from "../sidecars/studio_hub/server.mjs";

test("end-to-end Phase 1 workflow: boot -> upload -> switch profile -> fetch config", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-e2e-"));
  const store = await createStore(dir);
  const media = await createMediaManager(dir);
  const srv = await startStudioServer({ store, media, port: 0 });

  try {
    const base = `http://127.0.0.1:${srv.port}`;
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);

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
    assert.ok(cfg.compiledCss.includes("--acs-accent"));
  } finally {
    await srv.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/integration.test.mjs`
Expected: FAIL because `tests/integration.test.mjs` does not exist yet (before creation) or after creation verify it runs cleanly.

- [ ] **Step 3: Write minimal implementation**

Create `scripts/install-local.ps1`:
```powershell
$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot

Write-Host "[1/2] Kiem dinh plugin bang agy CLI..."
agy plugin validate --strict $RepoRoot
if ($LASTEXITCODE -ne 0) { throw "agy plugin validate failed" }

Write-Host "[2/2] Cai dat plugin vao Antigravity..."
agy plugin install $RepoRoot
if ($LASTEXITCODE -ne 0) { throw "agy plugin install failed" }

Write-Host "Hoan tat! Mo Antigravity va truy cap Customizations hoac link sidecar://anti-custom-studio/studio_hub/"
```

- [ ] **Step 4: Run full test suite and plugin validation**

Run: `node --test tests/*.test.mjs`
Expected: PASS (all `11` tests passing across `manifest`, `store`, `themes`, `media_manager`, `server`, `web_ui`, `cdp_bridge`, `integration`)

Run: `agy plugin validate --strict .`
Expected: Exit code `0` (valid Antigravity plugin)

- [ ] **Step 5: Commit**

```bash
git add scripts/install-local.ps1 tests/integration.test.mjs
git commit -m "feat(phase1): add end-to-end integration test and local install script"
```
