import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildAntigravityHostCss, listThemes, resolveGalaxyFxMode } from "./themes.mjs";

const BINDING_NAME = "__acsStudioInvoke";

export const GREETING_RX = /^(?:Hey\s+[^,!.?\n]+,\s*what\s+(?:should|are)\s+we\s+build(?:ing)?\s+today\??|Good\s+to\s+see\s+you,\s*[^.!\n]+[.]\s*What['’]s\s+next\??|What\s+(?:should|are)\s+we\s+build(?:ing)?\s+today\??|Welcome\s+back(?:\b|[,.!\s]).*|Where\s+should\s+we\s+pick\s+up\??|Ready\s+(?:to\s+build|when\s+you\s+are)(?:\b|[,.!\s]).*)$/i;

export function matchesDefaultGreeting(text) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed || trimmed.length > 160) return false;
  return GREETING_RX.test(trimmed);
}

export function sanitizeBgPosition(pos) {
  const s = String(pos ?? "").trim().replace(/\s+/g, " ");
  if (!s) return "center 30%";
  const token = "(?:left|center|right|top|bottom|-?\\d{1,4}(?:\\.\\d{1,2})?(?:%|px))";
  const rx = new RegExp(`^${token}(?:\\s+${token})?$`, "i");
  return rx.test(s) ? s.toLowerCase() : "center 30%";
}

export function computeHoleClipPath(shellRect, holeRect) {
  if (!shellRect || !holeRect) return "";
  const sLeft = Number(shellRect.left ?? shellRect.x ?? 0);
  const sTop = Number(shellRect.top ?? shellRect.y ?? 0);
  const sWidth = Number(shellRect.width ?? (shellRect.right !== undefined ? Number(shellRect.right) - sLeft : 0));
  const sHeight = Number(shellRect.height ?? (shellRect.bottom !== undefined ? Number(shellRect.bottom) - sTop : 0));
  const hLeft = Number(holeRect.left ?? holeRect.x ?? 0);
  const hTop = Number(holeRect.top ?? holeRect.y ?? 0);
  const hWidth = Number(holeRect.width ?? (holeRect.right !== undefined ? Number(holeRect.right) - hLeft : 0));
  const hHeight = Number(holeRect.height ?? (holeRect.bottom !== undefined ? Number(holeRect.bottom) - hTop : 0));
  if (
    !Number.isFinite(sLeft) || !Number.isFinite(sTop) || !Number.isFinite(sWidth) || !Number.isFinite(sHeight)
    || !Number.isFinite(hLeft) || !Number.isFinite(hTop) || !Number.isFinite(hWidth) || !Number.isFinite(hHeight)
    || sWidth <= 0 || sHeight <= 0 || hWidth <= 0 || hHeight <= 0
  ) {
    return "";
  }
  const W = Math.round(sWidth);
  const H = Math.round(sHeight);
  const relL = Math.max(0, Math.round(hLeft - sLeft));
  const relT = Math.max(0, Math.round(hTop - sTop));
  const relR = Math.min(W, Math.round(hLeft + hWidth - sLeft));
  const relB = Math.min(H, Math.round(hTop + hHeight - sTop));
  if (relR <= relL || relB <= relT) {
    return "";
  }
  return `polygon(evenodd, 0 0, ${W}px 0, ${W}px ${H}px, 0 ${H}px, 0 0, ${relL}px ${relT}px, ${relL}px ${relB}px, ${relR}px ${relB}px, ${relR}px ${relT}px, ${relL}px ${relT}px)`;
}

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

export function resolveDevToolsPortCandidates({
  platform = process.platform,
  env = process.env,
  home = os.homedir(),
  existsImpl = fs.existsSync,
  statImpl = fs.statSync
} = {}) {
  const ports = [];
  const seenPorts = new Set();
  const addPort = (p) => {
    const clean = String(p || "").trim();
    if (/^\d{1,5}$/.test(clean)) {
      const num = Number(clean);
      if (num >= 1 && num <= 65535 && !seenPorts.has(num)) {
        seenPorts.add(num);
        ports.push(num);
      }
    }
  };

  if (env.AGY_CDP_PORT) addPort(env.AGY_CDP_PORT);

  const candidates = [];
  if (platform === "win32") {
    const appData = env.APPDATA || path.join(home, "AppData", "Roaming");
    candidates.push(
      path.join(appData, "Antigravity", "DevToolsActivePort"),
      path.join(appData, "Antigravity - Insiders", "DevToolsActivePort"),
      path.join(appData, "Antigravity IDE", "DevToolsActivePort")
    );
  } else if (platform === "darwin") {
    candidates.push(
      path.join(home, "Library", "Application Support", "Antigravity", "DevToolsActivePort"),
      path.join(home, "Library", "Application Support", "Antigravity - Insiders", "DevToolsActivePort"),
      path.join(home, "Library", "Application Support", "Antigravity IDE", "DevToolsActivePort")
    );
  } else {
    const xdg = env.XDG_CONFIG_HOME || path.join(home, ".config");
    candidates.push(
      path.join(xdg, "Antigravity", "DevToolsActivePort"),
      path.join(xdg, "antigravity", "DevToolsActivePort"),
      path.join(xdg, "Antigravity - Insiders", "DevToolsActivePort"),
      path.join(xdg, "Antigravity IDE", "DevToolsActivePort")
    );
  }

  const files = candidates
    .filter((filePath) => {
      try { return Boolean(existsImpl(filePath)); } catch { return false; }
    })
    .map((filePath) => {
      let mtimeMs = 0;
      try { mtimeMs = Number(statImpl(filePath)?.mtimeMs) || 0; } catch {}
      return { filePath, mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map((entry) => entry.filePath);

  for (const filePath of files) {
    try {
      const firstLine = fs.readFileSync(filePath, "utf8").split(/\r?\n/)[0];
      addPort(firstLine);
    } catch {
      // Ignore unreadable port file
    }
  }

  return { files, ports };
}

function pageRuntimeBootstrap(owner, hash, bindingName, initialState) {
  try {
    if (typeof window !== "undefined" && window.self !== window.top) return "child-frame";
  } catch {
    return "child-frame";
  }
  if (globalThis.__acsStudioRuntime?.owner > owner) return "superseded";
  if (globalThis.__acsStudioRuntime?.owner === owner && globalThis.__acsStudioRuntime?.hash === hash) {
    globalThis.__acsStudioRuntime.applyState(initialState);
    return true;
  }
  globalThis.__acsStudioRuntime?.dispose?.();

  let state = initialState || {};
  let disposed = false;
  let styleEl = null;
  let metricsStyleEl = null;
  let lastMetricsCss = "";
  let holeClipCss = "";
  let bakedGlassCss = "";
  let bgLayerEl = null;
  let videoEl = null;
  let imgEl = null;
  let tokenHost = null;
  let modalHost = null;
  let modalAbortCtrl = null;
  let lockHost = null;
  let lockAbortCtrl = null;
  let lockCleanup = null;
  let bootShown = false;
  let galaxyRaf = 0;
  let galaxyMode = "off";
  let galaxyStars = [];
  let galaxyMeteors = [];
  let lastGalaxyFrame = 0;
  let blurGen = 0;
  let lastBakedKey = "";
  const bakedGlassCache = new Map();
  const originalGreetings = new Map();
  const originalTexts = new Map();
  const pendingInvokes = new Map();
  let invokeCounter = 1;
  const greetingRx = /^(?:Hey\s+[^,!.?\n]+,\s*what\s+(?:should|are)\s+we\s+build(?:ing)?\s+today\??|Good\s+to\s+see\s+you,\s*[^.!\n]+[.]\s*What['’]s\s+next\??|What\s+(?:should|are)\s+we\s+build(?:ing)?\s+today\??|Welcome\s+back(?:\b|[,.!\s]).*|Where\s+should\s+we\s+pick\s+up\??|Ready\s+(?:to\s+build|when\s+you\s+are)(?:\b|[,.!\s]).*)$/i;

  function sanitizeBgPos(pos) {
    const s = String(pos ?? "").trim().replace(/\s+/g, " ");
    if (!s) return "center 30%";
    const token = "(?:left|center|right|top|bottom|-?\\d{1,4}(?:\\.\\d{1,2})?(?:%|px))";
    const rx = new RegExp(`^${token}(?:\\s+${token})?$`, "i");
    return rx.test(s) ? s.toLowerCase() : "center 30%";
  }

  function computeHoleClip(shellRect, holeRect) {
    if (!shellRect || !holeRect) return "";
    const sLeft = Number(shellRect.left ?? shellRect.x ?? 0);
    const sTop = Number(shellRect.top ?? shellRect.y ?? 0);
    const sWidth = Number(shellRect.width ?? 0);
    const sHeight = Number(shellRect.height ?? 0);
    const hLeft = Number(holeRect.left ?? holeRect.x ?? 0);
    const hTop = Number(holeRect.top ?? holeRect.y ?? 0);
    const hWidth = Number(holeRect.width ?? 0);
    const hHeight = Number(holeRect.height ?? 0);
    if (sWidth <= 0 || sHeight <= 0 || hWidth <= 0 || hHeight <= 0) return "";
    const W = Math.round(sWidth);
    const H = Math.round(sHeight);
    const relL = Math.max(0, Math.round(hLeft - sLeft));
    const relT = Math.max(0, Math.round(hTop - sTop));
    const relR = Math.min(W, Math.round(hLeft + hWidth - sLeft));
    const relB = Math.min(H, Math.round(hTop + hHeight - sTop));
    if (relR <= relL || relB <= relT) return "";
    return `polygon(evenodd, 0 0, ${W}px 0, ${W}px ${H}px, 0 ${H}px, 0 0, ${relL}px ${relT}px, ${relL}px ${relB}px, ${relR}px ${relB}px, ${relR}px ${relT}px, ${relL}px ${relT}px)`;
  }

  function stopGalaxyCanvas() {
    if (galaxyRaf) {
      cancelAnimationFrame(galaxyRaf);
      galaxyRaf = 0;
    }
    const cvs = bgLayerEl?.querySelector?.('[data-acs-role="galaxy-canvas"]');
    if (cvs) {
      cvs.style.display = "none";
      const ctx = cvs.getContext?.("2d");
      if (ctx) ctx.clearRect(0, 0, cvs.width, cvs.height);
    }
    galaxyMode = "off";
  }

  function syncGalaxyCanvas() {
    if (disposed || !bgLayerEl) return;
    const cvs = bgLayerEl.querySelector?.('[data-acs-role="galaxy-canvas"]');
    if (!cvs) return;
    const reduced = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    const surfaceMode = state.config?.theme?.surfaceMode || "liquid-glass";
    const targetMode = (reduced || surfaceMode === "pure-solid") ? "off" : (state.resolvedGalaxyFx || "off");
    if (targetMode !== "starfield" && targetMode !== "shooting-stars") {
      stopGalaxyCanvas();
      return;
    }
    galaxyMode = targetMode;
    cvs.style.display = "block";
    if (galaxyStars.length === 0) {
      const palette = Array.isArray(state.starPalette) && state.starPalette.length
        ? state.starPalette
        : ["#F8FAFC", "#8D7CEE", "#38BDF8", "#FDE047"];
      for (let i = 0; i < 72; i++) {
        galaxyStars.push({
          x: Math.random(),
          y: Math.random(),
          size: (i % 3 === 0) ? 1.8 : 1.1,
          alpha: 0.25 + Math.random() * 0.65,
          speed: 0.008 + Math.random() * 0.018,
          dir: i % 2 === 0 ? 1 : -1,
          vx: (Math.random() - 0.5) * 0.00018,
          vy: (Math.random() - 0.5) * 0.00018,
          color: palette[i % palette.length]
        });
      }
      galaxyMeteors = [
        { active: false, timer: 60, x: 0.2, y: 0, len: 90, speed: 9, alpha: 1 },
        { active: false, timer: 180, x: 0.7, y: 0, len: 70, speed: 7.5, alpha: 1 }
      ];
    }
    if (galaxyRaf) return;
    const tickGalaxy = (ts) => {
      if (disposed || galaxyMode === "off") {
        galaxyRaf = 0;
        return;
      }
      if (document.hidden) {
        galaxyRaf = 0;
        return;
      }
      if (ts - lastGalaxyFrame >= 33) {
        lastGalaxyFrame = ts;
        const w = Math.max(1, window.innerWidth || 1280);
        const h = Math.max(1, window.innerHeight || 720);
        if (cvs.width !== w) cvs.width = w;
        if (cvs.height !== h) cvs.height = h;
        const ctx = cvs.getContext?.("2d");
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          for (const s of galaxyStars) {
            s.x = (s.x + s.vx + 1) % 1;
            s.y = (s.y + s.vy + 1) % 1;
            s.alpha += s.speed * s.dir;
            if (s.alpha >= 0.95 || s.alpha <= 0.18) s.dir *= -1;
            ctx.globalAlpha = Math.max(0.15, Math.min(0.95, s.alpha));
            ctx.fillStyle = s.color;
            ctx.fillRect(Math.round(s.x * w), Math.round(s.y * h), s.size, s.size);
          }
          if (galaxyMode === "shooting-stars") {
            const angle = Math.PI / 4;
            for (const m of galaxyMeteors) {
              if (!m.active) {
                m.timer -= 1;
                if (m.timer <= 0) {
                  m.active = true;
                  m.x = Math.random() * w * 0.85;
                  m.y = Math.random() * h * 0.25;
                  m.alpha = 1;
                }
                continue;
              }
              m.x += m.speed * Math.cos(angle);
              m.y += m.speed * Math.sin(angle);
              m.alpha -= 0.022;
              if (m.alpha <= 0 || m.x > w + 100 || m.y > h + 100) {
                m.active = false;
                m.timer = 110 + Math.floor(Math.random() * 190);
                continue;
              }
              const tx = m.x - m.len * Math.cos(angle);
              const ty = m.y - m.len * Math.sin(angle);
              const grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
              grad.addColorStop(0, `rgba(248, 250, 252, ${m.alpha.toFixed(2)})`);
              grad.addColorStop(1, "rgba(141, 124, 238, 0)");
              ctx.globalAlpha = 1;
              ctx.strokeStyle = grad;
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(m.x, m.y);
              ctx.lineTo(tx, ty);
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;
        }
      }
      galaxyRaf = requestAnimationFrame(tickGalaxy);
    };
    galaxyRaf = requestAnimationFrame(tickGalaxy);
  }

  function releaseVideoDecoder(v) {
    if (!v) return;
    try {
      v.pause();
      v.style.display = "none";
      v.removeAttribute("src");
      v.removeAttribute("poster");
      v.load();
      v.remove();
    } catch {}
  }

  function flushMetricsStyle() {
    if (disposed) return;
    const css = [holeClipCss, bakedGlassCss].filter(Boolean).join("\n");
    if (css === lastMetricsCss && (!css || metricsStyleEl?.isConnected)) return;
    lastMetricsCss = css;
    if (!css) {
      if (metricsStyleEl) metricsStyleEl.textContent = "";
      return;
    }
    if (!metricsStyleEl || !metricsStyleEl.isConnected) {
      metricsStyleEl = document.createElement("style");
      metricsStyleEl.id = "acs-metrics-style";
      metricsStyleEl.setAttribute("data-anticustom-studio", "metrics-style");
      document.head?.appendChild(metricsStyleEl);
    }
    metricsStyleEl.textContent = css;
  }

  function applyBakedGlassUrl(key, blobUrl) {
    lastBakedKey = key;
    bakedGlassCss = [
      `:root { --acs-baked-glass-bg: url("${blobUrl}"); }`,
      `.shrink-0.flex.bg-sidebar, [data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full, .surface-composer-card {`,
      `  background-image: var(--acs-baked-glass-bg) !important;`,
      `  background-size: cover !important;`,
      `  background-position: center !important;`,
      `  background-attachment: fixed !important;`,
      `}`
    ].join("\n");
    flushMetricsStyle();
  }

  function syncPrebakedGlass(wpUrl, blurPx, surfaceMode) {
    const media = state.activeMedia;
    if (
      disposed
      || media?.kind !== "image"
      || !wpUrl
      || state.config?.theme?.prebakedGlass === false
      || surfaceMode === "pure-solid"
      || !(blurPx > 0)
    ) {
      blurGen++;
      lastBakedKey = "";
      bakedGlassCss = "";
      flushMetricsStyle();
      return;
    }
    const key = `${wpUrl}|${blurPx}`;
    if (key === lastBakedKey && bakedGlassCss) return;
    if (bakedGlassCache.has(key)) {
      const cachedUrl = bakedGlassCache.get(key);
      bakedGlassCache.delete(key);
      bakedGlassCache.set(key, cachedUrl);
      applyBakedGlassUrl(key, cachedUrl);
      return;
    }
    const myGen = ++blurGen;
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => {
      if (disposed || myGen !== blurGen) return;
      try {
        const natW = im.naturalWidth || im.width || 0;
        const natH = im.naturalHeight || im.height || 0;
        if (!natW || !natH) return;
        const scale = natW > 960 ? 960 / natW : 1;
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.filter = `blur(${Math.max(2, Math.round(blurPx * 0.65))}px)`;
        ctx.drawImage(im, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (disposed || myGen !== blurGen || !blob) return;
          const blobUrl = URL.createObjectURL(blob);
          if (bakedGlassCache.size >= 6) {
            const oldestKey = bakedGlassCache.keys().next().value;
            const oldUrl = bakedGlassCache.get(oldestKey);
            bakedGlassCache.delete(oldestKey);
            try { URL.revokeObjectURL(oldUrl); } catch {}
          }
          bakedGlassCache.set(key, blobUrl);
          applyBakedGlassUrl(key, blobUrl);
        }, "image/webp", 0.82);
      } catch {}
    };
    im.src = wpUrl;
  }

  function syncShellMetrics() {
    if (disposed) return;
    const hasHole = document.body?.getAttribute("data-has-browser-hole") === "true";
    if (!hasHole) {
      holeClipCss = "";
      flushMetricsStyle();
      return;
    }
    const candidates = document.querySelectorAll('[data-testid="browser-pane"], [data-side-panel-body], [data-aux-pane-body]');
    let holeRect = null;
    for (const el of candidates) {
      if (el.closest('[data-side-panel-open="false"], [data-aux-pane-open="false"]')) continue;
      const st = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
      if (st && (st.display === "none" || st.visibility === "hidden")) continue;
      const r = el.getBoundingClientRect();
      if (r && r.width > 0 && r.height > 0) {
        holeRect = r;
        break;
      }
    }
    const shellRect = (bgLayerEl || document.body)?.getBoundingClientRect?.();
    const clip = holeRect && shellRect ? computeHoleClip(shellRect, holeRect) : "";
    holeClipCss = clip ? `[data-anticustom-studio="bg-layer"] { clip-path: ${clip}; }` : "";
    flushMetricsStyle();
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function invokeSidecar(payload, timeoutMs = 10000) {
    const fn = globalThis[bindingName];
    if (typeof fn !== "function") return Promise.resolve({ ok: false, error: "Bridge unavailable" });
    return new Promise((resolve) => {
      const replyId = `acs_${invokeCounter++}_${Date.now()}`;
      const timer = setTimeout(() => {
        pendingInvokes.delete(replyId);
        resolve({ ok: false, error: "Timeout" });
      }, timeoutMs);
      pendingInvokes.set(replyId, (data) => {
        clearTimeout(timer);
        resolve(data || { ok: true });
      });
      try {
        fn(JSON.stringify({ ...payload, replyId }));
      } catch (err) {
        clearTimeout(timer);
        pendingInvokes.delete(replyId);
        resolve({ ok: false, error: err?.message || "Invoke error" });
      }
    });
  }

  function applyThemeLayer() {
    if (disposed || !document.head || !document.body) return;
    const themeId = state.config?.theme?.id || "prism-aurora";
    document.documentElement.setAttribute("data-acs-theme", themeId);

    if (!styleEl || !styleEl.isConnected) {
      styleEl = document.createElement("style");
      styleEl.setAttribute("data-anticustom-studio", "host-theme");
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = state.hostCss || "";

    if (!bgLayerEl || !bgLayerEl.isConnected) {
      bgLayerEl = document.createElement("div");
      bgLayerEl.setAttribute("data-anticustom-studio", "bg-layer");
      bgLayerEl.style.cssText = "position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;";
      bgLayerEl.innerHTML = [
        '<div data-acs-role="media-slot" style="position:absolute;inset:0;"></div>',
        '<canvas data-acs-role="galaxy-canvas" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none;"></canvas>',
        '<div data-acs-role="codedust" style="position:absolute;inset:0;pointer-events:none;opacity:var(--acs-code-dust-opacity,0.045);background-image:url(\'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22360%22 height=%22120%22%3E%3Ctext x=%2212%22 y=%2224%22 fill=%22%2394a3b8%22 font-family=%22monospace%22 font-size=%2210%22%3Econst aurora = createNebulaGlass({ blur: 16, fps: 60 });%3C/text%3E%3Ctext x=%2248%22 y=%2258%22 fill=%22%2364748b%22 font-family=%22monospace%22 font-size=%2210%22%3Econversations/*.db -%3E decode_tok_s + cache_hit_pct%3C/text%3E%3Ctext x=%2220%22 y=%2294%22 fill=%22%2394a3b8%22 font-family=%22monospace%22 font-size=%2210%22%3Ewindow5h.remainingPct = 1 - weightedUsed / limit;%3C/text%3E%3C/svg%3E\');"></div>',
        '<div data-acs-role="aurora" style="position:absolute;inset:0;pointer-events:none;opacity:var(--acs-aurora-intensity,0.9);background:radial-gradient(48% 55% at 14% 98%,var(--acs-aurora-left,rgba(217,119,6,0.26)),transparent 72%),radial-gradient(46% 50% at 50% 99%,var(--acs-aurora-center,rgba(20,184,166,0.20)),transparent 72%),radial-gradient(50% 58% at 88% 96%,var(--acs-aurora-right,rgba(124,58,237,0.28)),transparent 72%),radial-gradient(34% 40% at 72% 88%,var(--acs-aurora-magenta,rgba(192,38,211,0.14)),transparent 70%);"></div>'
      ].join("");
      document.body.prepend(bgLayerEl);
    }

    const mediaSlot = bgLayerEl.querySelector('[data-acs-role="media-slot"]');
    const media = state.activeMedia;
    const objPos = sanitizeBgPos(state.config?.media?.bgPosition || "center 30%");
    const blurPx = Number(state.config?.theme?.blurPx ?? 14);
    const surfaceMode = state.config?.theme?.surfaceMode || "liquid-glass";

    if (!media || !media.url) {
      if (videoEl) { releaseVideoDecoder(videoEl); videoEl = null; }
      if (imgEl) { imgEl.remove(); imgEl = null; }
      syncPrebakedGlass("", blurPx, surfaceMode);
    } else if (media.kind === "video") {
      if (imgEl) { imgEl.remove(); imgEl = null; }
      if (!videoEl || !videoEl.isConnected) {
        videoEl = document.createElement("video");
        videoEl.setAttribute("data-anticustom-studio", "wallpaper-video");
        videoEl.autoplay = true;
        videoEl.loop = true;
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.style.cssText = "width:100%;height:100%;object-fit:cover;opacity:0.48;";
        mediaSlot?.appendChild(videoEl);
      }
      videoEl.style.objectPosition = objPos;
      if (videoEl.src !== media.url) videoEl.src = media.url;
      if (document.hidden) videoEl.pause();
      else videoEl.play().catch(() => {});
      syncPrebakedGlass("", blurPx, surfaceMode);
    } else {
      if (videoEl) { releaseVideoDecoder(videoEl); videoEl = null; }
      if (!imgEl || !imgEl.isConnected) {
        imgEl = document.createElement("img");
        imgEl.setAttribute("data-anticustom-studio", "wallpaper-img");
        imgEl.style.cssText = "width:100%;height:100%;object-fit:cover;opacity:0.48;";
        mediaSlot?.appendChild(imgEl);
      }
      imgEl.style.objectPosition = objPos;
      if (imgEl.src !== media.url) imgEl.src = media.url;
      syncPrebakedGlass(media.url, blurPx, surfaceMode);
    }
    syncShellMetrics();
    syncGalaxyCanvas();
  }

  function buildRadialSvg(pct) {
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    const r = 6;
    const c = 2 * Math.PI * r;
    const dash = ((clamped / 100) * c).toFixed(2);
    const stroke = clamped >= 85 ? "#f87171" : clamped >= 65 ? "#fbbf24" : "#cbd5e1";
    return `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="${r}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/><circle cx="8" cy="8" r="${r}" fill="none" stroke="${stroke}" stroke-width="2" stroke-dasharray="${dash} ${c.toFixed(2)}" transform="rotate(-90 8 8)"/></svg>`;
  }

  function findMainFooterLeft() {
    const excluded = '[data-side-panel-composer], [data-testid="side-question-tab-content"], [data-testid="subagent-tab-composer"], [data-testid="voice-dock-composer"]';
    for (const el of document.querySelectorAll(".agy-composer-footer > div:first-child")) {
      if (el.closest(excluded)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return el;
    }
    return null;
  }

  function syncTokenStrip() {
    if (disposed) return;
    const footer = findMainFooterLeft();
    const mountParent = footer || document.body;
    if (!mountParent) return;
    const inlineMode = Boolean(footer);

    if (!tokenHost || !tokenHost.isConnected || tokenHost.parentElement !== mountParent) {
      tokenHost?.remove();
      tokenHost = document.createElement("div");
      tokenHost.id = "acs-token-strip-host";
      tokenHost.setAttribute("data-anticustom-studio", "token-strip");
      tokenHost.style.cssText = inlineMode
        ? "display:inline-flex;align-items:center;margin-left:8px;vertical-align:middle;"
        : "position:fixed;right:18px;bottom:14px;z-index:2147483000;";
      tokenHost.attachShadow({ mode: "open" });
      mountParent.appendChild(tokenHost);
    }

    const t = state.telemetry || {};
    const win5h = t.window5h || {};
    const winW = t.windowWeekly || {};
    const speed = t.speed || {};
    const cache = t.cache || {};
    const ctx = t.context || {};
    const tokens = t.tokens || {};

    const ctxPct = Number(ctx.pct ?? 0);
    const pool5hLabel = `5h ${win5h.remainingPct ?? 100}%`;
    const poolWLabel = t.showWeeklyInBar ? `W ${winW.remainingPct ?? 100}%` : "";
    const speedLabel = speed.tokPerSec > 0 ? `${speed.tokPerSec} tok/s` : "— tok/s";
    const cacheLabel = `Cache ${Number(cache.displayPct ?? 0).toFixed(1)}%`;
    const ctxLabel = `${Math.round(ctxPct)}%`;
    const sourceLabel = win5h.source === "dom-sync"
      ? "Đã đồng bộ Model Settings"
      : win5h.source === "manual"
        ? "Hiệu chuẩn tay"
        : win5h.source === "auto-reset"
          ? "Tự động hồi 100%"
          : win5h.source === "account-reset"
            ? "Tài khoản mới (100%)"
            : "Ước lượng SQLite";

    const tipLines = [
      "AntiCustom Studio — Bấm để mở Studio",
      `Model: ${t.modelDisplayName || "—"} • Context: ${(ctx.usedTokens || 0).toLocaleString("en-US")} / ${(ctx.maxTokens || 1000000).toLocaleString("en-US")} (${Math.round(ctxPct)}%)`,
      `5h Quota (${sourceLabel}): còn ${win5h.remainingPct ?? 100}% • hồi ${win5h.countdownText || "--"}`,
      `Weekly Quota: còn ${winW.remainingPct ?? 100}% • hồi ${winW.countdownText || "--"}`,
      `Decode: ${speed.tokPerSec || 0} tok/s (TTFT ${speed.avgTtftSec || 0}s) • Cache (${cache.displayMode === "session" ? "Cả phiên" : "Lượt cuối"}): ${Number(cache.displayPct ?? 0).toFixed(1)}%`,
      `Think: ${(tokens.sessionThinkTokens || 0).toLocaleString("en-US")} • Reply: ${(tokens.sessionReplyTokens || 0).toLocaleString("en-US")}`
    ];

    const shadow = tokenHost.shadowRoot;
    shadow.innerHTML = `
      <style>
        .strip {
          display:inline-flex;align-items:center;gap:7px;cursor:pointer;
          padding:${inlineMode ? "3px 9px" : "6px 13px"};border-radius:999px;
          background:${inlineMode ? "rgba(255,255,255,0.05)" : "rgba(15,19,30,0.82)"};
          border:1px solid rgba(255,255,255,${inlineMode ? "0.10" : "0.18"});
          color:#ECEFF4;font:500 11.5px/1.2 'Segoe UI',system-ui,sans-serif;
          font-variant-numeric:tabular-nums;backdrop-filter:blur(12px);
          transition:border-color .15s ease,background .15s ease;
        }
        .strip:hover { border-color:rgba(96,165,250,0.55);background:rgba(96,165,250,0.12); }
        .sep { opacity:0.42; }
        .ctx { display:inline-flex;align-items:center;gap:4px; }
      </style>
      <button type="button" class="strip" title="${esc(tipLines.join("\n"))}">
        <span>${esc(pool5hLabel)}</span>
        ${poolWLabel ? `<span class="sep">·</span><span>${esc(poolWLabel)}</span>` : ""}
        <span class="sep">·</span>
        <span>${esc(speedLabel)}</span>
        <span class="sep">·</span>
        <span>${esc(cacheLabel)}</span>
        <span class="sep">·</span>
        <span class="ctx">${buildRadialSvg(ctxPct)}<span>${esc(ctxLabel)}</span></span>
      </button>`;
    const btn = shadow.querySelector("button.strip");
    if (btn) btn.onclick = () => openStudioModal();
  }

  function closeStudioModal() {
    modalAbortCtrl?.abort();
    modalAbortCtrl = null;
    modalHost?.remove();
    modalHost = null;
  }

  function openStudioModal() {
    if (disposed || !document.documentElement) return false;
    if (modalHost && modalHost.isConnected) {
      closeStudioModal();
      return true;
    }
    const baseUrl = state.sidecarBaseUrl || "";
    const profile = state.config?.profiles?.[state.config?.activeProfileId] || {};
    modalHost = document.createElement("div");
    modalHost.id = "acs-studio-modal-host";
    modalHost.setAttribute("data-anticustom-studio", "studio-modal");
    modalHost.style.cssText = "position:fixed;inset:0;z-index:2147483640;";
    const shadow = modalHost.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        .backdrop {
          position:fixed;inset:0;background:rgba(4,6,12,0.72);backdrop-filter:blur(10px);
          display:flex;align-items:center;justify-content:center;padding:20px;
          font-family:'Segoe UI',system-ui,sans-serif;color:#ECEFF4;
        }
        .dialog {
          position:relative;width:min(1140px,95vw);height:min(740px,88vh);border-radius:16px;overflow:hidden;
          background:#0D1119;border:1px solid rgba(96,165,250,0.30);
          box-shadow:0 28px 80px rgba(0,0,0,0.72),0 0 36px rgba(56,189,248,0.14);
          display:flex;flex-direction:column;
        }
        .hdr {
          display:flex;align-items:center;justify-content:space-between;padding:10px 14px;
          background:#0C1018;border-bottom:1px solid rgba(255,255,255,0.08);font-size:13px;font-weight:700;
        }
        .hdr-left { display:flex;align-items:center;gap:8px; }
        .badge { font-size:11px;padding:2px 7px;border-radius:6px;background:rgba(96,165,250,0.16);color:#60A5FA; }
        .close-btn {
          border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#ECEFF4;
          border-radius:8px;padding:5px 11px;font-size:12px;cursor:pointer;
        }
        .close-btn:hover { background:rgba(239,68,68,0.20);border-color:rgba(248,113,113,0.45); }
        .frame-wrap { position:relative;flex:1;display:flex;min-height:0; }
        iframe { flex:1;width:100%;height:100%;border:0;background:#090B10; }
        .loading-layer {
          position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
          background:rgba(9,11,16,0.92);color:#cbd5e1;font-size:13px;z-index:2;
        }
        .loading-layer[hidden] { display:none; }
      </style>
      <div class="backdrop" id="acsBackdrop">
        <div class="dialog" role="dialog" aria-modal="true">
          <div class="hdr">
            <div class="hdr-left">
              <span>✦ ${esc(profile.studioTitle || "AntiCustom Studio")}</span>
              <span class="badge">v0.1</span>
            </div>
            <button type="button" class="close-btn" id="acsModalClose">Đóng (Esc)</button>
          </div>
          <div class="frame-wrap">
            ${baseUrl ? `<div class="loading-layer" id="acsModalLoading"><span id="acsModalLoadMsg">Đang kết nối AntiCustom Studio...</span><button type="button" class="close-btn" id="acsModalRetry" hidden>Tải lại</button></div><iframe id="acsModalFrame" src="${esc(baseUrl)}/?mode=modal"></iframe>` : `<div style="padding:24px;">Sidecar URL unavailable</div>`}
          </div>
        </div>
      </div>`;
    document.documentElement.appendChild(modalHost);
    modalAbortCtrl?.abort();
    modalAbortCtrl = new AbortController();
    const { signal } = modalAbortCtrl;
    const frame = shadow.getElementById("acsModalFrame");
    const loadingEl = shadow.getElementById("acsModalLoading");
    const loadMsg = shadow.getElementById("acsModalLoadMsg");
    const retryBtn = shadow.getElementById("acsModalRetry");
    if (frame && loadingEl) {
      let loadDone = false;
      const slowTimer = setTimeout(() => {
        if (!loadDone && !signal.aborted && loadMsg && retryBtn) {
          loadMsg.textContent = "Sidecar phản hồi chậm. Nhấn Tải lại nếu khung vẫn trống.";
          retryBtn.hidden = false;
        }
      }, 5000);
      signal.addEventListener("abort", () => clearTimeout(slowTimer), { once: true });
      frame.addEventListener("load", () => {
        loadDone = true;
        clearTimeout(slowTimer);
        loadingEl.hidden = true;
      }, { signal });
      retryBtn?.addEventListener("click", () => {
        loadDone = false;
        retryBtn.hidden = true;
        if (loadMsg) loadMsg.textContent = "Đang kết nối lại AntiCustom Studio...";
        frame.src = `${baseUrl}/?mode=modal&ts=${Date.now()}`;
      }, { signal });
    }
    shadow.getElementById("acsModalClose")?.addEventListener("click", closeStudioModal, { signal });
    shadow.getElementById("acsBackdrop")?.addEventListener("click", (ev) => {
      if (ev.target?.id === "acsBackdrop") closeStudioModal();
    }, { signal });
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && modalHost) {
        ev.preventDefault();
        closeStudioModal();
      }
    }, { capture: true, signal });
    return true;
  }

  function closeLockOverlay() {
    lockAbortCtrl?.abort();
    lockAbortCtrl = null;
    if (lockCleanup) {
      lockCleanup();
      lockCleanup = null;
    }
    lockHost?.remove();
    lockHost = null;
  }

  function openLockOverlay(mode = "lock") {
    if (disposed || !document.body || !document.documentElement) return false;
    closeLockOverlay();
    lockAbortCtrl = new AbortController();
    const { signal } = lockAbortCtrl;
    const lockCfg = state.config?.lockScreen || {};
    const profile = state.config?.profiles?.[state.config?.activeProfileId] || {
      studioTitle: "AntiCustom Studio",
      greeting: "Chào mừng chủ nhân về nhà",
      operatorId: "#0042"
    };

    lockHost = document.createElement("div");
    lockHost.id = "acs-lock-overlay-host";
    lockHost.setAttribute("data-anticustom-studio", "lock-overlay");
    lockHost.style.cssText = "position:fixed;inset:0;z-index:2147483646;";
    const shadow = lockHost.attachShadow({ mode: "open" });

    const mediaUrl = state.activeMedia?.url || "";
    const mediaTag = mediaUrl
      ? state.activeMedia.kind === "video"
        ? `<video src="${esc(mediaUrl)}" autoplay loop muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.55;"></video>`
        : `<img src="${esc(mediaUrl)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.55;" />`
      : "";

    if (mode === "hud") {
      shadow.innerHTML = `
        <style>
          .wrap { position:fixed;inset:0;background:#070A12;display:flex;align-items:center;justify-content:center;font-family:'Segoe UI',system-ui,sans-serif;color:#ECEFF4; }
          .hud { position:relative;z-index:2;width:min(760px,92%);padding:28px;border-radius:16px;background:rgba(9,11,16,0.88);border:1px solid rgba(56,189,248,0.35);text-align:center;display:flex;flex-direction:column;gap:14px;backdrop-filter:blur(16px); }
          .top { display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#f59e0b;letter-spacing:.12em; }
          .btn { background:#3B82F6;color:#fff;border:0;border-radius:10px;padding:10px 26px;font-weight:700;cursor:pointer; }
          .ghost { background:rgba(255,255,255,0.08);color:#ECEFF4;border:1px solid rgba(255,255,255,0.16);border-radius:8px;padding:5px 11px;cursor:pointer;font-size:11px; }
        </style>
        <div class="wrap">
          ${mediaTag}
          <div class="hud">
            <div class="top"><span>${esc((profile.studioTitle || "ANTICUSTOM STUDIO").toUpperCase())}</span><button class="ghost" id="acsHudSkip">BỎ QUA ▸</button></div>
            <h2 style="margin:6px 0 0;letter-spacing:.12em;">YÊU CẦU QUYỀN TRUY CẬP</h2>
            <div style="color:#f59e0b;letter-spacing:.16em;font-size:12px;">ACCESS PERMISSION • ${esc(profile.operatorId || "#0042")}</div>
            <div><button class="btn" id="acsHudGrant">CẤP QUYỀN &nbsp; GRANT ACCESS</button></div>
            <div style="font-size:11px;color:#94A3B8;">[ 01 / 06 ] AUTHORIZATION • ID CONFIRMED : ${esc(profile.operatorId || "#0042")}</div>
          </div>
        </div>`;
      document.documentElement.appendChild(lockHost);
      shadow.getElementById("acsHudSkip")?.addEventListener("click", closeLockOverlay, { signal });
      shadow.getElementById("acsHudGrant")?.addEventListener("click", closeLockOverlay, { signal });
      window.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " " || ev.key === "Escape") {
          ev.preventDefault();
          closeLockOverlay();
        }
      }, { capture: true, signal });
      return Boolean(lockHost?.isConnected);
    }

    const hasPin = Boolean(lockCfg.hasPin);
    const greeting = lockCfg.greetingOverride || profile.greeting || "Chào mừng chủ nhân về nhà";
    const timeStr = new Date().toTimeString().slice(0, 8);
    shadow.innerHTML = `
      <style>
        .wrap { position:fixed;inset:0;background:radial-gradient(60% 60% at 50% 45%, rgba(56,189,248,0.16), rgba(9,11,16,0.97));display:flex;align-items:center;justify-content:center;font-family:'Segoe UI',system-ui,sans-serif;color:#ECEFF4; }
        canvas { position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1; }
        .card { position:relative;z-index:2;width:min(340px,90%);padding:22px;border-radius:18px;background:rgba(15,19,30,0.78);border:1px solid rgba(255,255,255,0.20);backdrop-filter:blur(${Number(lockCfg.blurPx ?? 14)}px);display:flex;flex-direction:column;gap:10px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.65); }
        .clock { font-size:34px;font-weight:300;letter-spacing:1.5px; }
        input { width:100%;box-sizing:border-box;padding:9px 12px;border-radius:999px;background:rgba(9,11,16,0.75);border:1px solid rgba(255,255,255,0.20);color:#fff;text-align:center;outline:none; }
        .unlock { width:100%;padding:9px 14px;border-radius:999px;border:0;color:#fff;font-weight:700;cursor:pointer;background:linear-gradient(90deg,#6366f1,#ec4899); }
        .err { min-height:16px;font-size:12px;color:#f87171; }
      </style>
      <div class="wrap">
        ${mediaTag}
        <canvas id="acsLockCanvas"></canvas>
        <div class="card">
          <div class="clock" id="acsLockClock">${esc(timeStr)}</div>
          <div style="font-size:13px;color:#cbd5e1;">${esc(greeting)}</div>
          ${hasPin ? `<input type="password" id="acsPinInput" placeholder="Nhập mã PIN..." autofocus />` : ""}
          <button type="button" class="unlock" id="acsUnlockBtn">Đăng nhập &amp; Mở khóa</button>
          <div class="err" id="acsLockErr"></div>
        </div>
      </div>`;
    document.documentElement.appendChild(lockHost);

    const canvas = shadow.getElementById("acsLockCanvas");
    const ctx = canvas?.getContext?.("2d");
    const pts = Array.from({ length: 36 }, (_, i) => ({ x: (i * 97) % 1000, y: (i * 53) % 600, s: 1.2 + (i % 4) * 0.5 }));
    let raf = 0;
    const tickFx = () => {
      if (disposed || !lockHost?.isConnected) return;
      if (ctx && !document.hidden) {
        if (canvas.width !== window.innerWidth) {
          canvas.width = window.innerWidth;
          canvas.height = window.innerHeight;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = "rgba(56,189,248,0.42)";
        ctx.lineWidth = 1.4;
        for (const p of pts) {
          const px = (p.x / 1000) * canvas.width;
          p.y = (p.y + p.s) % (canvas.height + 20);
          ctx.beginPath();
          ctx.moveTo(px, p.y);
          ctx.lineTo(px, p.y + 12);
          ctx.stroke();
        }
      }
      raf = requestAnimationFrame(tickFx);
    };
    raf = requestAnimationFrame(tickFx);
    const clockTimer = setInterval(() => {
      const el = shadow.getElementById("acsLockClock");
      if (el) el.textContent = new Date().toTimeString().slice(0, 8);
    }, 1000);
    lockCleanup = () => {
      if (raf) cancelAnimationFrame(raf);
      clearInterval(clockTimer);
    };

    const tryUnlock = async () => {
      if (!hasPin) return closeLockOverlay();
      const pin = shadow.getElementById("acsPinInput")?.value || "";
      const res = await invokeSidecar({ action: "verifyPin", pin });
      if (res?.valid) closeLockOverlay();
      else {
        const errEl = shadow.getElementById("acsLockErr");
        if (errEl) errEl.textContent = "Mã PIN không đúng.";
      }
    };
    shadow.getElementById("acsUnlockBtn")?.addEventListener("click", tryUnlock, { signal });
    shadow.getElementById("acsPinInput")?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") tryUnlock();
    }, { signal });
    window.addEventListener("keydown", (ev) => {
      if (!hasPin && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        tryUnlock();
      }
    }, { capture: true, signal });
    return Boolean(lockHost?.isConnected);
  }

  function applyI18nPass() {
    if (!document.body) return;
    const enabled = Boolean(state.config?.i18n?.enabled);
    if (!enabled) {
      for (const [node, orig] of originalTexts.entries()) {
        if (node.isConnected) node.nodeValue = orig;
      }
      originalTexts.clear();
      return;
    }
    const dict = state.glossary || {};
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      if (parent.closest("code, pre, script, style, input, textarea, [contenteditable='true'], .monaco-editor, #acs-token-strip-host, #acs-studio-modal-host, #acs-lock-overlay-host")) {
        continue;
      }
      const trimmed = (node.nodeValue || "").trim();
      if (!trimmed) continue;
      const mapped = dict[trimmed];
      if (mapped && mapped !== trimmed) {
        if (!originalTexts.has(node)) originalTexts.set(node, node.nodeValue);
        node.nodeValue = node.nodeValue.replace(trimmed, mapped);
      }
    }
  }

  function insertPrompt(promptText) {
    const target = document.querySelector('[data-testid="agent-input-box"] [contenteditable="true"], [data-testid="agent-input-box"] textarea, [contenteditable="true"], textarea');
    if (!target) return false;
    target.focus();
    if ("value" in target && target.tagName === "TEXTAREA") {
      target.value = promptText;
      target.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    if (typeof document.execCommand === "function") {
      document.execCommand("insertText", false, promptText);
    } else {
      target.textContent = promptText;
      target.dispatchEvent(new InputEvent("input", { bubbles: true, data: promptText }));
    }
    return true;
  }

  function injectSidebarStudioButton() {
    if (disposed || document.getElementById("acs-sidebar-studio-btn")) return;
    let navContainer = document.querySelector('[data-testid="sidebar-navigation-items"]');
    if (!navContainer) {
      for (const sb of document.querySelectorAll(".bg-sidebar")) {
        for (const sp of sb.querySelectorAll("span")) {
          if (sp.textContent?.trim() === "Customizations") {
            navContainer = sp.closest("nav, ul, div")?.parentElement || sb;
            break;
          }
        }
        if (navContainer) break;
      }
    }
    if (!navContainer) return;
    const btn = document.createElement("button");
    btn.id = "acs-sidebar-studio-btn";
    btn.type = "button";
    btn.setAttribute("data-anticustom-studio", "sidebar-trigger");
    btn.textContent = "✦ AntiCustom Studio";
    btn.style.cssText = "display:flex;align-items:center;gap:8px;width:calc(100% - 16px);margin:4px 8px;padding:6px 10px;border-radius:8px;border:1px solid rgba(96,165,250,0.28);background:rgba(96,165,250,0.10);color:var(--foreground,#ECEFF4);font-size:12px;font-weight:600;cursor:pointer;text-align:left;";
    btn.addEventListener("click", () => openStudioModal());
    navContainer.appendChild(btn);
  }

  function applyCustomGreeting() {
    if (disposed || !document.body) return;
    const profile = state.config?.profiles?.[state.config?.activeProfileId] || null;
    const customGreeting = profile?.enableGreetingReplace !== false ? String(profile?.greeting || "").trim() : "";
    if (!customGreeting) {
      for (const [el, orig] of originalGreetings.entries()) {
        if (el.isConnected) el.textContent = orig;
      }
      originalGreetings.clear();
      return;
    }
    for (const el of document.querySelectorAll('h1, h2, h3, [data-testid*="greeting"]')) {
      if (el.closest("#acs-token-strip-host, #acs-studio-modal-host, #acs-lock-overlay-host")) continue;
      if (originalGreetings.has(el)) {
        if (el.textContent !== customGreeting) el.textContent = customGreeting;
        continue;
      }
      const txt = String(el.textContent || "").trim();
      if (txt && txt.length <= 160 && greetingRx.test(txt)) {
        originalGreetings.set(el, el.textContent);
        el.textContent = customGreeting;
      }
    }
  }

  function applyState(nextState) {
    if (disposed || !nextState) return;
    state = { ...state, ...nextState };
    ensureObservers();
    applyThemeLayer();
    syncTokenStrip();
    injectSidebarStudioButton();
    applyCustomGreeting();
    applyI18nPass();
    if (!bootShown && state.config?.lockScreen?.showBootHud) {
      if (openLockOverlay("hud")) {
        bootShown = true;
      }
    }
  }

  function onVisibilityChange() {
    if (videoEl) {
      if (document.hidden) videoEl.pause();
      else videoEl.play().catch(() => {});
    }
    if (!document.hidden) syncGalaxyCanvas();
  }

  function onKeyDown(ev) {
    if (ev.key === "Escape" && modalHost) {
      closeStudioModal();
    } else if (ev.ctrlKey && ev.shiftKey && ev.key.toUpperCase() === "L") {
      ev.preventDefault();
      openLockOverlay("lock");
    }
  }

  let lastQuotaDomText = "";
  function scanVisibleQuotaDom() {
    if (disposed) return;
    const raw = document.body?.textContent || "";
    if (!raw.includes("Limit Remaining")) return;
    const visibleText = document.body?.innerText || "";
    const idx = visibleText.search(/(?:Gemini Models|Claude and GPT Models|Weekly Limit Remaining|Five Hour Limit Remaining|5-Hour Limit Remaining)/i);
    if (idx < 0) return;
    const slice = visibleText.slice(Math.max(0, idx - 40), idx + 2400).trim();
    if (!slice || slice === lastQuotaDomText) return;
    lastQuotaDomText = slice;
    invokeSidecar({ action: "syncQuotaDom", rawText: slice }, 5000).catch(() => {});
  }

  const shellRo = typeof ResizeObserver === "function" ? new ResizeObserver(() => syncShellMetrics()) : null;
  const holeMo = typeof MutationObserver === "function" ? new MutationObserver(() => syncShellMetrics()) : null;
  let observersAttached = false;
  function ensureObservers() {
    if (observersAttached || disposed || !document.body) return;
    observersAttached = true;
    if (shellRo) {
      if (document.documentElement) shellRo.observe(document.documentElement);
      shellRo.observe(document.body);
    }
    if (holeMo) {
      holeMo.observe(document.body, { attributes: true, attributeFilter: ["data-has-browser-hole"] });
    }
  }
  ensureObservers();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      if (!disposed) applyState(state);
    }, { once: true });
  }

  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("keydown", onKeyDown, true);
  const stripTimer = setInterval(() => {
    if (!disposed) {
      syncTokenStrip();
      injectSidebarStudioButton();
      applyCustomGreeting();
      scanVisibleQuotaDom();
    }
  }, 2500);

  applyState(initialState);

  function readConversationId() {
    const view = document.querySelector('[data-testid="conversation-view"][data-cascade-id]');
    const id = view?.getAttribute("data-cascade-id") || location.pathname.match(/\/c\/([0-9a-f-]{36})/i)?.[1] || "";
    return /^[0-9a-f-]{36}$/i.test(id) ? id : "";
  }

  const runtimeApi = {
    owner,
    hash,
    readConversationId,
    applyState,
    openStudioModal,
    openLockOverlay,
    insertPrompt,
    resolveInvoke(replyId, data) {
      const cb = pendingInvokes.get(replyId);
      if (!cb) return false;
      pendingInvokes.delete(replyId);
      cb(data);
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearInterval(stripTimer);
      stopGalaxyCanvas();
      shellRo?.disconnect();
      holeMo?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("keydown", onKeyDown, true);
      closeStudioModal();
      closeLockOverlay();
      for (const [el, orig] of originalGreetings.entries()) {
        if (el.isConnected) el.textContent = orig;
      }
      originalGreetings.clear();
      for (const [node, orig] of originalTexts.entries()) {
        if (node.isConnected) node.nodeValue = orig;
      }
      originalTexts.clear();
      if (videoEl) {
        releaseVideoDecoder(videoEl);
        videoEl = null;
      }
      for (const blobUrl of bakedGlassCache.values()) {
        try { URL.revokeObjectURL(blobUrl); } catch {}
      }
      bakedGlassCache.clear();
      document.documentElement.removeAttribute("data-acs-theme");
      document.querySelectorAll("[data-anticustom-studio]").forEach((el) => el.remove());
      if (globalThis.__acsStudioRuntime === runtimeApi) {
        delete globalThis.__acsStudioRuntime;
      }
    }
  };

  globalThis.__acsStudioRuntime = runtimeApi;
  return true;
}

export function buildPageRuntimeScript({ owner = Date.now(), initialState = {} } = {}) {
  const fnSrc = pageRuntimeBootstrap.toString();
  const hash = crypto.createHash("sha256").update(fnSrc).digest("hex").slice(0, 16);
  const code = `(${fnSrc})(${Number(owner)},${JSON.stringify(hash)},${JSON.stringify(BINDING_NAME)},${JSON.stringify(initialState)})`;
  return { code, hash };
}

export function createCdpBridge({
  port = Number(process.env.AGY_CDP_PORT || 0),
  getSnapshot = null,
  getTelemetry = null,
  getMediaInfo = null,
  getGlossary = null,
  onInvoke = null,
  getSidecarPort = () => 0,
  webSocketFactory = (url) => new WebSocket(url),
  fetchImpl = fetch
} = {}) {
  const owner = Date.now();
  const sockets = new Map();
  let connected = false;
  let state = "idle";
  let lastError = "";
  let resolvedPort = Number(port) || 0;
  let portFileFound = false;
  let activeConvId = "";
  let pollTimer = null;
  let stopped = false;
  let tickBusy = false;

  function buildInitialState() {
    const cfg = getSnapshot ? getSnapshot() : { theme: { id: "prism-aurora" } };
    const media = getMediaInfo ? getMediaInfo(cfg) : null;
    const sidecarPort = getSidecarPort();
    const hostCss = buildAntigravityHostCss(cfg.theme || {}, {
      hasMedia: Boolean(media?.url),
      hasVideoMedia: media?.kind === "video",
      profile: cfg.profiles?.[cfg.activeProfileId] || null
    });
    const activeTheme = listThemes().find((t) => t.id === cfg.theme?.id);
    return {
      config: cfg,
      hostCss,
      resolvedGalaxyFx: resolveGalaxyFxMode(cfg.theme || {}),
      starPalette: activeTheme?.starPalette || ["#F8FAFC", "#8D7CEE", "#38BDF8", "#FDE047"],
      telemetry: getTelemetry ? getTelemetry() : null,
      activeMedia: media,
      glossary: getGlossary ? getGlossary(cfg) : {},
      sidecarBaseUrl: sidecarPort ? `http://127.0.0.1:${sidecarPort}` : ""
    };
  }

  function retireSocket(id, entry) {
    if (!entry || entry.closed) return;
    entry.closed = true;
    for (const cb of entry.pending.values()) cb(undefined);
    entry.pending.clear();
    try { entry.ws.close(); } catch {}
    if (sockets.get(id) === entry) sockets.delete(id);
  }

  function sendCommand(entry, method, params = {}, timeoutMs = 6000) {
    return new Promise((resolve) => {
      if (!entry || entry.closed || entry.ws.readyState !== 1) return resolve(undefined);
      const id = entry.nextId++;
      const timer = setTimeout(() => {
        entry.pending.delete(id);
        resolve(undefined);
      }, timeoutMs);
      entry.pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg?.result);
      });
      try {
        entry.ws.send(JSON.stringify({ id, method, params }));
      } catch {
        clearTimeout(timer);
        entry.pending.delete(id);
        resolve(undefined);
      }
    });
  }

  async function evaluateOnEntry(entry, expression, timeoutMs = 6000) {
    if (!entry || entry.closed) return undefined;
    const res = await sendCommand(
      entry,
      "Runtime.evaluate",
      { expression, returnByValue: true },
      timeoutMs
    );
    return res?.result?.value;
  }

  async function connectTarget(target, activePort) {
    const wsUrl = new URL(target.webSocketDebuggerUrl);
    if (
      wsUrl.protocol !== "ws:"
      || !["127.0.0.1", "localhost"].includes(wsUrl.hostname.toLowerCase())
      || Number(wsUrl.port) !== Number(activePort)
    ) {
      throw new Error("Rejected non-loopback CDP target");
    }

    const ws = webSocketFactory(target.webSocketDebuggerUrl);
    const entry = {
      ws,
      pending: new Map(),
      nextId: 1,
      docScriptId: null,
      injectedHash: null,
      lastStateSig: "",
      origin: new URL(target.url).origin,
      closed: false
    };

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        retireSocket(target.id, entry);
        reject(new Error("CDP WebSocket timeout"));
      }, 3000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => { clearTimeout(timer); retireSocket(target.id, entry); reject(new Error("CDP WebSocket error")); };
    });

    if (stopped) {
      retireSocket(target.id, entry);
      return null;
    }

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.method === "Runtime.bindingCalled" && msg.params?.name === BINDING_NAME) {
          Promise.resolve()
            .then(() => onInvoke?.(JSON.parse(msg.params.payload || "{}")))
            .then((reply) => {
              if (reply && !entry.closed) {
                const payload = JSON.parse(msg.params.payload || "{}");
                if (payload.replyId) {
                  void evaluateOnEntry(
                    entry,
                    `globalThis.__acsStudioRuntime?.resolveInvoke(${JSON.stringify(payload.replyId)},${JSON.stringify(reply)})`
                  );
                }
              }
            })
            .catch(() => {});
        }
        const cb = entry.pending.get(msg.id);
        if (cb) {
          entry.pending.delete(msg.id);
          cb(msg);
        }
      } catch {
        // Ignore malformed CDP message
      }
    };
    ws.onerror = () => retireSocket(target.id, entry);
    ws.onclose = () => retireSocket(target.id, entry);

    sockets.set(target.id, entry);
    await sendCommand(entry, "Page.enable", {});
    await sendCommand(entry, "Page.setBypassCSP", { enabled: true });
    await sendCommand(entry, "Runtime.addBinding", { name: BINDING_NAME });
    return entry;
  }

  async function syncTargetBundle(entry, bundle, initialState) {
    if (!entry || entry.closed) return { ok: false, changed: false };
    const stateSig = crypto.createHash("sha1").update(JSON.stringify(initialState)).digest("hex").slice(0, 16);
    if (entry.injectedHash !== bundle.hash) {
      if (entry.docScriptId) {
        await sendCommand(entry, "Page.removeScriptToEvaluateOnNewDocument", { identifier: entry.docScriptId });
        entry.docScriptId = null;
      }
      const added = await sendCommand(entry, "Page.addScriptToEvaluateOnNewDocument", { source: bundle.code });
      entry.docScriptId = added?.identifier || null;
      const installed = await evaluateOnEntry(entry, bundle.code);
      if (installed) {
        entry.injectedHash = bundle.hash;
        entry.lastStateSig = stateSig;
        return { ok: true, changed: true };
      }
      return { ok: false, changed: false };
    }
    if (entry.lastStateSig !== stateSig) {
      await evaluateOnEntry(entry, `globalThis.__acsStudioRuntime?.applyState(${JSON.stringify(initialState)})`);
      entry.lastStateSig = stateSig;
      return { ok: true, changed: true };
    }
    return { ok: true, changed: false };
  }

  async function attachIfAvailable() {
    if (stopped || tickBusy) return connected;
    tickBusy = true;
    try {
      const cands = resolveDevToolsPortCandidates();
      portFileFound = cands.files.length > 0;
      const portsToTry = port ? [Number(port), ...cands.ports.filter((p) => p !== Number(port))] : cands.ports;

      if (portsToTry.length === 0) {
        connected = false;
        state = "missing";
        lastError = "";
        return false;
      }

      let foundTargets = null;
      let activePort = 0;
      for (const candidatePort of portsToTry) {
        try {
          const res = await fetchImpl(`http://127.0.0.1:${candidatePort}/json/list`, {
            signal: AbortSignal.timeout(2500),
            redirect: "error"
          });
          if (!res.ok) continue;
          const list = await res.json();
          if (Array.isArray(list)) {
            foundTargets = list.filter((t) => isAntigravityUiTarget(t) && typeof t.webSocketDebuggerUrl === "string");
            activePort = candidatePort;
            break;
          }
        } catch (err) {
          lastError = err?.message || "CDP unreachable";
        }
      }

      if (!foundTargets) {
        connected = false;
        state = "unreachable";
        return false;
      }

      resolvedPort = activePort;
      const validIds = new Set(foundTargets.map((t) => t.id));
      for (const [id, entry] of sockets.entries()) {
        if (!validIds.has(id)) retireSocket(id, entry);
      }

      const initialState = buildInitialState();
      const bundle = buildPageRuntimeScript({ owner, initialState });
      let attached = 0;

      for (const target of foundTargets) {
        try {
          const entry = sockets.get(target.id) || (await connectTarget(target, activePort));
          if (!entry || entry.closed) continue;
          const synced = await syncTargetBundle(entry, bundle, initialState);
          if (synced.ok) {
            attached++;
            if (synced.changed) {
              const cid = await evaluateOnEntry(entry, "globalThis.__acsStudioRuntime?.readConversationId() || ''");
              if (typeof cid === "string" && cid) activeConvId = cid;
            }
          }
        } catch (err) {
          lastError = err?.message || "Attach error";
        }
      }

      connected = attached > 0;
      state = connected ? "ok" : "no-ui-target";
      if (connected) lastError = "";
      return connected;
    } finally {
      tickBusy = false;
    }
  }

  async function pushStatePatch(extra = {}) {
    if (!connected || sockets.size === 0) return false;
    const payload = { ...buildInitialState(), ...extra };
    let pushed = 0;
    for (const entry of sockets.values()) {
      if (entry.closed) continue;
      const ok = await evaluateOnEntry(
        entry,
        `globalThis.__acsStudioRuntime?.applyState(${JSON.stringify(payload)})`
      );
      if (ok !== undefined) pushed++;
    }
    return pushed > 0;
  }

  return {
    isConnected() {
      return connected;
    },
    getStatus() {
      return {
        connected,
        state,
        attachedCount: sockets.size,
        port: resolvedPort,
        portFileFound,
        lastError
      };
    },
    getActiveConversationId() {
      return activeConvId;
    },
    async refreshActiveConversationId() {
      for (const entry of sockets.values()) {
        if (entry.closed) continue;
        const cid = await evaluateOnEntry(entry, "globalThis.__acsStudioRuntime?.readConversationId() || ''");
        if (typeof cid === "string" && cid) {
          activeConvId = cid;
          return cid;
        }
      }
      return activeConvId;
    },
    attachIfAvailable,
    startPolling(intervalMs = 2500) {
      if (pollTimer) return;
      void attachIfAvailable();
      pollTimer = setInterval(() => {
        void attachIfAvailable();
      }, intervalMs);
      pollTimer.unref?.();
    },
    async pushDelta() {
      return pushStatePatch();
    },
    async pushTelemetry(telemetry) {
      return pushStatePatch({ telemetry });
    },
    async openStudioModal() {
      for (const entry of sockets.values()) {
        if (entry.closed) continue;
        const ok = await evaluateOnEntry(entry, "globalThis.__acsStudioRuntime?.openStudioModal()");
        if (ok !== undefined) return true;
      }
      return false;
    },
    async triggerLock(mode = "lock") {
      for (const entry of sockets.values()) {
        if (entry.closed) continue;
        const ok = await evaluateOnEntry(
          entry,
          `globalThis.__acsStudioRuntime?.openLockOverlay(${JSON.stringify(mode)})`
        );
        if (ok !== undefined) return true;
      }
      return false;
    },
    async insertPrompt(text) {
      for (const entry of sockets.values()) {
        if (entry.closed) continue;
        const ok = await evaluateOnEntry(
          entry,
          `globalThis.__acsStudioRuntime?.insertPrompt(${JSON.stringify(String(text || ""))})`
        );
        if (ok) return true;
      }
      return false;
    },
    async stop() {
      stopped = true;
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      await Promise.all(
        [...sockets.entries()].map(async ([id, entry]) => {
          try {
            if (entry.docScriptId) {
              await sendCommand(entry, "Page.removeScriptToEvaluateOnNewDocument", { identifier: entry.docScriptId });
              entry.docScriptId = null;
            }
            await evaluateOnEntry(entry, "globalThis.__acsStudioRuntime?.dispose()");
          } finally {
            retireSocket(id, entry);
          }
        })
      );
      connected = false;
      state = "stopped";
    }
  };
}
