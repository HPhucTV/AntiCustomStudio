const THEMES = [
  {
    id: "prism-aurora",
    name: "Prism Aurora · Nebula Glass",
    mode: "dark",
    bg: "#090B10",
    sidebarBg: "#0D1119",
    titlebarBg: "#0C1018",
    surface: "rgba(18, 22, 34, 0.68)",
    composerBg: "rgba(15, 19, 30, 0.76)",
    composerBorder: "rgba(255, 255, 255, 0.20)",
    userBubbleBg: "rgba(24, 32, 52, 0.74)",
    border: "rgba(255, 255, 255, 0.08)",
    accent: "#60A5FA",
    accentStrong: "#3B82F6",
    text: "#ECEFF4",
    muted: "#94A3B8",
    auroraLeft: "rgba(217, 119, 6, 0.26)",
    auroraCenter: "rgba(20, 184, 166, 0.20)",
    auroraRight: "rgba(124, 58, 237, 0.28)",
    auroraMagenta: "rgba(192, 38, 211, 0.14)",
    prismaticRing: "conic-gradient(from 0deg, #f59e0b, #10b981, #38bdf8, #8b5cf6, #ec4899, #f59e0b)",
    defaultFont: "native"
  },
  {
    id: "cyber-neon",
    name: "Cyber Neon · Night City",
    mode: "dark",
    bg: "#080C14",
    sidebarBg: "#0A0F1B",
    titlebarBg: "#090E19",
    surface: "rgba(15, 23, 42, 0.72)",
    composerBg: "rgba(15, 23, 42, 0.80)",
    composerBorder: "rgba(56, 189, 248, 0.34)",
    userBubbleBg: "rgba(30, 41, 59, 0.78)",
    border: "rgba(56, 189, 248, 0.22)",
    accent: "#38BDF8",
    accentStrong: "#0EA5E9",
    text: "#E2E8F0",
    muted: "#94A3B8",
    auroraLeft: "rgba(14, 165, 233, 0.22)",
    auroraCenter: "rgba(56, 189, 248, 0.18)",
    auroraRight: "rgba(99, 102, 241, 0.24)",
    auroraMagenta: "rgba(56, 189, 248, 0.10)",
    prismaticRing: "conic-gradient(from 0deg, #38bdf8, #6366f1, #22d3ee, #38bdf8)",
    defaultFont: "cyberpunk"
  },
  {
    id: "liquid-glass",
    name: "Liquid Glass · Crystal",
    mode: "dark",
    bg: "#090D16",
    sidebarBg: "#0C111C",
    titlebarBg: "#0B101A",
    surface: "rgba(255, 255, 255, 0.06)",
    composerBg: "rgba(255, 255, 255, 0.08)",
    composerBorder: "rgba(255, 255, 255, 0.22)",
    userBubbleBg: "rgba(30, 41, 59, 0.65)",
    border: "rgba(255, 255, 255, 0.14)",
    accent: "#60A5FA",
    accentStrong: "#3B82F6",
    text: "#F8FAFC",
    muted: "#94A3B8",
    auroraLeft: "rgba(96, 165, 250, 0.18)",
    auroraCenter: "rgba(148, 163, 184, 0.14)",
    auroraRight: "rgba(139, 92, 246, 0.20)",
    auroraMagenta: "rgba(96, 165, 250, 0.10)",
    prismaticRing: "conic-gradient(from 0deg, #93c5fd, #c4b5fd, #60a5fa, #93c5fd)",
    defaultFont: "clean-sans"
  },
  {
    id: "tokyo-night",
    name: "Tokyo Neon Grid",
    mode: "dark",
    bg: "#100C1E",
    sidebarBg: "#130E24",
    titlebarBg: "#110D21",
    surface: "rgba(24, 18, 43, 0.78)",
    composerBg: "rgba(24, 18, 43, 0.84)",
    composerBorder: "rgba(192, 132, 252, 0.34)",
    userBubbleBg: "rgba(49, 28, 79, 0.72)",
    border: "rgba(168, 85, 247, 0.24)",
    accent: "#C084FC",
    accentStrong: "#A855F7",
    text: "#F3E8FF",
    muted: "#A78BFA",
    auroraLeft: "rgba(236, 72, 153, 0.22)",
    auroraCenter: "rgba(168, 85, 247, 0.20)",
    auroraRight: "rgba(99, 102, 241, 0.26)",
    auroraMagenta: "rgba(236, 72, 153, 0.16)",
    prismaticRing: "conic-gradient(from 0deg, #ec4899, #a855f7, #6366f1, #ec4899)",
    defaultFont: "cyberpunk"
  },
  {
    id: "minimal-obsidian",
    name: "Minimal Obsidian",
    mode: "dark",
    bg: "#0B0D12",
    sidebarBg: "#0E1117",
    titlebarBg: "#0D1016",
    surface: "rgba(17, 20, 28, 0.88)",
    composerBg: "rgba(19, 23, 32, 0.90)",
    composerBorder: "rgba(148, 163, 184, 0.22)",
    userBubbleBg: "rgba(30, 35, 48, 0.82)",
    border: "rgba(148, 163, 184, 0.14)",
    accent: "#E2E8F0",
    accentStrong: "#CBD5E1",
    text: "#F1F5F9",
    muted: "#64748B",
    auroraLeft: "rgba(148, 163, 184, 0.08)",
    auroraCenter: "rgba(100, 116, 139, 0.08)",
    auroraRight: "rgba(148, 163, 184, 0.08)",
    auroraMagenta: "rgba(100, 116, 139, 0.06)",
    prismaticRing: "conic-gradient(from 0deg, #94a3b8, #e2e8f0, #64748b, #94a3b8)",
    defaultFont: "native"
  },
  {
    id: "aurora-mesh",
    name: "Aurora Mesh",
    mode: "dark",
    bg: "#061317",
    sidebarBg: "#08181D",
    titlebarBg: "#07151A",
    surface: "rgba(10, 30, 36, 0.74)",
    composerBg: "rgba(10, 30, 36, 0.82)",
    composerBorder: "rgba(52, 211, 153, 0.30)",
    userBubbleBg: "rgba(14, 48, 56, 0.76)",
    border: "rgba(16, 185, 129, 0.22)",
    accent: "#34D399",
    accentStrong: "#10B981",
    text: "#ECFDF5",
    muted: "#6EE7B7",
    auroraLeft: "rgba(16, 185, 129, 0.24)",
    auroraCenter: "rgba(14, 165, 233, 0.18)",
    auroraRight: "rgba(52, 211, 153, 0.22)",
    auroraMagenta: "rgba(6, 182, 212, 0.14)",
    prismaticRing: "conic-gradient(from 0deg, #10b981, #06b6d4, #34d399, #10b981)",
    defaultFont: "clean-sans"
  },
  {
    id: "organic-biophilic",
    name: "Organic Biophilic · Light",
    mode: "light",
    bg: "#F4F7F5",
    sidebarBg: "#EBF1ED",
    titlebarBg: "#E8EFEA",
    surface: "rgba(255, 255, 255, 0.84)",
    composerBg: "rgba(255, 255, 255, 0.90)",
    composerBorder: "rgba(21, 128, 61, 0.26)",
    userBubbleBg: "rgba(220, 238, 226, 0.86)",
    border: "rgba(21, 128, 61, 0.18)",
    accent: "#15803D",
    accentStrong: "#166534",
    text: "#0F172A",
    muted: "#475569",
    auroraLeft: "rgba(34, 197, 94, 0.16)",
    auroraCenter: "rgba(20, 184, 166, 0.12)",
    auroraRight: "rgba(234, 179, 8, 0.14)",
    auroraMagenta: "rgba(34, 197, 94, 0.08)",
    prismaticRing: "conic-gradient(from 0deg, #16a34a, #14b8a6, #eab308, #16a34a)",
    defaultFont: "biophilic"
  }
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

export function sanitizeCssImageUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (/['"()\r\n\\]/.test(raw)) return "";
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return raw;
  }
  if (raw.includes(";")) return "";
  if (/^(https:\/\/[^\s]+|http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/[^\s]*)?|blob:[^\s]+)$/i.test(raw)) {
    return raw;
  }
  return "";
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

  const opacity = Math.min(1, Math.max(0.15, Number(themeConfig.opacity ?? 0.84)));
  const blurPx = surface.id === "pure-solid"
    ? 0
    : Math.min(24, Math.max(0, Number(themeConfig.blurPx ?? 16) * surface.blurMultiplier));
  const auroraIntensity = Math.min(1.5, Math.max(0, Number(themeConfig.auroraIntensity ?? 0.9)));
  const codeDustOpacity = Math.min(0.15, Math.max(0, Number(themeConfig.codeDustOpacity ?? 0.045)));

  return `:root[data-acs-theme="${theme.id}"] {
  --acs-bg: ${theme.bg};
  --acs-sidebar-bg: ${theme.sidebarBg};
  --acs-titlebar-bg: ${theme.titlebarBg};
  --acs-surface: ${theme.surface};
  --acs-composer-bg: ${theme.composerBg};
  --acs-composer-border: ${theme.composerBorder};
  --acs-user-bubble-bg: ${theme.userBubbleBg};
  --acs-border: ${theme.border};
  --acs-accent: ${theme.accent};
  --acs-accent-strong: ${theme.accentStrong};
  --acs-text: ${theme.text};
  --acs-muted: ${theme.muted};
  --acs-aurora-left: ${theme.auroraLeft};
  --acs-aurora-center: ${theme.auroraCenter};
  --acs-aurora-right: ${theme.auroraRight};
  --acs-aurora-magenta: ${theme.auroraMagenta};
  --acs-aurora-intensity: ${auroraIntensity};
  --acs-code-dust-opacity: ${codeDustOpacity};
  --acs-prism-ring: ${theme.prismaticRing};
  --acs-font: ${fontStack};
  --acs-opacity: ${opacity};
  --acs-blur: ${blurPx.toFixed(1)}px;
}`;
}

export function buildAntigravityHostCss(
  themeConfig = {},
  { hasMedia = false, hasVideoMedia = false, profile = null } = {}
) {
  const theme = THEMES.find((t) => t.id === themeConfig.id) || THEMES[0];
  const surface = SURFACES.find((s) => s.id === themeConfig.surfaceMode) || SURFACES[0];
  const resolvedFontId = themeConfig.fontId === "auto" ? theme.defaultFont : themeConfig.fontId;
  let fontStack = (FONTS.find((f) => f.id === resolvedFontId) || FONTS[1]).stack;

  if (themeConfig.fontId === "custom") {
    const clean = sanitizeFontName(themeConfig.customFontName);
    fontStack = clean ? `'${clean}', 'Segoe UI', sans-serif` : FONTS[1].stack;
  }

  const isDark = theme.mode !== "light";
  const isSolid = surface.id === "pure-solid";
  const blurPx = isSolid
    ? 0
    : Math.min(24, Math.max(0, Number(themeConfig.blurPx ?? 16) * surface.blurMultiplier));
  const usePrebakedGlass = themeConfig.prebakedGlass !== false && hasMedia && !hasVideoMedia && !isSolid && blurPx > 0;
  const blurRule = (isSolid || usePrebakedGlass) ? "none" : `blur(${blurPx.toFixed(1)}px) saturate(165%)`;
  const shellBg = hasMedia ? "transparent" : theme.bg;
  const sidebarBg = isSolid
    ? theme.sidebarBg
    : isDark
      ? "linear-gradient(180deg, rgba(13, 17, 25, 0.78) 0%, rgba(9, 11, 16, 0.70) 100%)"
      : "linear-gradient(180deg, rgba(244, 247, 245, 0.82) 0%, rgba(235, 241, 237, 0.74) 100%)";
  const titlebarBg = isSolid
    ? theme.titlebarBg
    : isDark
      ? "linear-gradient(180deg, rgba(12, 16, 24, 0.82), rgba(10, 14, 22, 0.68))"
      : "linear-gradient(180deg, rgba(240, 245, 241, 0.84), rgba(232, 239, 234, 0.72))";

  return `${buildThemeCss(themeConfig)}

:root, html, body {
  color-scheme: ${isDark ? "dark" : "light"} !important;
  --background: ${theme.bg} !important;
  --foreground: ${theme.text} !important;
  --primary: ${theme.accent} !important;
  --primary-foreground: ${isDark ? "#090B10" : "#FFFFFF"} !important;
  --link: ${theme.accent} !important;
  --secondary: ${isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.06)"} !important;
  --secondary-foreground: ${theme.text} !important;
  --muted: ${isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(15, 23, 42, 0.05)"} !important;
  --muted-foreground: ${theme.muted} !important;
  --sidebar: ${theme.sidebarBg} !important;
  --sidebar-secondary: ${isDark ? "rgba(96, 165, 250, 0.14)" : "rgba(21, 128, 61, 0.12)"} !important;
  --content: ${shellBg} !important;
  --card: ${theme.surface} !important;
  --card-border: ${theme.border} !important;
  --border: ${theme.border} !important;
  --shell: ${shellBg} !important;
  --shell-canvas: ${shellBg} !important;
  --glass: ${theme.composerBg} !important;
  --glass-border: ${theme.composerBorder} !important;
  font-family: ${fontStack};
}

html, body {
  background-color: ${theme.bg} !important;
}

#root {
  position: relative !important;
  z-index: 1 !important;
}

#root,
.agy-shell,
body[data-agy-theme] .agy-shell,
.agy-inset-shell,
body[data-agy-theme] .agy-inset-shell,
.agy-sheet,
.agy-sheet[data-sheet-inset],
.agy-sheet[data-sheet-inset] [data-main-content-body],
[data-main-content-body],
[data-testid="conversation-view"],
[data-testid="conversation-list-sidebar"],
[data-testid="conversation-list-sidebar"] .bg-sidebar,
.absolute.bottom-0.z-10.pointer-events-none,
.absolute.bottom-0.z-10.pointer-events-none.left-4 {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
}

.shrink-0.flex.bg-sidebar {
  position: relative !important;
  z-index: 90 !important;
  background: ${titlebarBg} !important;
  backdrop-filter: ${blurRule} !important;
  border-bottom: 1px solid ${theme.border} !important;
}

[data-testid="title-menu-bar"] {
  background: transparent !important;
  backdrop-filter: none !important;
}

[data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full {
  background: ${sidebarBg} !important;
  backdrop-filter: ${blurRule} !important;
  border-right: 1px solid ${theme.border} !important;
}

[data-testid="conversation-row-sidebar"][data-active="true"],
[data-testid="conversation-row-sidebar"][aria-current="page"],
[data-testid="conversation-row-sidebar"].bg-onyx-selected,
[data-testid="conversation-row-sidebar"].bg-sidebar-secondary {
  background: ${isDark ? "rgba(96, 165, 250, 0.16)" : "rgba(21, 128, 61, 0.14)"} !important;
  border-radius: 10px !important;
}

[data-testid="agent-input-box"] {
  background: transparent !important;
  backdrop-filter: none !important;
}

.surface-composer {
  background: transparent !important;
  padding: 0 !important;
  border-radius: 22px !important;
}

.surface-composer-card {
  background: ${theme.composerBg} !important;
  border: 1px solid ${theme.composerBorder} !important;
  border-radius: 21px !important;
  backdrop-filter: ${blurRule} !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 12px 34px rgba(0, 0, 0, 0.48) !important;
}

[data-testid="user-message-bubble"],
.agy-user-bubble {
  background: ${theme.userBubbleBg} !important;
  border: 1px solid ${theme.border} !important;
  backdrop-filter: ${blurRule} !important;
}

.agy-composer-footer button:last-of-type {
  position: relative !important;
  box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.20), 0 0 14px rgba(139, 92, 246, 0.35) !important;
}

pre, code, .monaco-editor {
  font-family: 'JetBrains Mono', 'Cascadia Code', ui-monospace, SFMono-Regular, Consolas, monospace;
}${themeConfig.wideTableScroll !== false ? `

.agy-shell [data-testid="agent-response"] .md-table-wrap,
.agy-shell [data-testid="agent-response"] table {
  display: block !important;
  max-width: 100% !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  scrollbar-width: auto !important;
}` : ""}${(() => {
    const safeAvatar = sanitizeCssImageUrl(profile?.avatarUrl);
    if (!safeAvatar) return "";
    const avSize = Math.max(18, Math.min(48, Number(profile?.avatarSize) || 28));
    const rawRadius = Number(profile?.avatarRadius ?? 50);
    const avRadius = Math.max(0, Math.min(50, Number.isFinite(rawRadius) ? rawRadius : 50));
    return `

.agy-shell [data-testid="user-message"] {
  position: relative !important;
  padding-right: ${avSize + 10}px !important;
}

.agy-shell [data-testid="user-message"]::after {
  content: "" !important;
  position: absolute !important;
  top: 8px !important;
  right: 8px !important;
  width: ${avSize}px !important;
  height: ${avSize}px !important;
  border-radius: ${avRadius}% !important;
  background-image: url("${safeAvatar}") !important;
  background-size: cover !important;
  background-position: center !important;
  background-repeat: no-repeat !important;
  pointer-events: none !important;
}`;
  })()}`;
}
