(function () {
  "use strict";

  var searchParams = new URLSearchParams(window.location.search || "");
  var gatewayToken = searchParams.get("token") || searchParams.get("_sidecar_token") || "";

  var DEFAULT_FALLBACK_STATE = {
    activeProfileId: "U1",
    profiles: {
      U1: { id: "U1", studioTitle: "AntiCustom Studio", greeting: "Chào mừng chủ nhân về nhà", operatorId: "#0042", avatarSize: 28, avatarRadius: 50, enableGreetingReplace: true }
    },
    theme: {
      id: "prism-aurora",
      surfaceMode: "liquid-glass",
      fontId: "auto",
      customFontName: "",
      blurPx: 16,
      auroraIntensity: 0.9,
      codeDustOpacity: 0.045,
      galaxyFx: "auto",
      prebakedGlass: true,
      wideTableScroll: true
    },
    themes: [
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
        prismaticRing: "conic-gradient(from 0deg, #f59e0b, #10b981, #38bdf8, #8b5cf6, #ec4899, #f59e0b)"
      }
    ],
    surfaces: [
      { id: "liquid-glass", name: "Liquid Glass" },
      { id: "soft-frost", name: "Soft Frost" },
      { id: "pure-solid", name: "Pure Solid (Tiết kiệm GPU)" }
    ],
    fonts: [
      { id: "auto", name: "Tự động theo Theme" },
      { id: "native", name: "Hệ thống mặc định" }
    ],
    galaxyFxModes: [
      { id: "auto", name: "Tự động theo Theme" },
      { id: "shooting-stars", name: "Sao băng & Tinh vân" },
      { id: "starfield", name: "Bầu trời sao lấp lánh" },
      { id: "nebula-drift", name: "Tinh vân trôi (Siêu nhẹ CSS)" },
      { id: "off", name: "Tắt hiệu ứng động" }
    ],
    lockLayouts: [
      { id: "macos-frosted", name: "MacOS Frosted Glass", description: "Kính mờ trung tâm trong suốt" }
    ],
    fxTypes: [
      { id: "neon_rain", name: "Neon Rain" },
      { id: "none", name: "Tắt hiệu ứng" }
    ],
    tokenPool: {
      limit5hTokens: 50000000,
      cacheReadWeight: 0.05,
      warnRemainingPct: 20,
      softGateEnabled: false,
      softGateMode: "warn",
      windowResetAtMs: 0
    },
    media: { activeId: null, lockScreenId: null, bgPosition: "center 30%" },
    lockScreen: {
      layoutId: "macos-frosted",
      fxType: "neon_rain",
      fxDensity: "medium",
      blurPx: 14,
      showBootHud: false,
      greetingOverride: "",
      shortcut: "Ctrl+Shift+L",
      hasPin: false
    },
    audio: {
      enabled: true,
      mode: "tts",
      completionText: "Nhiệm vụ đã hoàn tất.",
      errorText: "Tác vụ gặp lỗi.",
      volume: 80,
      voiceRate: 0,
      debounceMs: 2500,
      notifyOnError: true
    },
    promptStudio: {
      selectedSkills: [],
      selectedFormId: "",
      selectedReaProfileId: "mobile-android",
      selectedReaTools: [],
      customConstraints: "",
      injectViaHook: false,
      lastComposedPrompt: ""
    },
    i18n: { enabled: false, customTerms: {} },
    health: { gpuSaverMode: false }
  };

  var sessionToken = "";
  var state = DEFAULT_FALLBACK_STATE;
  var cdpStatus = { connected: false, state: "missing", attachedCount: 0 };
  var mediaItems = [];
  var telemetry = null;
  var activeView = "themes";
  var activeLockSubTab = 1;
  var activeSkillTab = "main";
  var skillQuery = "";
  var formCategoryFilter = "";
  var reaProfileFilter = "";
  var reaToolQuery = "";
  var catalogSkills = { total: 0, items: [] };
  var catalogForms = { total: 70, categories: [], presets: [], items: [] };
  var catalogRea = { total: 0, profiles: [], tools: [] };
  var catalogPlugins = { total: 0, plugins: [], conflicts: [] };
  var catalogGlossary = { enabled: false, defaults: {}, customTerms: {}, merged: {} };
  var sysEnv = null;
  var sysDiag = null;
  var sysHealth = null;
  var backupList = null;
  var liveComposedPrompt = "";
  var lockCleanup = null;

  function withToken(rawUrl) {
    if (!gatewayToken || typeof rawUrl !== "string") return rawUrl;
    if (rawUrl.indexOf("token=") >= 0 || rawUrl.indexOf("_sidecar_token=") >= 0) return rawUrl;
    var sep = rawUrl.indexOf("?") >= 0 ? "&" : "?";
    return rawUrl + sep + "token=" + encodeURIComponent(gatewayToken);
  }

  function showErrorBanner(message) {
    var banner = document.getElementById("errorBanner");
    if (!banner) return;
    if (!message) {
      banner.hidden = true;
      banner.innerHTML = "";
      return;
    }
    banner.hidden = false;
    banner.innerHTML =
      "<span>⚠ " + escapeHtml(message) + "</span>" +
      '<button type="button" class="btn-ghost" id="retryLoadBtn">Thử lại</button>';
    var retryBtn = document.getElementById("retryLoadBtn");
    if (retryBtn) {
      retryBtn.onclick = function () {
        showErrorBanner("");
        void refresh();
      };
    }
  }

  function stopLockTimers() {
    if (lockCleanup) {
      lockCleanup();
      lockCleanup = null;
    }
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function buildRadialContextSvg(pct) {
    var clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    var r = 6;
    var c = 2 * Math.PI * r;
    var dash = ((clamped / 100) * c).toFixed(2);
    var strokeColor = clamped >= 85 ? "#f87171" : clamped >= 65 ? "#fbbf24" : "#cbd5e1";
    return '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">' +
      '<circle cx="8" cy="8" r="' + r + '" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>' +
      '<circle cx="8" cy="8" r="' + r + '" fill="none" stroke="' + strokeColor + '" stroke-width="2" ' +
      'stroke-dasharray="' + dash + " " + c.toFixed(2) + '" transform="rotate(-90 8 8)"/>' +
      "</svg>";
  }

  async function api(url, options) {
    var opts = options || {};
    var headers = Object.assign({}, opts.headers || {});
    if (sessionToken) headers.Authorization = "Bearer " + sessionToken;
    if (gatewayToken) headers["x-sidecar-token"] = gatewayToken;

    var targetUrl = withToken(url);
    var res;
    try {
      res = await fetch(targetUrl, Object.assign({}, opts, { headers: headers, cache: "no-store" }));
    } catch (fetchErr) {
      if (window.sidecar && typeof window.sidecar.fetch === "function") {
        res = await window.sidecar.fetch(targetUrl, Object.assign({}, opts, { headers: headers }));
      } else {
        throw fetchErr;
      }
    }

    var text = await res.text();
    var data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text || ("HTTP " + res.status) };
    }
    if (!res.ok) {
      throw new Error(data.error || ("HTTP " + res.status));
    }
    return data;
  }

  function renderCdpBanner() {
    var slot = document.getElementById("cdpBannerSlot");
    if (!slot) return;
    if (cdpStatus && cdpStatus.connected) {
      var isModalMode = searchParams.get("mode") === "modal";
      slot.innerHTML =
        '<div class="cdp-banner connected">' +
          '<div class="section-header">' +
            '<span><strong style="color:#6ee7b7">✓ Đang phủ Prism Aurora &amp; Thanh Token</strong> trên ' +
            (cdpStatus.attachedCount || 1) + ' cửa sổ Antigravity</span>' +
            '<div class="cdp-banner-actions">' +
              (isModalMode ? "" : '<button type="button" class="btn" id="openBigStudioBtn">✨ Mở Studio lớn</button>') +
              '<button type="button" class="btn-ghost" id="quickLockBtn">🔒 Khóa ngay</button>' +
            "</div>" +
          "</div>" +
        "</div>";
      var openBtn = document.getElementById("openBigStudioBtn");
      if (openBtn) {
        openBtn.onclick = async function () {
          try { await api("./api/studio/open-modal", { method: "POST" }); }
          catch (err) { showErrorBanner(err.message); }
        };
      }
      var lockBtn = document.getElementById("quickLockBtn");
      if (lockBtn) {
        lockBtn.onclick = async function () {
          try { await api("./api/lock/trigger", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "lock" }) }); }
          catch (err) { showErrorBanner(err.message); }
        };
      }
      return;
    }

    slot.innerHTML =
      '<div class="cdp-banner">' +
        '<div><strong>🎨 Kích hoạt Prism Aurora cho cửa sổ chính Antigravity</strong></div>' +
        '<div class="muted">Hiện tại Antigravity chưa mở cổng CDP nên theme mới hiển thị ở khung phụ này. Bấm nút dưới để tự tạo lối tắt Desktop an toàn và khởi động lại với giao diện Prism Aurora + thanh Token 5h.</div>' +
        '<div class="cdp-banner-actions">' +
          '<button type="button" class="btn" id="enableCdpRestartBtn">⚡ Bật Prism Aurora cho cửa sổ chính &amp; Khởi động lại</button>' +
          '<button type="button" class="btn-ghost" id="createCdpShortcutBtn">🖥️ Tạo lối tắt Desktop</button>' +
        "</div>" +
        '<div id="cdpActionMsg" class="muted"></div>' +
      "</div>";

    var restartBtn = document.getElementById("enableCdpRestartBtn");
    if (restartBtn) {
      restartBtn.onclick = async function () {
        restartBtn.disabled = true;
        var msg = document.getElementById("cdpActionMsg");
        try {
          var res = await api("./api/cdp/enable", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ restart: true })
          });
          if (msg) msg.textContent = res.message || "Đang khởi động lại Antigravity...";
        } catch (err) {
          restartBtn.disabled = false;
          if (msg) msg.textContent = "Lỗi: " + err.message;
        }
      };
    }
    var scBtn = document.getElementById("createCdpShortcutBtn");
    if (scBtn) {
      scBtn.onclick = async function () {
        var msg = document.getElementById("cdpActionMsg");
        try {
          var res = await api("./api/cdp/enable", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ restart: false })
          });
          if (msg) msg.textContent = res.message || "Đã tạo lối tắt Desktop.";
        } catch (err) {
          if (msg) msg.textContent = "Lỗi: " + err.message;
        }
      };
    }
  }

  function applyStudioPreviewVariables() {
    var themes = (state && state.themes && state.themes.length) ? state.themes : DEFAULT_FALLBACK_STATE.themes;
    var activeThemeId = (state && state.theme && state.theme.id) || "prism-aurora";
    var t = themes.find(function (item) { return item.id === activeThemeId; }) || themes[0];
    var root = document.documentElement;
    root.setAttribute("data-acs-theme", t.id);
    root.style.setProperty("--acs-bg", t.bg);
    root.style.setProperty("--acs-sidebar-bg", t.sidebarBg);
    root.style.setProperty("--acs-titlebar-bg", t.titlebarBg);
    root.style.setProperty("--acs-surface", t.surface);
    root.style.setProperty("--acs-composer-bg", t.composerBg);
    root.style.setProperty("--acs-composer-border", t.composerBorder);
    root.style.setProperty("--acs-user-bubble-bg", t.userBubbleBg);
    root.style.setProperty("--acs-border", t.border);
    root.style.setProperty("--acs-accent", t.accent);
    root.style.setProperty("--acs-accent-strong", t.accentStrong);
    root.style.setProperty("--acs-text", t.text);
    root.style.setProperty("--acs-muted", t.muted);
    root.style.setProperty("--acs-aurora-left", t.auroraLeft);
    root.style.setProperty("--acs-aurora-center", t.auroraCenter);
    root.style.setProperty("--acs-aurora-right", t.auroraRight);
    root.style.setProperty("--acs-aurora-magenta", t.auroraMagenta);
    root.style.setProperty("--acs-prism-ring", t.prismaticRing);
    root.style.setProperty("--acs-aurora-intensity", String(state.theme?.auroraIntensity ?? 0.9));
    root.style.setProperty("--acs-code-dust-opacity", String(state.theme?.codeDustOpacity ?? 0.045));
    var blurVal = state.theme?.surfaceMode === "pure-solid" ? 0 : (state.theme?.blurPx ?? 16);
    root.style.setProperty("--acs-blur", blurVal + "px");
    root.style.setProperty("--background", t.bg);
    root.style.setProperty("--foreground", t.text);
    if (document.body) {
      document.body.style.color = t.text;
      document.body.style.background = t.bg;
    }
  }

  function buildCompactLabels(t) {
    var win5h = (t && t.window5h) || {};
    var winW = (t && t.windowWeekly) || {};
    var speed = (t && t.speed) || {};
    var cache = (t && t.cache) || {};
    var ctx = (t && t.context) || {};
    var pool5h = "5h " + (win5h.remainingPct ?? 100) + "%";
    var poolLabel = (t && t.showWeeklyInBar) ? (pool5h + " · W " + (winW.remainingPct ?? 100) + "%") : pool5h;
    var speedLabel = (speed.tokPerSec > 0) ? (speed.tokPerSec + " tok/s") : "— tok/s";
    var cacheLabel = "Cache " + Number(cache.displayPct ?? 0).toFixed(1) + "%";
    var ctxPct = Number(ctx.pct ?? 0);
    var contextLabel = Math.round(ctxPct) + "%";
    return { poolLabel: poolLabel, speedLabel: speedLabel, cacheLabel: cacheLabel, contextLabel: contextLabel, ctxPct: ctxPct };
  }

  function buildQuotaRingSvg(pct) {
    var clamped = Math.max(0, Math.min(100, Number(pct || 0)));
    var r = 14;
    var circ = 2 * Math.PI * r;
    var dash = (clamped / 100) * circ;
    var color = clamped >= 30 ? "#4ade80" : (clamped >= 15 ? "#fbbf24" : "#f87171");
    return '<svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">' +
      '<circle cx="18" cy="18" r="' + r + '" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="3.5"/>' +
      '<circle cx="18" cy="18" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="3.5" ' +
      'stroke-dasharray="' + dash.toFixed(1) + " " + circ.toFixed(1) + '" stroke-linecap="round" transform="rotate(-90 18 18)"/>' +
      "</svg>";
  }

  function formatQuotaSource(source) {
    if (source === "dom-sync") return { text: "Đã đồng bộ Model Settings", cls: "ok" };
    if (source === "manual") return { text: "Hiệu chuẩn tay", cls: "ok" };
    if (source === "auto-reset") return { text: "Tự động hồi 100%", cls: "ok" };
    if (source === "account-reset") return { text: "Tài khoản mới (100%)", cls: "ok" };
    return { text: "Ước lượng SQLite (Mở Settings → Models để đồng bộ)", cls: "warn" };
  }

  function renderAntigravityMockPreview() {
    var activeMedia = mediaItems.find(function (m) { return m.id === state.media?.activeId; });
    var compact = buildCompactLabels(telemetry);
    var ctxPct = compact.ctxPct;
    var modelLabel = escapeHtml((telemetry && telemetry.modelDisplayName) || "Gemini 4 Neon");
    var profile = (state.profiles && state.profiles[state.activeProfileId]) || DEFAULT_FALLBACK_STATE.profiles.U1;
    var greeting = escapeHtml(profile.greeting || "Chào mừng chủ nhân về nhà");

    var mediaLayer = "";
    if (activeMedia) {
      var mediaSrc = withToken("./media/user/" + encodeURIComponent(activeMedia.filename));
      var bgPosStyle = ' style="object-position:' + escapeHtml(state.media?.bgPosition || "center 30%") + '"';
      mediaLayer = activeMedia.kind === "video"
        ? '<video class="agy-preview-video" src="' + mediaSrc + '"' + bgPosStyle + ' autoplay loop muted playsinline></video>'
        : '<img class="agy-preview-video" src="' + mediaSrc + '"' + bgPosStyle + ' alt="" />';
    }

    var activeThemeObj = (state.themes || []).find(function (x) { return x.id === state.theme?.id; });
    var previewFx = (state.theme?.surfaceMode === "pure-solid" || state.theme?.galaxyFx === "off")
      ? "off"
      : ((!state.theme?.galaxyFx || state.theme?.galaxyFx === "auto") ? (activeThemeObj?.galaxyPreset || "off") : state.theme.galaxyFx);
    var galaxyPreviewLayers = previewFx !== "off"
      ? '<div class="agy-preview-stars"></div>' + (previewFx === "shooting-stars" ? '<div class="agy-preview-meteor"></div>' : "")
      : "";

    return (
      '<div class="agy-preview-frame">' +
        mediaLayer +
        galaxyPreviewLayers +
        '<div class="agy-preview-codedust"></div>' +
        '<div class="agy-preview-aurora' + (previewFx !== "off" ? " is-animated" : "") + '"></div>' +
        '<div class="agy-mock-titlebar">' +
          "<span>Antigravity &nbsp; Workspace &nbsp; View</span>" +
          '<span class="agy-mock-pill-blue">' + escapeHtml(profile.studioTitle || "AntiCustom Studio") + "</span>" +
        "</div>" +
        '<div class="agy-mock-body">' +
          '<div class="agy-mock-sidebar">' +
            '<div class="active-proj">+ New Conversation</div>' +
            "<div>Automations</div><div>Plugins</div>" +
            '<div style="margin-top:6px;font-size:10px;opacity:.7">Projects</div>' +
            '<div class="active-proj">Anti Custom</div><div>Prism Aurora UI</div>' +
          "</div>" +
          '<div class="agy-mock-chat">' +
            '<div class="agy-user-bubble">' + greeting + "</div>" +
            '<div class="agy-composer-pill">' +
              '<div class="agy-composer-placeholder">How can I help you today?</div>' +
              '<div class="agy-composer-toolbar">' +
                '<div class="agy-toolbar-left">' +
                  '<span class="agy-circle-btn">+</span>' +
                  '<span class="agy-model-pill">✦ ' + modelLabel + " ▾</span>" +
                  '<span class="agy-token-strip" id="previewTokenStrip">' +
                    "<span>" + escapeHtml(compact.poolLabel) + "</span>" +
                    '<span class="agy-token-sep">·</span>' +
                    "<span>" + escapeHtml(compact.speedLabel) + "</span>" +
                    '<span class="agy-token-sep">·</span>' +
                    "<span>" + escapeHtml(compact.cacheLabel) + "</span>" +
                    '<span class="agy-token-sep">·</span>' +
                    '<span class="agy-radial-ctx">' + buildRadialContextSvg(ctxPct) + "<span>" + escapeHtml(compact.contextLabel) + "</span></span>" +
                  "</span>" +
                "</div>" +
                '<span class="agy-prism-action"><span class="agy-prism-inner"><span class="agy-prism-stop"></span></span></span>' +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function renderThemesView(container) {
    container.innerHTML =
      '<div class="section-header">' +
        '<div><h2>Chủ đề &amp; Màu sắc</h2><span class="muted">Prism Aurora · Nebula Glass + Kính mờ 60fps</span></div>' +
        '<button type="button" class="btn-ghost" id="resetThemeBtn">Khôi phục mặc định</button>' +
      "</div>" +
      renderAntigravityMockPreview() +
      '<div class="card"><strong>Chế độ bề mặt (Surface Mode)</strong><div class="pill-row">' +
      state.surfaces.map(function (s) {
        return '<button type="button" class="pill-btn ' + (state.theme.surfaceMode === s.id ? "active" : "") + '" data-surface="' + s.id + '">' + escapeHtml(s.name) + "</button>";
      }).join("") +
      "</div></div>" +
      '<div class="card-grid">' +
      state.themes.map(function (t) {
        var previewBg = "radial-gradient(50% 70% at 15% 100%," + t.auroraLeft + ",transparent 70%),radial-gradient(55% 75% at 85% 100%," + t.auroraRight + ",transparent 70%)," + t.bg;
        return '<div class="card ' + (state.theme.id === t.id ? "selected" : "") + '">' +
          '<div class="theme-mini-preview' + (t.galaxyPreset ? " is-galaxy" : "") + '" style="background:' + previewBg + '">' +
            '<div class="theme-mini-pill" style="background:' + t.composerBg + ';color:' + t.text + '">' +
              "<span>✦ " + escapeHtml(t.mode.toUpperCase()) + "</span>" +
              '<span style="color:' + t.accent + '">●</span>' +
            "</div>" +
          "</div>" +
          '<div class="swatch-row">' +
            '<span class="swatch" style="background:' + t.bg + '"></span>' +
            '<span class="swatch" style="background:' + t.accent + '"></span>' +
            '<span class="swatch" style="background:' + t.auroraRight + '"></span>' +
            "<strong>" + escapeHtml(t.name) + "</strong>" +
            (t.galaxyPreset ? '<span class="galaxy-chip">✦ GALAXY</span>' : "") +
          "</div>" +
          '<button type="button" class="btn" data-theme="' + t.id + '">' + (state.theme.id === t.id ? "Đang áp dụng" : "Áp dụng") + "</button>" +
        "</div>";
      }).join("") +
      "</div>" +
      '<div class="card controls-grid">' +
        '<label class="field"><span>Bộ Font chữ (8 packs)</span><select id="fontSelect">' +
        state.fonts.map(function (f) {
          return '<option value="' + f.id + '" ' + (state.theme.fontId === f.id ? "selected" : "") + ">" + escapeHtml(f.name) + "</option>";
        }).join("") +
        "</select></label>" +
        '<label class="field"><span>Hiệu ứng Galaxy Animation</span><select id="galaxyFxSelect">' +
        (state.galaxyFxModes || DEFAULT_FALLBACK_STATE.galaxyFxModes).map(function (m) {
          return '<option value="' + m.id + '" ' + ((state.theme.galaxyFx || "auto") === m.id ? "selected" : "") + ">" + escapeHtml(m.name) + "</option>";
        }).join("") +
        "</select></label>" +
        '<label class="field"><span>Độ nhòe kính Blur (' + (state.theme.blurPx ?? 16) + 'px)</span><input type="range" id="blurRange" min="0" max="24" step="1" value="' + (state.theme.blurPx ?? 16) + '" /></label>' +
        '<label class="field"><span>Cường độ Aurora Glow (' + Math.round((state.theme.auroraIntensity ?? 0.9) * 100) + '%)</span><input type="range" id="auroraRange" min="0" max="1.5" step="0.05" value="' + (state.theme.auroraIntensity ?? 0.9) + '" /></label>' +
        '<label class="field"><span>Code Dust nền (' + (Math.round((state.theme.codeDustOpacity ?? 0.045) * 1000) / 10) + '%)</span><input type="range" id="dustRange" min="0" max="0.12" step="0.005" value="' + (state.theme.codeDustOpacity ?? 0.045) + '" /></label>' +
        '<label class="field" style="flex-direction:row;align-items:center;gap:8px;padding-top:18px;"><input type="checkbox" id="prebakedGlassInput" ' + (state.theme.prebakedGlass !== false ? "checked" : "") + ' /><span>Kính mờ Pre-bake 60fps</span></label>' +
        '<label class="field" style="flex-direction:row;align-items:center;gap:8px;padding-top:18px;"><input type="checkbox" id="wideTableScrollInput" ' + (state.theme.wideTableScroll !== false ? "checked" : "") + ' /><span>Cuộn ngang bảng Markdown rộng</span></label>' +
      "</div>";

    container.querySelectorAll("[data-theme]").forEach(function (btn) {
      btn.onclick = async function () {
        await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { id: btn.dataset.theme } }) });
        await refresh();
      };
    });
    container.querySelectorAll("[data-surface]").forEach(function (btn) {
      btn.onclick = async function () {
        await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { surfaceMode: btn.dataset.surface } }) });
        await refresh();
      };
    });
    document.getElementById("fontSelect").onchange = async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { fontId: e.target.value } }) });
      await refresh();
    };
    document.getElementById("galaxyFxSelect").onchange = async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { galaxyFx: e.target.value } }) });
      await refresh();
    };
    document.getElementById("blurRange").onchange = async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { blurPx: Number(e.target.value) } }) });
      await refresh();
    };
    document.getElementById("auroraRange").onchange = async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { auroraIntensity: Number(e.target.value) } }) });
      await refresh();
    };
    document.getElementById("dustRange").onchange = async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { codeDustOpacity: Number(e.target.value) } }) });
      await refresh();
    };
    document.getElementById("prebakedGlassInput").onchange = async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { prebakedGlass: Boolean(e.target.checked) } }) });
      await refresh();
    };
    document.getElementById("wideTableScrollInput").onchange = async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { wideTableScroll: Boolean(e.target.checked) } }) });
      await refresh();
    };
    document.getElementById("resetThemeBtn").onclick = async function () {
      await api("./api/config/reset", { method: "POST" });
      await refresh();
    };
  }

  function renderOverviewTelemetryView(container) {
    var t = telemetry || {};
    var w5 = t.window5h || { remainingPct: 100, weightedTokens: 0, limitTokens: 50000000, countdownText: "--", source: "sqlite-estimate" };
    var wW = t.windowWeekly || { remainingPct: 100, weightedTokens: 0, limitTokens: 250000000, countdownText: "--", source: "sqlite-estimate" };
    var speed = t.speed || { tokPerSec: 0, lastTokPerSec: 0, avgTtftSec: 0, sampleCount: 0 };
    var cache = t.cache || { latestPct: 0, sessionPct: 0, displayPct: 0, displayMode: "latest", sessionCachedIn: 0 };
    var ctx = t.context || { usedTokens: 0, maxTokens: 1000000, pct: 0 };
    var tokens = t.tokens || { latestOut: 0, sessionThinkTokens: 0, sessionReplyTokens: 0 };
    var pool = state.tokenPool || DEFAULT_FALLBACK_STATE.tokenPool;
    var srcInfo = formatQuotaSource(w5.source);
    var presets = [
      { label: "Nhẹ 25M", value: 25000000 },
      { label: "Tiêu chuẩn 50M", value: 50000000 },
      { label: "Pro 100M", value: 100000000 },
      { label: "Ultra 250M", value: 250000000 }
    ];

    container.innerHTML =
      '<div class="section-header">' +
        '<div><h2>Tổng quan &amp; Quota Model Settings</h2><span class="muted">Đọc SQLite conversations/*.db (' + (t.conversationCount ?? 0) + ' phiên) • Đồng bộ tự động khi mở Settings → Models</span></div>' +
        '<div class="pill-row">' +
          '<button type="button" class="btn-ghost" id="accountSwitchedBtn">👤 Đã đổi tài khoản (Reset 100%)</button>' +
          '<button type="button" class="btn" id="refreshTelemetryBtn">Làm mới</button>' +
        '</div>' +
      "</div>" +
      renderAntigravityMockPreview() +
      '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
        '<span class="source-pill ' + srcInfo.cls + '">● ' + escapeHtml(srcInfo.text) + "</span>" +
        '<div class="pill-row">' +
          '<button type="button" class="pill-btn ' + ((pool.cacheDisplayMode || "latest") === "latest" ? "active" : "") + '" data-cache-mode="latest">Cache: Lượt cuối (' + Number(cache.latestPct || 0).toFixed(1) + '%)</button>' +
          '<button type="button" class="pill-btn ' + (pool.cacheDisplayMode === "session" ? "active" : "") + '" data-cache-mode="session">Cache: Cả phiên (' + Number(cache.sessionPct || 0).toFixed(1) + '%)</button>' +
        "</div>" +
      "</div>" +
      '<div class="quota-dual-grid">' +
        '<div class="quota-ring-card">' +
          '<div class="quota-ring-meta">' +
            '<span class="quota-ring-title">Five Hour Limit Remaining</span>' +
            '<span class="quota-ring-sub">Hồi sau: ' + escapeHtml(w5.countdownText || "--") + " • Delta: " + (w5.weightedTokens || 0).toLocaleString("en-US") + " tok</span>" +
          "</div>" +
          '<div class="quota-ring-right"><span class="quota-ring-pct">' + w5.remainingPct + '%</span>' + buildQuotaRingSvg(w5.remainingPct) + "</div>" +
        "</div>" +
        '<div class="quota-ring-card">' +
          '<div class="quota-ring-meta">' +
            '<span class="quota-ring-title">Weekly Limit Remaining</span>' +
            '<span class="quota-ring-sub">Hồi sau: ' + escapeHtml(wW.countdownText || "--") + " • Delta: " + (wW.weightedTokens || 0).toLocaleString("en-US") + " tok</span>" +
          "</div>" +
          '<div class="quota-ring-right"><span class="quota-ring-pct">' + wW.remainingPct + '%</span>' + buildQuotaRingSvg(wW.remainingPct) + "</div>" +
        "</div>" +
      "</div>" +
      '<div class="card-grid">' +
        '<div class="card"><span class="muted">Tốc độ Decode thuần</span><strong style="font-size:22px">' + (speed.tokPerSec > 0 ? (speed.tokPerSec + " tok/s") : "— tok/s") + '</strong><small class="muted">' + (speed.sampleCount ?? 0) + " mẫu • TTFT TB: " + (speed.avgTtftSec ?? 0) + "s</small></div>" +
        '<div class="card"><span class="muted">Cache Hit (' + (cache.displayMode === "session" ? "Cả phiên" : "Lượt cuối") + ')</span><strong style="font-size:22px">' + Number(cache.displayPct ?? 0).toFixed(1) + '%</strong><small class="muted">' + (cache.sessionCachedIn ?? 0).toLocaleString("en-US") + " cached tokens</small></div>" +
        '<div class="card"><span class="muted">Context (' + escapeHtml(t.modelDisplayName || "Model") + ')</span><strong style="font-size:22px">' + Number(ctx.pct ?? 0).toFixed(1) + '%</strong><small class="muted">' + (ctx.usedTokens ?? 0).toLocaleString("en-US") + " / " + (ctx.maxTokens ?? 1000000).toLocaleString("en-US") + "</small></div>" +
        '<div class="card"><span class="muted">Think / Reply (Phiên)</span><strong style="font-size:20px">' + (tokens.sessionThinkTokens ?? 0).toLocaleString("en-US") + " / " + (tokens.sessionReplyTokens ?? 0).toLocaleString("en-US") + '</strong><small class="muted">Lượt cuối: ' + (tokens.latestOut ?? 0).toLocaleString("en-US") + " out tok</small></div>" +
      "</div>" +
      '<div class="card">' +
        '<strong>Hiệu chuẩn tay theo Model Settings</strong>' +
        '<div class="controls-grid" style="margin-top:8px;">' +
          '<label class="field"><span>5-Hour còn lại (%)</span><input type="number" id="cal5hPct" min="0" max="100" step="0.1" value="' + w5.remainingPct + '" /></label>' +
          '<label class="field"><span>5-Hour hồi sau (vd: 4 hours, 14 minutes)</span><input type="text" id="cal5hRefresh" placeholder="4 hours, 14 minutes" /></label>' +
          '<label class="field"><span>Weekly còn lại (%)</span><input type="number" id="calWeeklyPct" min="0" max="100" step="0.1" value="' + wW.remainingPct + '" /></label>' +
          '<label class="field"><span>Weekly hồi sau (vd: 3 days, 1 hour)</span><input type="text" id="calWeeklyRefresh" placeholder="3 days, 1 hour" /></label>' +
          '<div style="display:flex;align-items:flex-end;"><button type="button" class="btn" id="applyCalibrateBtn">Áp dụng hiệu chuẩn</button></div>' +
        "</div>" +
      "</div>" +
      '<div class="card">' +
        '<strong>Phiên đang mở &amp; Mức Pool gợi ý (1-click)</strong>' +
        '<div class="kv-grid" style="margin-bottom:10px;">' +
          '<div class="kv-row"><span class="muted">Conversation ID</span><span class="mono">' + escapeHtml(t.activeConvId || "—") + "</span></div>" +
          '<div class="kv-row"><span class="muted">Model đang dùng</span><span class="mono">' + escapeHtml(t.modelDisplayName || t.rawModelId || "—") + "</span></div>" +
        "</div>" +
        '<div class="pill-row">' +
        presets.map(function (p) {
          return '<button type="button" class="pill-btn ' + (Number(pool.limit5hTokens) === p.value ? "active" : "") + '" data-pool-preset="' + p.value + '">' + escapeHtml(p.label) + "</button>";
        }).join("") +
        "</div>" +
      "</div>" +
      '<div class="card controls-grid">' +
        '<label class="field"><span>Hạn mức Pool 5h (tokens)</span><input type="number" id="limit5hInput" min="10000" step="1000000" value="' + pool.limit5hTokens + '" /></label>' +
        '<label class="field"><span>Trọng số Cache Read (0 – 1)</span><input type="number" id="cacheWeightInput" min="0" max="1" step="0.01" value="' + pool.cacheReadWeight + '" /></label>' +
        '<label class="field"><span>Ngưỡng cảnh báo (%)</span><input type="number" id="warnPctInput" min="1" max="90" value="' + pool.warnRemainingPct + '" /></label>' +
        '<label class="field"><span>Phanh mềm PreInvocation Hook</span><select id="softGateSelect"><option value="off" ' + (!pool.softGateEnabled ? "selected" : "") + '>Tắt</option><option value="warn" ' + (pool.softGateEnabled && pool.softGateMode === "warn" ? "selected" : "") + '>Nhắc /compact</option><option value="block" ' + (pool.softGateEnabled && pool.softGateMode === "block" ? "selected" : "") + '>Chặn khi về 0%</option></select></label>' +
        '<label class="field" style="flex-direction:row;align-items:center;gap:8px;padding-top:18px;"><input type="checkbox" id="showWeeklyInBarInput" ' + (pool.showWeeklyInBar ? "checked" : "") + ' /><span>Hiện W % trên thanh chat</span></label>' +
        '<div style="display:flex;align-items:flex-end;"><button type="button" class="btn" id="savePoolBtn">Lưu cấu hình Pool</button></div>' +
      "</div>";

    document.getElementById("refreshTelemetryBtn").onclick = function () { void refresh(); };
    document.getElementById("accountSwitchedBtn").onclick = async function () {
      await api("./api/quota/account-switched", { method: "POST" });
      await refresh();
    };
    document.getElementById("applyCalibrateBtn").onclick = async function () {
      await api("./api/quota/calibrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fiveHourPct: Number(document.getElementById("cal5hPct").value),
          fiveHourRefreshText: document.getElementById("cal5hRefresh").value,
          weeklyPct: Number(document.getElementById("calWeeklyPct").value),
          weeklyRefreshText: document.getElementById("calWeeklyRefresh").value
        })
      });
      await refresh();
    };
    container.querySelectorAll("[data-cache-mode]").forEach(function (btn) {
      btn.onclick = async function () {
        await api("./api/config", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tokenPool: { cacheDisplayMode: btn.dataset.cacheMode } })
        });
        await refresh();
      };
    });
    container.querySelectorAll("[data-pool-preset]").forEach(function (btn) {
      btn.onclick = async function () {
        await api("./api/config", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tokenPool: { limit5hTokens: Number(btn.dataset.poolPreset), calibratedV2: true } })
        });
        await refresh();
      };
    });
    document.getElementById("savePoolBtn").onclick = async function () {
      var gate = document.getElementById("softGateSelect").value;
      await api("./api/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenPool: {
            limit5hTokens: Number(document.getElementById("limit5hInput").value),
            cacheReadWeight: Number(document.getElementById("cacheWeightInput").value),
            warnRemainingPct: Number(document.getElementById("warnPctInput").value),
            softGateEnabled: gate !== "off",
            softGateMode: gate === "block" ? "block" : "warn",
            showWeeklyInBar: Boolean(document.getElementById("showWeeklyInBarInput").checked),
            calibratedV2: true
          }
        })
      });
      await refresh();
    };
  }

  function renderMediaView(container) {
    var currentBgPos = (state.media && state.media.bgPosition) || "center 30%";
    var bgPosPresets = [
      { id: "center 30%", label: "Giữa trên 30%" },
      { id: "center center", label: "Chính giữa" },
      { id: "center top", label: "Trên cùng" },
      { id: "center bottom", label: "Dưới cùng" }
    ];
    container.innerHTML =
      '<div class="section-header"><div><h2>Ảnh nền &amp; Video MP4</h2><span class="muted">HTTP Media Server nội bộ hỗ trợ Range 206 &amp; chống trùng MD5</span></div>' +
      '<label class="btn" style="cursor:pointer;">+ Tải Ảnh / Video MP4<input type="file" id="mediaUpload" accept=".mp4,.webm,.png,.jpg,.jpeg,.webp" style="display:none" /></label></div>' +
      '<div class="card" style="margin-bottom:14px;"><strong>Vị trí khung ảnh/video (Object Position)</strong><div class="pill-row">' +
      bgPosPresets.map(function (p) {
        return '<button type="button" class="pill-btn ' + (currentBgPos === p.id ? "active" : "") + '" data-bgpos="' + escapeHtml(p.id) + '">' + escapeHtml(p.label) + "</button>";
      }).join("") +
      "</div></div>" +
      '<div class="card-grid">' +
      (mediaItems.length === 0 ? '<div class="card"><span class="muted">Chưa có tệp media nào. Hãy tải ảnh 2K hoặc video MP4 lên.</span></div>' : "") +
      mediaItems.map(function (m) {
        var mediaSrc = withToken("./media/user/" + encodeURIComponent(m.filename));
        return '<div class="card ' + (state.media.activeId === m.id ? "selected" : "") + '">' +
          (m.kind === "video"
            ? '<video class="media-thumb" src="' + mediaSrc + '" muted loop autoplay playsinline></video>'
            : '<img class="media-thumb" src="' + mediaSrc + '" alt="' + escapeHtml(m.title) + '" />') +
          "<strong>" + escapeHtml(m.title) + "</strong>" +
          '<small class="muted">' + m.kind.toUpperCase() + " • " + (m.size / 1024).toFixed(1) + " KB</small>" +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn" data-apply="' + m.id + '">' + (state.media.activeId === m.id ? "Đang dùng" : "Áp dụng") + "</button>" +
            '<button type="button" class="btn-ghost" data-pl="' + m.id + '">' + (m.inPlaylist ? "✓ PL" : "+PL") + "</button>" +
            '<button type="button" class="btn-ghost" data-lock="' + m.id + '">' + (m.isLockScreen ? "✓ Đ.Nhập" : "Đ.Nhập") + "</button>" +
            '<button type="button" class="btn-ghost" data-del="' + m.id + '">Xóa</button>' +
          "</div></div>";
      }).join("") +
      "</div>";

    document.getElementById("mediaUpload").onchange = async function (e) {
      var file = e.target.files?.[0];
      if (!file) return;
      var headers = { "X-Filename": encodeURIComponent(file.name) };
      if (sessionToken) headers.Authorization = "Bearer " + sessionToken;
      if (gatewayToken) headers["x-sidecar-token"] = gatewayToken;
      await fetch(withToken("./api/media/upload"), { method: "POST", headers: headers, body: await file.arrayBuffer() });
      await refresh();
    };
    container.querySelectorAll("[data-apply]").forEach(function (b) {
      b.onclick = async function () {
        var nextId = state.media.activeId === b.dataset.apply ? null : b.dataset.apply;
        await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: { activeId: nextId } }) });
        await refresh();
      };
    });
    container.querySelectorAll("[data-pl]").forEach(function (b) {
      b.onclick = async function () {
        var item = mediaItems.find(function (x) { return x.id === b.dataset.pl; });
        await api("./api/media/" + b.dataset.pl, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inPlaylist: !item?.inPlaylist }) });
        await refresh();
      };
    });
    container.querySelectorAll("[data-lock]").forEach(function (b) {
      b.onclick = async function () {
        var item = mediaItems.find(function (x) { return x.id === b.dataset.lock; });
        await api("./api/media/" + b.dataset.lock, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isLockScreen: !item?.isLockScreen }) });
        await refresh();
      };
    });
    container.querySelectorAll("[data-bgpos]").forEach(function (b) {
      b.onclick = async function () {
        await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: { bgPosition: b.dataset.bgpos } }) });
        await refresh();
      };
    });
    container.querySelectorAll("[data-del]").forEach(function (b) {
      b.onclick = async function () {
        await api("./api/media/" + b.dataset.del, { method: "DELETE" });
        await refresh();
      };
    });
  }

  function renderProfilesView(container) {
    var active = state.profiles[state.activeProfileId] || DEFAULT_FALLBACK_STATE.profiles.U1;
    container.innerHTML =
      '<div class="section-header"><div><h2>Cá nhân hóa (Hồ sơ U1–U8)</h2><span class="muted">Lưu riêng tên Studio, lời chào, mã Operator</span></div></div>' +
      '<div class="card controls-grid">' +
        '<label class="field"><span>Tên Studio (' + escapeHtml(active.id) + ')</span><input type="text" id="profTitle" value="' + escapeHtml(active.studioTitle) + '" /></label>' +
        '<label class="field"><span>Lời chào</span><input type="text" id="profGreeting" value="' + escapeHtml(active.greeting) + '" /></label>' +
        '<label class="field"><span>Mã Operator</span><input type="text" id="profOperator" value="' + escapeHtml(active.operatorId) + '" /></label>' +
        '<label class="field"><span>URL Avatar User</span><input type="text" id="profAvatarUrl" placeholder="https://... hoặc ./media/user/..." value="' + escapeHtml(active.avatarUrl || "") + '" /></label>' +
        '<label class="field"><span>Cỡ Avatar (px)</span><input type="number" id="profAvatarSize" min="18" max="48" value="' + escapeHtml(String(active.avatarSize ?? 28)) + '" /></label>' +
        '<label class="field"><span>Bo góc Avatar (%)</span><input type="number" id="profAvatarRadius" min="0" max="50" value="' + escapeHtml(String(active.avatarRadius ?? 50)) + '" /></label>' +
        '<label class="field" style="flex-direction:row;align-items:center;gap:8px;padding-top:18px;"><input type="checkbox" id="profGreetingReplace" ' + (active.enableGreetingReplace !== false ? "checked" : "") + ' /><span>Thay lời chào New Chat</span></label>' +
        '<div style="display:flex;align-items:flex-end;"><button type="button" class="btn" id="saveProfBtn">Lưu hồ sơ ' + escapeHtml(active.id) + "</button></div>" +
      "</div>" +
      '<div class="card-grid">' +
      Object.values(state.profiles).map(function (p) {
        return '<div class="card ' + (state.activeProfileId === p.id ? "selected" : "") + '">' +
          "<strong>" + escapeHtml(p.id) + " — " + escapeHtml(p.studioTitle) + "</strong>" +
          '<small class="muted">' + escapeHtml(p.operatorId) + " • " + escapeHtml(p.greeting) + "</small>" +
          '<button type="button" class="btn" data-profile="' + escapeHtml(p.id) + '">' + (state.activeProfileId === p.id ? "Đang kích hoạt" : "Chuyển hồ sơ") + "</button>" +
        "</div>";
      }).join("") +
      "</div>";

    document.getElementById("saveProfBtn").onclick = async function () {
      await api("./api/profile/" + active.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studioTitle: document.getElementById("profTitle").value,
          greeting: document.getElementById("profGreeting").value,
          operatorId: document.getElementById("profOperator").value,
          avatarUrl: document.getElementById("profAvatarUrl").value,
          avatarSize: Number(document.getElementById("profAvatarSize").value),
          avatarRadius: Number(document.getElementById("profAvatarRadius").value),
          enableGreetingReplace: Boolean(document.getElementById("profGreetingReplace").checked)
        })
      });
      await refresh();
    };
    container.querySelectorAll("[data-profile]").forEach(function (b) {
      b.onclick = async function () {
        await api("./api/profile/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profileId: b.dataset.profile }) });
        await refresh();
      };
    });
  }

  function renderLockCardMarkup(lockCfg, profile, hasPin, timeStr) {
    var layoutId = lockCfg.layoutId || "macos-frosted";
    var greeting = escapeHtml(lockCfg.greetingOverride || profile?.greeting || "Chào mừng chủ nhân về nhà");
    var title = escapeHtml(profile?.studioTitle || "AntiCustom Studio");
    var op = escapeHtml(profile?.operatorId || "#0042");
    var pinInput = hasPin
      ? '<input id="previewPinInput" type="password" placeholder="Nhập mã PIN..." style="width:100%;padding:7px 12px;border-radius:999px;background:rgba(9,11,16,0.72);border:1px solid rgba(255,255,255,0.18);color:#fff;text-align:center;font-size:12px;" />'
      : '<div class="muted" style="font-size:11px;">Không yêu cầu PIN</div>';
    var btn = '<button type="button" class="btn" id="previewUnlockBtn" style="width:100%;border-radius:999px;background:linear-gradient(90deg,#6366f1,#ec4899);">Đăng nhập &amp; Mở khóa</button>';

    if (layoutId === "split-studio-pro") {
      return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;width:min(460px,92%);padding:15px;border-radius:16px;background:rgba(13,17,25,0.78);border:1px solid rgba(255,255,255,0.16);backdrop-filter:blur(' + (lockCfg.blurPx ?? 14) + 'px);">' +
        '<div style="display:flex;flex-direction:column;justify-content:center;border-right:1px solid rgba(255,255,255,0.1);padding-right:10px;"><div id="liveLockClock" style="font-size:26px;font-weight:300;">' + timeStr + '</div><small class="muted">' + title + " • " + op + "</small></div>" +
        '<div style="display:flex;flex-direction:column;gap:8px;justify-content:center;"><strong style="font-size:12px;">' + greeting + "</strong>" + pinInput + btn + "</div></div>";
    }
    if (layoutId === "terminal-tty") {
      return '<div style="width:min(340px,90%);padding:14px 16px;border-radius:10px;background:rgba(5,10,8,0.88);border:1px solid rgba(34,197,94,0.45);font-family:monospace;color:#4ade80;display:flex;flex-direction:column;gap:7px;">' +
        '<div id="liveLockClock" style="font-size:11px;opacity:.8;">TTY1 • ' + timeStr + " • " + title + "</div>" +
        '<div style="font-size:12px;">op@' + op + ":~$ " + greeting + "</div>" + pinInput + btn + "</div>";
    }
    return '<div style="width:min(285px,88%);padding:16px 18px;border-radius:16px;border:1px solid rgba(255,255,255,0.20);background:rgba(15,19,30,0.68);backdrop-filter:blur(' + (lockCfg.blurPx ?? 14) + 'px);text-align:center;display:flex;flex-direction:column;gap:8px;">' +
      '<div id="liveLockClock" style="font-size:28px;font-weight:300;letter-spacing:1px;">' + timeStr + "</div><small class=\"muted\">" + greeting + "</small>" + pinInput + btn + "</div>";
  }

  function startPreviewCanvasFx(canvas, fxType, fxDensity) {
    if (!canvas || !canvas.getContext || fxType === "none") return function () {};
    var ctx = canvas.getContext("2d");
    if (!ctx) return function () {};
    var count = fxDensity === "high" ? 64 : fxDensity === "low" ? 20 : 40;
    var pts = Array.from({ length: count }, function (_, i) {
      return { x: (i * 89) % 1000, y: (i * 47) % 400, s: 1.1 + (i % 4) * 0.55, r: 1.4 + (i % 3) * 0.7 };
    });
    var raf = 0;
    var dead = false;
    function draw() {
      if (dead) return;
      if (!document.hidden) {
        var rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && canvas.width !== Math.round(rect.width)) {
          canvas.width = Math.round(rect.width);
          canvas.height = Math.round(rect.height);
        }
        var w = canvas.width || 600;
        var h = canvas.height || 235;
        ctx.clearRect(0, 0, w, h);
        for (var i = 0; i < pts.length; i++) {
          var p = pts[i];
          var px = (p.x / 1000) * w;
          p.y = (p.y + p.s) % (h + 18);
          if (fxType === "neon_rain" || fxType === "matrix") {
            ctx.strokeStyle = fxType === "matrix" ? "rgba(74,222,128,0.45)" : "rgba(56,189,248,0.45)";
            ctx.lineWidth = p.r * 0.65;
            ctx.beginPath();
            ctx.moveTo(px, p.y);
            ctx.lineTo(px, p.y + 12);
            ctx.stroke();
          } else {
            ctx.fillStyle = fxType === "aurora" ? "rgba(52,211,153,0.42)" : "rgba(192,132,252,0.42)";
            ctx.beginPath();
            ctx.arc(px, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return function () {
      dead = true;
      if (raf) cancelAnimationFrame(raf);
    };
  }

  function openFullscreenLockModal(opts) {
    var mode = (opts && opts.mode) || "lock";
    var existing = document.getElementById("acsFullscreenModal");
    if (existing) existing.remove();
    var modal = document.createElement("div");
    modal.id = "acsFullscreenModal";
    modal.className = "lock-fullscreen-modal";

    var lockCfg = state.lockScreen;
    var profile = state.profiles[state.activeProfileId] || DEFAULT_FALLBACK_STATE.profiles.U1;
    var activeLockMedia = mediaItems.find(function (m) { return m.id === state.media.lockScreenId; }) || mediaItems.find(function (m) { return m.id === state.media.activeId; });
    var bgLayer = "";
    if (activeLockMedia) {
      var src = withToken("./media/user/" + encodeURIComponent(activeLockMedia.filename));
      bgLayer = activeLockMedia.kind === "video"
        ? '<video class="agy-preview-video" src="' + src + '" autoplay loop muted playsinline style="opacity:.7"></video>'
        : '<img class="agy-preview-video" src="' + src + '" alt="" style="opacity:.7" />';
    }

    if (mode === "hud") {
      modal.innerHTML = bgLayer +
        '<div style="position:relative;z-index:2;width:min(760px,92%);padding:28px;border-radius:16px;background:rgba(9,11,16,0.86);border:1px solid rgba(56,189,248,0.35);text-align:center;display:flex;flex-direction:column;gap:14px;">' +
          '<div style="display:flex;justify-content:space-between;font-size:11px;color:#f59e0b;letter-spacing:.12em;"><span>' + escapeHtml(profile.studioTitle.toUpperCase()) + '</span><button type="button" class="btn-ghost" id="hudCloseBtn">BỎ QUA ▸</button></div>' +
          '<h2 style="margin:8px 0 0;letter-spacing:.12em;">YÊU CẦU QUYỀN TRUY CẬP</h2>' +
          '<small style="color:#f59e0b;letter-spacing:.18em;">ACCESS PERMISSION • ' + escapeHtml(profile.operatorId) + "</small>" +
          '<div><button type="button" class="btn" id="hudGrantBtn" style="padding:10px 26px;">CẤP QUYỀN &nbsp; GRANT ACCESS</button></div>' +
          '<small class="muted">[ 01 / 06 ] AUTHORIZATION • ID CONFIRMED : ' + escapeHtml(profile.operatorId) + "</small>" +
        "</div>";
      document.body.appendChild(modal);
      document.getElementById("hudCloseBtn").onclick = function () { modal.remove(); };
      document.getElementById("hudGrantBtn").onclick = function () { modal.remove(); };
      return;
    }

    modal.innerHTML = bgLayer +
      '<canvas id="modalFxCanvas" class="lock-preview-canvas"></canvas>' +
      '<button type="button" class="btn-ghost lock-modal-close" id="closeLockModalBtn">Đóng xem thử</button>' +
      '<div style="position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;">' +
        renderLockCardMarkup(lockCfg, profile, lockCfg.hasPin, new Date().toTimeString().slice(0, 8)) +
        '<div id="modalPinStatus" class="muted" style="font-size:12px;"></div>' +
      "</div>";
    document.body.appendChild(modal);
    var stopFx = startPreviewCanvasFx(document.getElementById("modalFxCanvas"), lockCfg.fxType, lockCfg.fxDensity);
    function close() { stopFx(); modal.remove(); }
    document.getElementById("closeLockModalBtn").onclick = close;
    modal.querySelector("#previewUnlockBtn").onclick = async function () {
      if (!lockCfg.hasPin) return close();
      var pin = modal.querySelector("#previewPinInput")?.value || "";
      var res = await api("./api/lock/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: pin }) });
      if (res.valid) close();
      else document.getElementById("modalPinStatus").textContent = "Mã PIN không đúng.";
    };
  }

  function renderLockScreenView(container) {
    var lockCfg = state.lockScreen;
    var profile = state.profiles[state.activeProfileId] || DEFAULT_FALLBACK_STATE.profiles.U1;
    var lockMedia = mediaItems.find(function (m) { return m.id === state.media.lockScreenId; });
    var previewMedia = lockMedia || mediaItems.find(function (m) { return m.id === state.media.activeId; });
    var layoutMeta = state.lockLayouts.find(function (l) { return l.id === lockCfg.layoutId; }) || state.lockLayouts[0];

    var bgTag = "";
    if (previewMedia) {
      var src = withToken("./media/user/" + encodeURIComponent(previewMedia.filename));
      bgTag = previewMedia.kind === "video"
        ? '<video class="agy-preview-video" src="' + src + '" autoplay loop muted playsinline style="opacity:.65"></video>'
        : '<img class="agy-preview-video" src="' + src + '" alt="" style="opacity:.65" />';
    }

    var subTabHtml = "";
    if (activeLockSubTab === 1) {
      subTabHtml =
        '<div class="section-header"><strong>8 Bố Cục Màn Hình Đăng Nhập</strong><button type="button" class="btn-ghost" id="syncThemeLayoutBtn">Đồng bộ từ Theme chính</button></div>' +
        '<div class="card-grid">' +
        state.lockLayouts.map(function (l) {
          return '<div class="card ' + (lockCfg.layoutId === l.id ? "selected" : "") + '"><strong>' + escapeHtml(l.name) + '</strong><small class="muted">' + escapeHtml(l.description) + '</small><button type="button" class="btn" data-lock-layout="' + l.id + '">' + (lockCfg.layoutId === l.id ? "Đang chọn" : "Áp dụng") + "</button></div>";
        }).join("") + "</div>";
    } else if (activeLockSubTab === 2) {
      subTabHtml = '<div class="card-grid">' +
        (mediaItems.length === 0 ? '<div class="card"><span class="muted">Chưa có tệp Media. Hãy tải ở mục "Ảnh nền & Video".</span></div>' : "") +
        mediaItems.map(function (m) {
          return '<div class="card ' + (state.media.lockScreenId === m.id ? "selected" : "") + '"><strong>' + escapeHtml(m.title) + '</strong><small class="muted">' + m.kind.toUpperCase() + '</small><button type="button" class="btn" data-set-lock-media="' + m.id + '">' + (state.media.lockScreenId === m.id ? "Đang khóa nền riêng" : "Đặt làm nền Đ.Nhập") + "</button></div>";
        }).join("") + "</div>";
    } else if (activeLockSubTab === 3) {
      subTabHtml = '<div class="card controls-grid">' +
        '<label class="field"><span>Hiệu ứng hạt Canvas 60fps</span><select id="lockFxSelect">' +
        state.fxTypes.map(function (f) { return '<option value="' + f.id + '" ' + (lockCfg.fxType === f.id ? "selected" : "") + ">" + escapeHtml(f.name) + "</option>"; }).join("") +
        "</select></label>" +
        '<label class="field"><span>Mật độ hạt</span><select id="lockDensitySelect">' +
          '<option value="low" ' + (lockCfg.fxDensity === "low" ? "selected" : "") + '>Thấp</option>' +
          '<option value="medium" ' + (lockCfg.fxDensity === "medium" ? "selected" : "") + '>Trung bình (60fps)</option>' +
          '<option value="high" ' + (lockCfg.fxDensity === "high" ? "selected" : "") + ">Cao</option></select></label>" +
        '<label class="field"><span>Độ nhòe kính mờ (' + (lockCfg.blurPx ?? 14) + 'px)</span><input type="range" id="lockBlurRange" min="0" max="24" value="' + (lockCfg.blurPx ?? 14) + '" /></label>' +
        '<label class="field"><span>Màn hình chào Boot Intro HUD</span><select id="bootHudSelect"><option value="on" ' + (lockCfg.showBootHud ? "selected" : "") + '>Bật khi khởi động</option><option value="off" ' + (!lockCfg.showBootHud ? "selected" : "") + ">Tắt</option></select></label>" +
      "</div>";
    } else {
      subTabHtml = '<div class="card controls-grid">' +
        '<label class="field"><span>Lời chào riêng màn hình khóa</span><input type="text" id="lockGreetingInput" value="' + escapeHtml(lockCfg.greetingOverride || "") + '" placeholder="Để trống = dùng theo hồ sơ" /></label>' +
        '<label class="field"><span>Phím tắt khóa nhanh</span><input type="text" value="' + escapeHtml(lockCfg.shortcut || "Ctrl+Shift+L") + '" disabled /></label>' +
        '<div style="display:flex;align-items:flex-end;"><button type="button" class="btn" id="saveLockTextBtn">Lưu lời chào</button></div>' +
      "</div>" +
      '<div class="card controls-grid">' +
        '<label class="field"><span>Đặt mã PIN cục bộ (4–32 ký tự)</span><input type="text" id="newLockPinInput" placeholder="' + (lockCfg.hasPin ? "Đã bật PIN (nhập mới để đổi)" : "Nhập mã PIN mới...") + '" /></label>' +
        '<div style="display:flex;align-items:flex-end;gap:8px;"><button type="button" class="btn" id="savePinBtn">Lưu mã PIN (scrypt)</button>' +
        (lockCfg.hasPin ? '<button type="button" class="btn-ghost" id="clearPinBtn">Gỡ mã PIN</button>' : "") + "</div>" +
      "</div>";
    }

    container.innerHTML =
      '<div class="section-header"><div><h2>Màn hình đăng nhập &amp; Boot Intro HUD</h2><span class="muted">Xem trước trực tiếp 60fps</span></div>' +
      '<div class="pill-row">' +
        '<button type="button" class="btn" id="openLockFullscreenBtn">Xem thử toàn màn hình</button>' +
        '<button type="button" class="btn-ghost" id="triggerLockHostBtn">Khóa ngay (Ctrl+Shift+L)</button>' +
        '<button type="button" class="btn-ghost" id="testBootHudBtn">Test Boot HUD</button>' +
        '<button type="button" class="btn-ghost" id="resetLockDefaultBtn">Mặc định</button>' +
      "</div></div>" +
      '<div class="lock-preview-stage">' + bgTag +
        '<canvas id="lockPreviewCanvas" class="lock-preview-canvas"></canvas>' +
        '<span class="lock-preview-badge-tl">Xem trước • ' + escapeHtml(layoutMeta.name) + "</span>" +
        '<span class="lock-preview-badge-tr">FX: ' + escapeHtml(lockCfg.fxType) + "</span>" +
        '<div class="lock-card-slot">' + renderLockCardMarkup(lockCfg, profile, lockCfg.hasPin, new Date().toTimeString().slice(0, 8)) + "</div>" +
      "</div>" +
      (lockMedia ? '<div class="lock-override-banner"><span>Đang khóa nền riêng: <b>' + escapeHtml(lockMedia.filename) + '</b></span><button type="button" class="btn-ghost" id="clearLockMediaBtn">Gỡ nền riêng</button></div>' : "") +
      '<div class="subtab-bar">' +
        '<button type="button" class="pill-btn ' + (activeLockSubTab === 1 ? "active" : "") + '" data-lock-tab="1">1. Bố cục &amp; Combo (8)</button>' +
        '<button type="button" class="pill-btn ' + (activeLockSubTab === 2 ? "active" : "") + '" data-lock-tab="2">2. Nền riêng &amp; Video</button>' +
        '<button type="button" class="pill-btn ' + (activeLockSubTab === 3 ? "active" : "") + '" data-lock-tab="3">3. Hiệu ứng hạt &amp; Kính mờ</button>' +
        '<button type="button" class="pill-btn ' + (activeLockSubTab === 4 ? "active" : "") + '" data-lock-tab="4">4. Nội dung &amp; Mã PIN</button>' +
      "</div>" + subTabHtml;

    var stopFx = startPreviewCanvasFx(document.getElementById("lockPreviewCanvas"), lockCfg.fxType, lockCfg.fxDensity);
    var clockTimer = setInterval(function () {
      var el = document.getElementById("liveLockClock");
      if (el) el.textContent = new Date().toTimeString().slice(0, 8);
    }, 1000);
    lockCleanup = function () { stopFx(); clearInterval(clockTimer); };

    container.querySelectorAll("[data-lock-tab]").forEach(function (b) {
      b.onclick = function () { activeLockSubTab = Number(b.dataset.lockTab); render(); };
    });
    document.getElementById("openLockFullscreenBtn").onclick = function () { openFullscreenLockModal({ mode: "lock" }); };
    document.getElementById("triggerLockHostBtn").onclick = async function () {
      if (cdpStatus && cdpStatus.connected) {
        await api("./api/lock/trigger", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "lock" }) });
      } else {
        openFullscreenLockModal({ mode: "lock" });
      }
    };
    document.getElementById("testBootHudBtn").onclick = function () { openFullscreenLockModal({ mode: "hud" }); };
    document.getElementById("resetLockDefaultBtn").onclick = async function () {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { layoutId: "macos-frosted", fxType: "neon_rain", fxDensity: "medium", blurPx: 14, showBootHud: false, greetingOverride: "" } }) });
      await refresh();
    };
    document.getElementById("clearLockMediaBtn")?.addEventListener("click", async function () {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: { lockScreenId: null } }) });
      await refresh();
    });
    container.querySelectorAll("[data-lock-layout]").forEach(function (b) {
      b.onclick = async function () {
        await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { layoutId: b.dataset.lockLayout } }) });
        await refresh();
      };
    });
    document.getElementById("syncThemeLayoutBtn")?.addEventListener("click", async function () {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { layoutId: "github-theme-sync" } }) });
      await refresh();
    });
    container.querySelectorAll("[data-set-lock-media]").forEach(function (b) {
      b.onclick = async function () {
        await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: { lockScreenId: b.dataset.setLockMedia } }) });
        await refresh();
      };
    });
    document.getElementById("lockFxSelect")?.addEventListener("change", async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { fxType: e.target.value } }) });
      await refresh();
    });
    document.getElementById("lockDensitySelect")?.addEventListener("change", async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { fxDensity: e.target.value } }) });
      await refresh();
    });
    document.getElementById("lockBlurRange")?.addEventListener("change", async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { blurPx: Number(e.target.value) } }) });
      await refresh();
    });
    document.getElementById("bootHudSelect")?.addEventListener("change", async function (e) {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { showBootHud: e.target.value === "on" } }) });
      await refresh();
    });
    document.getElementById("saveLockTextBtn")?.addEventListener("click", async function () {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { greetingOverride: document.getElementById("lockGreetingInput").value } }) });
      await refresh();
    });
    document.getElementById("savePinBtn")?.addEventListener("click", async function () {
      var pin = document.getElementById("newLockPinInput").value;
      await api("./api/lock/pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: pin }) });
      await refresh();
    });
    document.getElementById("clearPinBtn")?.addEventListener("click", async function () {
      await api("./api/lock/pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clear: true }) });
      await refresh();
    });
  }

  function renderAudioView(container) {
    var a = state.audio;
    container.innerHTML =
      '<div class="section-header"><div><h2>Giọng đọc &amp; Thông báo (Stop Hook)</h2><span class="muted">Thông báo khi Agent hoàn tất thực sự</span></div><button type="button" class="btn" id="testAudioBtn">Thử thông báo ngay</button></div>' +
      '<div class="card controls-grid">' +
        '<label class="field"><span>Chế độ thông báo</span><select id="audioModeSelect"><option value="tts" ' + (a.enabled && a.mode === "tts" ? "selected" : "") + '>Giọng đọc TTS (Windows System.Speech)</option><option value="beep" ' + (a.enabled && a.mode === "beep" ? "selected" : "") + '>Âm báo hệ thống</option><option value="off" ' + (!a.enabled || a.mode === "off" ? "selected" : "") + ">Tắt hoàn toàn</option></select></label>" +
        '<label class="field"><span>Câu đọc khi hoàn thành</span><input type="text" id="audioCompleteText" value="' + escapeHtml(a.completionText) + '" /></label>' +
        '<label class="field"><span>Câu đọc khi gặp lỗi</span><input type="text" id="audioErrorText" value="' + escapeHtml(a.errorText) + '" /></label>' +
        '<label class="field"><span>Âm lượng (' + a.volume + '%)</span><input type="range" id="audioVolumeRange" min="0" max="100" value="' + a.volume + '" /></label>' +
        '<label class="field"><span>Tốc độ đọc (' + a.voiceRate + ')</span><input type="range" id="audioRateRange" min="-5" max="5" value="' + a.voiceRate + '" /></label>' +
        '<label class="field"><span>Debounce (ms)</span><input type="number" id="audioDebounceInput" min="0" max="15000" step="250" value="' + a.debounceMs + '" /></label>' +
        '<label class="field"><span>Thông báo khi lỗi</span><select id="audioErrorSelect"><option value="on" ' + (a.notifyOnError ? "selected" : "") + '>Có</option><option value="off" ' + (!a.notifyOnError ? "selected" : "") + ">Không</option></select></label>" +
        '<div style="display:flex;align-items:flex-end;"><button type="button" class="btn" id="saveAudioBtn">Lưu cấu hình âm thanh</button></div>' +
      '</div><div id="audioStatusMsg" class="muted"></div>';

    document.getElementById("saveAudioBtn").onclick = async function () {
      var modeVal = document.getElementById("audioModeSelect").value;
      await api("./api/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audio: {
            enabled: modeVal !== "off",
            mode: modeVal,
            completionText: document.getElementById("audioCompleteText").value,
            errorText: document.getElementById("audioErrorText").value,
            volume: Number(document.getElementById("audioVolumeRange").value),
            voiceRate: Number(document.getElementById("audioRateRange").value),
            debounceMs: Number(document.getElementById("audioDebounceInput").value),
            notifyOnError: document.getElementById("audioErrorSelect").value === "on"
          }
        })
      });
      await refresh();
    };
    document.getElementById("testAudioBtn").onclick = async function () {
      var res = await api("./api/audio/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: document.getElementById("audioCompleteText").value }) });
      document.getElementById("audioStatusMsg").textContent = res.triggered
        ? "Đã kích hoạt thông báo (" + (res.dryRun ? "chế độ mô phỏng" : "Windows audio") + ")."
        : "Thông báo đang tắt.";
    };
  }

  function renderSkillReaView(container) {
    var ps = state.promptStudio;
    var activeProfile = catalogRea.profiles.find(function (p) { return p.id === ps.selectedReaProfileId; }) || catalogRea.profiles[0];
    var profileTools = catalogRea.tools.filter(function (t) { return t.profileId === activeProfile?.id; }).slice(0, 12);

    var tabBody = "";
    if (activeSkillTab === "main") {
      tabBody =
        '<div class="card">' +
          '<div class="section-header"><strong>Màn hình chính • Ghép Prompt nhanh</strong><div class="pill-row">' +
          catalogForms.presets.map(function (p) {
            return '<button type="button" class="pill-btn ' + (ps.selectedFormId === p.formId && ps.selectedReaProfileId === p.reaProfileId ? "active" : "") + '" data-preset="' + p.id + '">' + escapeHtml(p.name) + "</button>";
          }).join("") +
          "</div></div>" +
          '<div class="section-header" style="margin-top:6px;"><span class="muted">1. Skills áp dụng (' + ps.selectedSkills.length + ')</span><button type="button" class="btn-ghost" id="goSkillsTabBtn">+ Chọn từ ' + catalogSkills.total + " Skills</button></div>" +
          '<div class="chip-row">' +
          (ps.selectedSkills.length === 0 ? '<span class="muted">Chưa chọn Skill cho hội thoại này.</span>' : "") +
          ps.selectedSkills.map(function (s) { return '<span class="chip">' + escapeHtml(s) + ' <button type="button" data-rm-skill="' + escapeHtml(s) + '">×</button></span>'; }).join("") +
          "</div>" +
          '<div class="controls-grid" style="margin-top:6px;">' +
            '<label class="field"><span>2. Form mẫu nhiệm vụ (' + catalogForms.total + ')</span><select id="psFormSelect"><option value="">-- Không dùng Form --</option>' +
            catalogForms.items.map(function (f) { return '<option value="' + f.id + '" ' + (ps.selectedFormId === f.id ? "selected" : "") + ">[" + escapeHtml(f.categoryName) + "] " + escapeHtml(f.title) + "</option>"; }).join("") +
            "</select></label>" +
            '<label class="field"><span>3. Hồ sơ REA (' + catalogRea.total + ' tools)</span><select id="psReaProfileSelect">' +
            catalogRea.profiles.map(function (p) { return '<option value="' + p.id + '" ' + (ps.selectedReaProfileId === p.id ? "selected" : "") + ">" + escapeHtml(p.name) + "</option>"; }).join("") +
            "</select></label>" +
          "</div>" +
          (activeProfile ? '<div class="rea-info-box"><strong>' + escapeHtml(activeProfile.name) + "</strong> — " + escapeHtml(activeProfile.description) + '<div class="muted" style="margin-top:4px;">Tools tiêu biểu: ' + (profileTools.map(function (t) { return escapeHtml(t.name); }).join(", ") || "Chưa quét") + "</div></div>" : "") +
          '<label class="field" style="margin-top:4px;"><span>4. Ràng buộc riêng cho hội thoại này</span><textarea class="prompt-textarea" id="psConstraintsInput" placeholder="VD: Chỉ sửa trong thư mục backend...">' + escapeHtml(ps.customConstraints) + "</textarea></label>" +
          '<div class="section-header"><div class="pill-row">' +
            '<button type="button" class="btn" id="insertChatPromptBtn">Chèn vào ô chat</button>' +
            '<button type="button" class="btn-ghost" id="copyPromptBtn">Sao chép Prompt</button>' +
            '<button type="button" class="btn-ghost" id="savePromptBtn">Lưu cấu hình</button>' +
            '<label class="pill-btn" style="display:inline-flex;align-items:center;gap:6px;"><input type="checkbox" id="psHookToggle" ' + (ps.injectViaHook ? "checked" : "") + " /> Gắn Hook</label>" +
          '</div><button type="button" class="btn-ghost" id="clearPromptBtn">Xóa sạch</button></div>' +
          '<div id="psStatusMsg" class="muted"></div>' +
        "</div>" +
        '<div class="card"><strong>Xem trước Prompt tổng hợp (Live Preview)</strong><pre class="live-preview-pre" id="livePromptPreview">' + escapeHtml(liveComposedPrompt || ps.lastComposedPrompt || "(Chọn Skill, Form, Hồ sơ REA hoặc nhập Ràng buộc để xem trước)") + "</pre></div>";
    } else if (activeSkillTab === "skills") {
      tabBody = '<div class="card"><div class="section-header"><strong>Kho Skills Cục Bộ (' + catalogSkills.total + ' skills)</strong><input type="text" id="skillSearchInput" placeholder="Tìm nhanh skill..." value="' + escapeHtml(skillQuery) + '" style="min-width:190px;background:rgba(9,11,16,0.72);color:var(--acs-text);border:1px solid var(--acs-border);border-radius:8px;padding:6px 10px;" /></div><div class="card-grid">' +
        catalogSkills.items.map(function (s) {
          var added = ps.selectedSkills.includes(s.id);
          return '<div class="card ' + (added ? "selected" : "") + '"><strong>' + escapeHtml(s.name) + '</strong><small class="muted">' + escapeHtml(s.description.slice(0, 110)) + '</small><button type="button" class="btn" data-toggle-skill="' + escapeHtml(s.id) + '">' + (added ? "✓ Đã chọn" : "+ Thêm Skill") + "</button></div>";
        }).join("") + "</div></div>";
    } else if (activeSkillTab === "forms") {
      var filteredForms = formCategoryFilter ? catalogForms.items.filter(function (f) { return f.categoryId === formCategoryFilter; }) : catalogForms.items;
      tabBody = '<div class="card"><div class="pill-row"><button type="button" class="pill-btn ' + (!formCategoryFilter ? "active" : "") + '" data-form-cat="">Tất cả (' + catalogForms.total + ")</button>" +
        catalogForms.categories.map(function (c) { return '<button type="button" class="pill-btn ' + (formCategoryFilter === c.id ? "active" : "") + '" data-form-cat="' + c.id + '">' + escapeHtml(c.name) + " (" + c.count + ")</button>"; }).join("") +
        '</div><div class="card-grid">' +
        filteredForms.map(function (f) {
          return '<div class="card ' + (ps.selectedFormId === f.id ? "selected" : "") + '"><small class="muted">' + escapeHtml(f.categoryName) + "</small><strong>" + escapeHtml(f.title) + '</strong><small class="muted">' + escapeHtml(f.template) + '</small><button type="button" class="btn" data-pick-form="' + f.id + '">' + (ps.selectedFormId === f.id ? "Đang chọn" : "Chọn Form") + "</button></div>";
        }).join("") + "</div></div>";
    } else {
      var q = reaToolQuery.trim().toLowerCase();
      var filteredTools = catalogRea.tools.filter(function (t) {
        if (reaProfileFilter && t.profileId !== reaProfileFilter) return false;
        if (q && !t.name.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false;
        return true;
      }).slice(0, 60);
      tabBody = '<div class="card"><div class="section-header"><strong>Kho REA (' + catalogRea.total + ' tools • 8 Hồ sơ)</strong><input type="text" id="reaToolSearch" placeholder="Tìm tool REA..." value="' + escapeHtml(reaToolQuery) + '" style="min-width:190px;background:rgba(9,11,16,0.72);color:var(--acs-text);border:1px solid var(--acs-border);border-radius:8px;padding:6px 10px;" /></div><div class="pill-row"><button type="button" class="pill-btn ' + (!reaProfileFilter ? "active" : "") + '" data-rea-cat="">Tất cả</button>' +
        catalogRea.profiles.map(function (p) { return '<button type="button" class="pill-btn ' + (reaProfileFilter === p.id ? "active" : "") + '" data-rea-cat="' + p.id + '">' + escapeHtml(p.id) + "</button>"; }).join("") +
        '</div><div class="card-grid">' +
        filteredTools.map(function (t) {
          var picked = ps.selectedReaTools.includes(t.name);
          return '<div class="card ' + (picked ? "selected" : "") + '"><strong>' + escapeHtml(t.name) + '</strong><small class="muted">' + escapeHtml(t.description.slice(0, 100)) + '</small><button type="button" class="btn-ghost" data-toggle-rea="' + escapeHtml(t.name) + '">' + (picked ? "✓ Đã gắn" : "+ Gắn tool lẻ") + "</button></div>";
        }).join("") + "</div></div>";
    }

    container.innerHTML =
      '<div class="section-header"><div class="subtab-bar">' +
        '<button type="button" class="pill-btn ' + (activeSkillTab === "main" ? "active" : "") + '" data-skill-tab="main">Hội thoại (0S-REA)</button>' +
        '<button type="button" class="pill-btn ' + (activeSkillTab === "skills" ? "active" : "") + '" data-skill-tab="skills">Skills (' + catalogSkills.total + ")</button>" +
        '<button type="button" class="pill-btn ' + (activeSkillTab === "forms" ? "active" : "") + '" data-skill-tab="forms">Form (' + catalogForms.total + ")</button>" +
        '<button type="button" class="pill-btn ' + (activeSkillTab === "rea" ? "active" : "") + '" data-skill-tab="rea">REA (' + catalogRea.total + " tools)</button>" +
      '</div><button type="button" class="btn-ghost" id="scanProjectBtn">Quét dự án</button></div>' + tabBody;

    container.querySelectorAll("[data-skill-tab]").forEach(function (b) {
      b.onclick = function () { activeSkillTab = b.dataset.skillTab; render(); };
    });
    document.getElementById("goSkillsTabBtn")?.addEventListener("click", function () { activeSkillTab = "skills"; render(); });
    document.getElementById("scanProjectBtn").onclick = async function () {
      var proj = await api("./api/project/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      var msg = document.getElementById("psStatusMsg");
      if (msg) msg.textContent = "Phát hiện: " + proj.detectedStack.join(", ") + " • Gợi ý preset: " + proj.suggestedPresetId;
    };

    async function syncCompose(save) {
      var res = await api("./api/prompt/compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({}, state.promptStudio, { save: Boolean(save) }))
      });
      liveComposedPrompt = res.prompt;
      var pre = document.getElementById("livePromptPreview");
      if (pre) pre.textContent = liveComposedPrompt || "(Trống)";
      return res;
    }

    container.querySelectorAll("[data-preset]").forEach(function (b) {
      b.onclick = async function () {
        var p = catalogForms.presets.find(function (x) { return x.id === b.dataset.preset; });
        if (!p) return;
        state.promptStudio = Object.assign({}, state.promptStudio, {
          selectedSkills: p.suggestedSkills.slice(),
          selectedFormId: p.formId,
          selectedReaProfileId: p.reaProfileId,
          customConstraints: p.constraints
        });
        await syncCompose(true);
        await refresh();
      };
    });
    container.querySelectorAll("[data-rm-skill]").forEach(function (b) {
      b.onclick = async function () {
        state.promptStudio.selectedSkills = state.promptStudio.selectedSkills.filter(function (x) { return x !== b.dataset.rmSkill; });
        await syncCompose(true);
        render();
      };
    });
    document.getElementById("psFormSelect")?.addEventListener("change", async function (e) { state.promptStudio.selectedFormId = e.target.value; await syncCompose(true); });
    document.getElementById("psReaProfileSelect")?.addEventListener("change", async function (e) { state.promptStudio.selectedReaProfileId = e.target.value; await syncCompose(true); render(); });
    document.getElementById("psConstraintsInput")?.addEventListener("input", async function (e) { state.promptStudio.customConstraints = e.target.value; await syncCompose(false); });
    document.getElementById("psHookToggle")?.addEventListener("change", async function (e) { state.promptStudio.injectViaHook = e.target.checked; await syncCompose(true); });
    document.getElementById("savePromptBtn")?.addEventListener("click", async function () {
      await syncCompose(true);
      var msg = document.getElementById("psStatusMsg");
      if (msg) msg.textContent = "Đã lưu cấu hình Prompt Studio.";
    });
    document.getElementById("insertChatPromptBtn")?.addEventListener("click", async function () {
      var res = await syncCompose(true);
      var msg = document.getElementById("psStatusMsg");
      var ins = await api("./api/chat/insert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: res.prompt || "" })
      });
      if (ins.ok) {
        if (msg) msg.textContent = "✓ Đã chèn Prompt trực tiếp vào ô chat Antigravity.";
      } else {
        try { await navigator.clipboard.writeText(res.prompt || ""); } catch {}
        if (msg) msg.textContent = "Đã sao chép Prompt vào Clipboard (bật CDP để chèn trực tiếp vào ô chat).";
      }
    });
    document.getElementById("copyPromptBtn")?.addEventListener("click", async function () {
      var res = await syncCompose(true);
      try { await navigator.clipboard.writeText(res.prompt || ""); } catch {}
      var msg = document.getElementById("psStatusMsg");
      if (msg) msg.textContent = "Đã sao chép Prompt tổng hợp vào Clipboard.";
    });
    document.getElementById("clearPromptBtn")?.addEventListener("click", async function () {
      state.promptStudio = { selectedSkills: [], selectedFormId: "", selectedReaProfileId: "mobile-android", selectedReaTools: [], customConstraints: "", injectViaHook: false, lastComposedPrompt: "" };
      await syncCompose(true);
      render();
    });
    document.getElementById("skillSearchInput")?.addEventListener("input", async function (e) {
      skillQuery = e.target.value;
      catalogSkills = await api("./api/catalog/skills?q=" + encodeURIComponent(skillQuery) + "&limit=60");
      render();
    });
    container.querySelectorAll("[data-toggle-skill]").forEach(function (b) {
      b.onclick = async function () {
        var id = b.dataset.toggleSkill;
        var list = state.promptStudio.selectedSkills;
        state.promptStudio.selectedSkills = list.includes(id) ? list.filter(function (x) { return x !== id; }) : list.concat([id]);
        await syncCompose(true);
        render();
      };
    });
    container.querySelectorAll("[data-form-cat]").forEach(function (b) { b.onclick = function () { formCategoryFilter = b.dataset.formCat; render(); }; });
    container.querySelectorAll("[data-pick-form]").forEach(function (b) {
      b.onclick = async function () { state.promptStudio.selectedFormId = b.dataset.pickForm; activeSkillTab = "main"; await syncCompose(true); render(); };
    });
    document.getElementById("reaToolSearch")?.addEventListener("input", function (e) { reaToolQuery = e.target.value; render(); });
    container.querySelectorAll("[data-rea-cat]").forEach(function (b) { b.onclick = function () { reaProfileFilter = b.dataset.reaCat; render(); }; });
    container.querySelectorAll("[data-toggle-rea]").forEach(function (b) {
      b.onclick = async function () {
        var name = b.dataset.toggleRea;
        var list = state.promptStudio.selectedReaTools;
        state.promptStudio.selectedReaTools = list.includes(name) ? list.filter(function (x) { return x !== name; }) : list.concat([name]);
        await syncCompose(true);
        render();
      };
    });
  }

  function renderI18nView(container) {
    var customEntries = Object.entries(state.i18n?.customTerms || {});
    var defaultCount = Object.keys(catalogGlossary.defaults || {}).length;
    container.innerHTML =
      '<div class="section-header"><div><h2>Nội dung &amp; Việt hóa</h2><span class="muted">Từ điển mặc định (' + defaultCount + ' mục) • Bỏ qua Code Editor</span></div>' +
      '<button type="button" class="btn" id="toggleI18nBtn">' + (state.i18n?.enabled ? "Đang bật Việt hóa (Tắt)" : "Bật Việt hóa giao diện") + "</button></div>" +
      '<div class="card controls-grid">' +
        '<label class="field"><span>Cụm từ tiếng Anh gốc</span><input type="text" id="i18nKeyInput" placeholder="VD: Restart to Update" /></label>' +
        '<label class="field"><span>Bản dịch tiếng Việt</span><input type="text" id="i18nValInput" placeholder="VD: Khởi động lại để cập nhật" /></label>' +
        '<div style="display:flex;align-items:flex-end;"><button type="button" class="btn" id="addI18nTermBtn">+ Thêm từ điển</button></div>' +
      "</div>" +
      '<div class="card"><strong>Từ điển tùy chỉnh (' + customEntries.length + ")</strong>" +
      (customEntries.length === 0 ? '<small class="muted">Chưa có thuật ngữ tùy chỉnh nào.</small>' : "") +
      '<div class="chip-row">' +
      customEntries.map(function (entry) { return '<span class="chip">' + escapeHtml(entry[0]) + " → " + escapeHtml(entry[1]) + ' <button type="button" data-del-i18n="' + escapeHtml(entry[0]) + '">×</button></span>'; }).join("") +
      "</div></div>";

    document.getElementById("toggleI18nBtn").onclick = async function () {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ i18n: { enabled: !state.i18n?.enabled } }) });
      await refresh();
    };
    document.getElementById("addI18nTermBtn").onclick = async function () {
      var k = document.getElementById("i18nKeyInput").value.trim();
      var v = document.getElementById("i18nValInput").value.trim();
      if (!k || !v) return;
      var next = Object.assign({}, state.i18n?.customTerms || {});
      next[k] = v;
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ i18n: { customTerms: next } }) });
      await refresh();
    };
    container.querySelectorAll("[data-del-i18n]").forEach(function (b) {
      b.onclick = async function () {
        var next = Object.assign({}, state.i18n?.customTerms || {});
        delete next[b.dataset.delI18n];
        await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ i18n: { customTerms: next } }) });
        await refresh();
      };
    });
  }

  function renderPluginsView(container) {
    container.innerHTML =
      '<div class="section-header"><div><h2>Plug-ins mở rộng &amp; Phát hiện Xung đột</h2><span class="muted">Quét ' + catalogPlugins.total + " plugins • " + catalogPlugins.conflicts.length + " cảnh báo</span></div>" +
      '<button type="button" class="btn" id="rescanPluginsBtn">Quét lại Plugins</button></div>' +
      catalogPlugins.conflicts.map(function (c) {
        return '<div class="conflict-banner ' + (c.severity === "error" ? "error" : "") + '"><strong>[' + escapeHtml(c.type) + "]</strong> " + escapeHtml(c.detail) + "</div>";
      }).join("") +
      '<div class="card-grid">' +
      catalogPlugins.plugins.map(function (p) {
        return '<div class="card"><strong>' + escapeHtml(p.displayName) + '</strong><small class="muted">dir: <code>' + escapeHtml(p.dir) + "</code> • v" + escapeHtml(p.version) + '</small><small class="muted">' + escapeHtml(p.description || "Không có mô tả") + '</small><div class="chip-row">' +
          (p.hasSkills ? '<span class="tag">Skills</span>' : "") +
          (p.hasHooks ? '<span class="tag">Hooks</span>' : "") +
          (p.hasSidecars ? '<span class="tag">Sidecar</span>' : "") +
          (p.mcpServers.length ? '<span class="tag">MCP: ' + p.mcpServers.length + "</span>" : "") +
          '</div><small class="muted">' + escapeHtml(p.customizationLink) + "</small></div>";
      }).join("") + "</div>";

    document.getElementById("rescanPluginsBtn").onclick = async function () {
      catalogPlugins = await api("./api/catalog/plugins");
      render();
    };
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
    return (n / (1024 * 1024)).toFixed(2) + " MB";
  }

  async function renderProfileEnvView(container) {
    if (!sysEnv) {
      container.innerHTML = '<div class="card"><span class="muted">Đang tải thông tin môi trường...</span></div>';
      sysEnv = await api("./api/system/environment");
      if (activeView !== "profile-env") return;
    }
    var e = sysEnv;
    container.innerHTML =
      '<div class="section-header"><div><h2>Hồ sơ &amp; Môi trường</h2><span class="muted">Thông tin cấu hình cục bộ — Không đọc cookie hay token Google</span></div><button type="button" class="btn-ghost" id="refreshEnvBtn">Làm mới</button></div>' +
      '<div class="card-grid">' +
        '<div class="card"><span class="muted">Antigravity Desktop</span><strong>v' + escapeHtml(e.antigravityVersion) + '</strong><small class="muted mono">' + escapeHtml(e.antigravityInstallDir) + "</small></div>" +
        '<div class="card"><span class="muted">Runtime &amp; Hệ điều hành</span><strong>Node ' + escapeHtml(e.nodeVersion) + '</strong><small class="muted">' + escapeHtml(e.platform) + " • " + escapeHtml(e.arch) + "</small></div>" +
        '<div class="card"><span class="muted">Sidecar Loopback</span><strong>127.0.0.1:' + e.sidecarPort + '</strong><small class="muted">Uptime: ' + e.uptimeSec + "s</small></div>" +
      "</div>" +
      '<div class="card"><strong>Đường dẫn Cục bộ</strong><div class="kv-grid">' +
        '<div class="kv-row"><span class="muted">Workspace hiện tại</span><span class="mono">' + escapeHtml(e.workspaceDir) + "</span></div>" +
        '<div class="kv-row"><span class="muted">Thư mục Dữ liệu Studio</span><span class="mono">' + escapeHtml(e.dataDir) + "</span></div>" +
        '<div class="kv-row"><span class="muted">Thư mục Plugins</span><span class="mono">' + escapeHtml(e.pluginsDir) + "</span></div>" +
        '<div class="kv-row"><span class="muted">Thư mục Skills</span><span class="mono">' + escapeHtml(e.skillsDir) + "</span></div>" +
      "</div></div>";
    document.getElementById("refreshEnvBtn").onclick = async function () {
      sysEnv = await api("./api/system/environment");
      void renderProfileEnvView(container);
    };
  }

  async function renderHealthView(container) {
    if (!sysHealth) {
      container.innerHTML = '<div class="card"><span class="muted">Đang đo sức khỏe hệ thống...</span></div>';
      sysHealth = await api("./api/system/health");
      if (activeView !== "health") return;
    }
    var h = sysHealth;
    container.innerHTML =
      '<div class="section-header"><div><h2>Sức khỏe &amp; Tối ưu</h2><span class="muted">Giám sát RAM Sidecar, dung lượng cache và GPU Saver</span></div><button type="button" class="btn-ghost" id="refreshHealthBtn">Đo lại</button></div>' +
      '<div class="card-grid">' +
        '<div class="card"><span class="muted">RAM tiến trình (RSS)</span><strong style="font-size:20px">' + h.rssMB + ' MB</strong><small class="muted">Heap: ' + h.heapUsedMB + " / " + h.heapTotalMB + " MB</small></div>" +
        '<div class="card"><span class="muted">Kho Media cục bộ</span><strong style="font-size:20px">' + formatBytes(h.mediaBytes) + '</strong><small class="muted">' + h.mediaFiles + " tệp • Uptime " + h.uptimeSec + "s</small></div>" +
        '<div class="card"><span class="muted">Bản sao lưu &amp; Tệp tạm</span><strong style="font-size:20px">' + formatBytes(h.backupBytes) + '</strong><small class="muted">' + h.tmpFiles + " tệp .tmp</small></div>" +
      "</div>" +
      '<div class="card"><div class="section-header"><div><strong>Chế độ Tiết kiệm GPU</strong><div class="muted">Chuyển bề mặt về Pure Solid, giảm mật độ hạt FX.</div></div><button type="button" class="btn" id="toggleGpuSaverBtn">' + (h.gpuSaverMode ? "Đang bật (Tắt)" : "Bật Tiết kiệm GPU") + "</button></div></div>" +
      '<div class="card"><div class="section-header"><div><strong>Dọn Cache An toàn</strong><div class="muted">Chỉ xóa tệp .tmp và tệp mồ côi trong user_media/.</div></div><button type="button" class="btn-ghost" id="purgeCacheBtn">Dọn cache ngay</button></div><div id="healthActionMsg" class="muted"></div></div>';

    document.getElementById("refreshHealthBtn").onclick = async function () {
      sysHealth = await api("./api/system/health");
      void renderHealthView(container);
    };
    document.getElementById("toggleGpuSaverBtn").onclick = async function () {
      await api("./api/system/gpu-saver", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !h.gpuSaverMode }) });
      sysHealth = await api("./api/system/health");
      await refresh();
    };
    document.getElementById("purgeCacheBtn").onclick = async function () {
      var res = await api("./api/system/purge-cache", { method: "POST" });
      sysHealth = await api("./api/system/health");
      await renderHealthView(container);
      var msg = document.getElementById("healthActionMsg");
      if (msg) msg.textContent = "Đã dọn " + res.removedTmp + " tệp tạm và " + res.removedOrphans + " tệp mồ côi.";
    };
  }

  async function renderSystemView(container) {
    if (!sysDiag) {
      container.innerHTML = '<div class="card"><span class="muted">Đang kiểm tra công cụ trên máy...</span></div>';
      sysDiag = await api("./api/system/diagnostics");
      if (activeView !== "system") return;
    }
    var d = sysDiag;
    var folderButtons = [
      ["data", "Dữ liệu Studio"],
      ["media", "Kho Media"],
      ["backups", "Thư mục Backup"],
      ["workspace", "Workspace"],
      ["plugins", "Plugins"],
      ["skills", "Skills"]
    ];
    container.innerHTML =
      '<div class="section-header"><div><h2>Quản trị Máy tính</h2><span class="muted">Cổng Sidecar: ' + d.sidecarPort + " • CDP: " + (cdpStatus.connected ? "Đã kết nối" : "Chưa bật") + '</span></div><button type="button" class="btn-ghost" id="reprobeRuntimesBtn">Kiểm tra lại</button></div>' +
      '<div class="card-grid">' +
      d.runtimes.map(function (r) {
        return '<div class="card"><div class="section-header"><strong>' + escapeHtml(r.label) + '</strong><span class="' + (r.ok ? "status-ok" : "status-bad") + '">' + (r.ok ? "✓ Sẵn sàng" : "✗ Không thấy") + '</span></div><small class="muted mono">' + escapeHtml(r.version || "Chưa cài") + "</small></div>";
      }).join("") +
      "</div>" +
      '<div class="card"><strong>Mở nhanh Thư mục trên Windows Explorer</strong><div class="pill-row">' +
      folderButtons.map(function (item) { return '<button type="button" class="btn-ghost" data-open-folder="' + item[0] + '">' + escapeHtml(item[1]) + "</button>"; }).join("") +
      '</div><div id="openFolderMsg" class="muted"></div></div>';

    document.getElementById("reprobeRuntimesBtn").onclick = async function () {
      sysDiag = await api("./api/system/diagnostics?refresh=1");
      void renderSystemView(container);
    };
    container.querySelectorAll("[data-open-folder]").forEach(function (b) {
      b.onclick = async function () {
        var res = await api("./api/system/open-folder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: b.dataset.openFolder }) });
        var msg = document.getElementById("openFolderMsg");
        if (msg) msg.textContent = res.target ? ("Thư mục: " + res.target) : "Không mở được thư mục.";
      };
    });
  }

  async function renderBackupView(container) {
    if (!backupList) {
      container.innerHTML = '<div class="card"><span class="muted">Đang tải danh sách bản sao lưu...</span></div>';
      backupList = (await api("./api/backup/list")).snapshots || [];
      if (activeView !== "backup") return;
    }
    container.innerHTML =
      '<div class="section-header"><div><h2>Bảo mật &amp; Sao lưu (SHA-256)</h2><span class="muted">Lưu tối đa 10 snapshot atomic • Tự loại bỏ mã PIN hash</span></div>' +
      '<div class="pill-row"><button type="button" class="btn" id="createSnapshotBtn">+ Tạo snapshot</button><button type="button" class="btn-ghost" id="exportBackupBtn">Xuất JSON</button>' +
      '<label class="btn-ghost" style="cursor:pointer;">Nhập JSON<input type="file" id="importBackupInput" accept=".json" style="display:none" /></label>' +
      '<button type="button" class="btn-ghost" id="factoryResetBtn">Khôi phục mặc định</button></div></div>' +
      '<div id="backupStatusMsg" class="muted"></div><div class="card-grid">' +
      (backupList.length === 0 ? '<div class="card"><span class="muted">Chưa có snapshot sao lưu nào.</span></div>' : "") +
      backupList.map(function (s) {
        return '<div class="card"><div class="section-header"><strong class="mono">' + escapeHtml(s.id) + '</strong><span class="' + (s.valid ? "status-ok" : "status-bad") + '">' + (s.valid ? "✓ SHA-256 OK" : "✗ Lỗi") + '</span></div>' +
          '<small class="muted">' + escapeHtml(s.createdAt) + " • " + formatBytes(s.sizeBytes) + '</small><small class="muted mono">sha256: ' + escapeHtml(s.sha256.slice(0, 16)) + '...</small>' +
          '<div class="pill-row"><button type="button" class="btn" data-restore-snap="' + escapeHtml(s.id) + '">Khôi phục</button><button type="button" class="btn-ghost" data-del-snap="' + escapeHtml(s.id) + '">Xóa</button></div></div>';
      }).join("") + "</div>";

    document.getElementById("createSnapshotBtn").onclick = async function () {
      await api("./api/backup/create", { method: "POST" });
      backupList = (await api("./api/backup/list")).snapshots || [];
      void renderBackupView(container);
    };
    document.getElementById("exportBackupBtn").onclick = async function () {
      var bundle = await api("./api/backup/export");
      var blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "anticustom-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    };
    document.getElementById("importBackupInput").onchange = async function (e) {
      var file = e.target.files?.[0];
      if (!file) return;
      try {
        var bundle = JSON.parse(await file.text());
        var res = await api("./api/backup/restore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bundle: bundle }) });
        if (res.error) { document.getElementById("backupStatusMsg").textContent = "Lỗi: " + res.error; return; }
        backupList = (await api("./api/backup/list")).snapshots || [];
        await refresh();
      } catch (err) {
        document.getElementById("backupStatusMsg").textContent = "File JSON không hợp lệ: " + err.message;
      }
    };
    document.getElementById("factoryResetBtn").onclick = async function () {
      await api("./api/config/reset", { method: "POST" });
      await refresh();
    };
    container.querySelectorAll("[data-restore-snap]").forEach(function (b) {
      b.onclick = async function () {
        await api("./api/backup/restore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: b.dataset.restoreSnap }) });
        backupList = (await api("./api/backup/list")).snapshots || [];
        await refresh();
      };
    });
    container.querySelectorAll("[data-del-snap]").forEach(function (b) {
      b.onclick = async function () {
        await api("./api/backup/" + encodeURIComponent(b.dataset.delSnap), { method: "DELETE" });
        backupList = (await api("./api/backup/list")).snapshots || [];
        void renderBackupView(container);
      };
    });
  }

  function syncNavActiveStates() {
    document.querySelectorAll(".nav-item").forEach(function (n) {
      n.classList.toggle("active", n.dataset.view === activeView);
    });
    document.querySelectorAll(".mobile-tab").forEach(function (n) {
      n.classList.toggle("active", n.dataset.view === activeView);
    });
  }

  function render() {
    stopLockTimers();
    applyStudioPreviewVariables();
    syncNavActiveStates();
    renderCdpBanner();

    var container = document.getElementById("viewContainer");
    var profile = (state.profiles && state.profiles[state.activeProfileId]) || DEFAULT_FALLBACK_STATE.profiles.U1;
    var badgeEl = document.getElementById("activeProfileBadge");
    if (badgeEl) badgeEl.textContent = "Hồ sơ: " + (state.activeProfileId || "U1");
    var titleEl = document.getElementById("brandTitle");
    if (titleEl) titleEl.textContent = profile.studioTitle || "AntiCustom Studio";

    var cdpBadge = document.getElementById("cdpBadge");
    if (cdpBadge) {
      cdpBadge.textContent = cdpStatus.connected ? "CDP Đã kết nối" : "Chế độ Aux Pane";
      cdpBadge.classList.toggle("ok", Boolean(cdpStatus.connected));
    }

    if (telemetry && telemetry.compact) {
      var c = telemetry.compact;
      var mini = document.getElementById("liveTokenMini");
      if (mini) mini.textContent = c.poolLabel + " · " + c.speedLabel + " · " + c.cacheLabel + " · " + c.contextLabel;
    }

    if (activeView === "themes") return renderThemesView(container);
    if (activeView === "overview") return renderOverviewTelemetryView(container);
    if (activeView === "profile-env") return void renderProfileEnvView(container);
    if (activeView === "health") return void renderHealthView(container);
    if (activeView === "system") return void renderSystemView(container);
    if (activeView === "backup") return void renderBackupView(container);
    if (activeView === "media") return renderMediaView(container);
    if (activeView === "lockscreen") return renderLockScreenView(container);
    if (activeView === "audio") return renderAudioView(container);
    if (activeView === "skill-rea") return renderSkillReaView(container);
    if (activeView === "i18n") return renderI18nView(container);
    if (activeView === "plugins") return renderPluginsView(container);
    if (activeView === "profiles") return renderProfilesView(container);

    container.innerHTML = '<div class="card"><span class="muted">Không tìm thấy phân hệ.</span></div>';
  }

  async function refresh() {
    try {
      var health = await api("./api/health");
      sessionToken = health.sessionToken || "";
      cdpStatus = health.cdpStatus || { connected: Boolean(health.cdpConnected), state: health.cdpConnected ? "ok" : "missing", attachedCount: 0 };

      var settled = await Promise.allSettled([
        api("./api/config"),
        api("./api/media/list"),
        api("./api/telemetry/summary"),
        api("./api/catalog/skills?q=" + encodeURIComponent(skillQuery) + "&limit=60"),
        api("./api/catalog/forms"),
        api("./api/catalog/rea"),
        api("./api/catalog/plugins"),
        api("./api/i18n/glossary")
      ]);

      if (settled[0].status === "fulfilled" && settled[0].value && settled[0].value.themes) {
        state = settled[0].value;
      }
      if (settled[1].status === "fulfilled") mediaItems = settled[1].value.items || [];
      if (settled[2].status === "fulfilled") telemetry = settled[2].value;
      if (settled[3].status === "fulfilled") catalogSkills = settled[3].value;
      if (settled[4].status === "fulfilled") catalogForms = settled[4].value;
      if (settled[5].status === "fulfilled") catalogRea = settled[5].value;
      if (settled[6].status === "fulfilled") catalogPlugins = settled[6].value;
      if (settled[7].status === "fulfilled") catalogGlossary = settled[7].value;

      showErrorBanner("");
    } catch (err) {
      showErrorBanner("Không thể kết nối Sidecar Studio: " + (err && err.message ? err.message : String(err)));
    }
    render();
  }

  function selectView(viewId) {
    activeView = viewId;
    var sidebar = document.getElementById("studioSidebar");
    if (sidebar) sidebar.classList.remove("open");
    render();
  }

  document.querySelectorAll(".nav-item, .mobile-tab").forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectView(btn.dataset.view);
    });
  });

  var menuBtn = document.getElementById("mobileMenuBtn");
  if (menuBtn) {
    menuBtn.addEventListener("click", function () {
      var sidebar = document.getElementById("studioSidebar");
      if (sidebar) sidebar.classList.toggle("open");
    });
  }

  window.addEventListener("error", function (ev) {
    showErrorBanner("Lỗi giao diện: " + (ev.message || "Unknown error"));
  });
  window.addEventListener("unhandledrejection", function (ev) {
    var msg = ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason || "Promise rejected");
    showErrorBanner("Lỗi xử lý: " + msg);
  });

  window.addEventListener("message", function (ev) {
    if (ev.data && ev.data.type === "theme-change") {
      setTimeout(applyStudioPreviewVariables, 10);
    }
  });

  render();
  void refresh();

  if (window.location.protocol === "http:" || window.location.protocol === "https:") {
    try {
      var events = new EventSource(withToken("./api/events"));
      events.addEventListener("config:updated", function () { void refresh(); });
      events.addEventListener("media:updated", function () { void refresh(); });
    } catch {
      // Ignore EventSource errors under restricted frames
    }
  }

  function updateLiveTelemetryChrome() {
    if (telemetry) {
      var c = buildCompactLabels(telemetry);
      var mini = document.getElementById("liveTokenMini");
      if (mini) mini.textContent = c.poolLabel + " · " + c.speedLabel + " · " + c.cacheLabel + " · " + c.contextLabel;
      var strip = document.getElementById("previewTokenStrip");
      if (strip) {
        strip.innerHTML =
          "<span>" + escapeHtml(c.poolLabel) + "</span>" +
          '<span class="agy-token-sep">·</span>' +
          "<span>" + escapeHtml(c.speedLabel) + "</span>" +
          '<span class="agy-token-sep">·</span>' +
          "<span>" + escapeHtml(c.cacheLabel) + "</span>" +
          '<span class="agy-token-sep">·</span>' +
          '<span class="agy-radial-ctx">' + buildRadialContextSvg(c.ctxPct) + "<span>" + escapeHtml(c.contextLabel) + "</span></span>";
      }
    }
    var cdpBadge = document.getElementById("cdpBadge");
    if (cdpBadge) {
      cdpBadge.textContent = cdpStatus.connected ? "CDP Đã kết nối" : "Chế độ Aux Pane";
      cdpBadge.classList.toggle("ok", Boolean(cdpStatus.connected));
    }
  }

  setInterval(async function () {
    try {
      var settled = await Promise.allSettled([
        api("./api/telemetry/summary"),
        api("./api/cdp/status")
      ]);
      if (settled[0].status === "fulfilled") telemetry = settled[0].value;
      if (settled[1].status === "fulfilled") cdpStatus = settled[1].value;
      updateLiveTelemetryChrome();
      var tag = document.activeElement ? document.activeElement.tagName : "";
      if (activeView === "overview" && tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") {
        renderOverviewTelemetryView(document.getElementById("viewContainer"));
      }
    } catch {
      // Ignore transient poll errors
    }
  }, 4000);
})();
