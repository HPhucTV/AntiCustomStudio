let sessionToken = "";
let state = null;
let mediaItems = [];
let telemetry = null;
let activeView = "themes";
let activeLockSubTab = 1;
let activeSkillTab = "main";
let skillQuery = "";
let formCategoryFilter = "";
let reaProfileFilter = "";
let reaToolQuery = "";
let catalogSkills = { total: 0, items: [] };
let catalogForms = { total: 70, categories: [], presets: [], items: [] };
let catalogRea = { total: 0, profiles: [], tools: [] };
let catalogPlugins = { total: 0, plugins: [], conflicts: [] };
let catalogGlossary = { enabled: false, defaults: {}, customTerms: {}, merged: {} };
let sysEnv = null;
let sysDiag = null;
let sysHealth = null;
let backupList = null;
let liveComposedPrompt = "";
let lockCleanup = null;

function stopLockTimers() {
  if (lockCleanup) {
    lockCleanup();
    lockCleanup = null;
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildRadialContextSvg(pct) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 6;
  const c = 2 * Math.PI * r;
  const dash = ((clamped / 100) * c).toFixed(2);
  const strokeColor = clamped >= 85 ? "#f87171" : clamped >= 65 ? "#fbbf24" : "#cbd5e1";
  return `<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="${r}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
    <circle cx="8" cy="8" r="${r}" fill="none" stroke="${strokeColor}" stroke-width="2"
      stroke-dasharray="${dash} ${c.toFixed(2)}" transform="rotate(-90 8 8)"/>
  </svg>`;
}

async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  const res = await fetch(url, { ...options, headers });
  return res.json();
}

function applyStudioPreviewVariables() {
  const t = state.themes.find((item) => item.id === state.theme.id) || state.themes[0];
  const root = document.documentElement;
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
  root.style.setProperty("--acs-aurora-intensity", String(state.theme.auroraIntensity ?? 0.9));
  root.style.setProperty("--acs-code-dust-opacity", String(state.theme.codeDustOpacity ?? 0.045));
  const blurVal = state.theme.surfaceMode === "pure-solid" ? 0 : (state.theme.blurPx ?? 16);
  root.style.setProperty("--acs-blur", `${blurVal}px`);
}

function renderAntigravityMockPreview() {
  const activeMedia = mediaItems.find((m) => m.id === state.media.activeId);
  const compact = telemetry?.compact || {
    poolLabel: "5h 100%",
    speedLabel: "— tok/s",
    cacheLabel: "Cache 0.0%",
    contextLabel: "0%"
  };
  const ctxPct = telemetry?.context?.fillPct ?? 0;
  const modelLabel = escapeHtml(telemetry?.context?.modelLabel || "Gemini 4 Neon");
  const greeting = escapeHtml(state.profiles[state.activeProfileId]?.greeting || "Chào mừng chủ nhân về nhà");

  const mediaLayer = activeMedia
    ? activeMedia.kind === "video"
      ? `<video class="agy-preview-video" src="./media/user/${encodeURIComponent(activeMedia.filename)}" autoplay loop muted playsinline></video>`
      : `<img class="agy-preview-video" src="./media/user/${encodeURIComponent(activeMedia.filename)}" alt="" />`
    : "";

  return `
    <div class="agy-preview-frame">
      ${mediaLayer}
      <div class="agy-preview-codedust"></div>
      <div class="agy-preview-aurora"></div>
      <div class="agy-mock-titlebar">
        <span>Antigravity &nbsp; Workspace &nbsp; View &nbsp; Window</span>
        <span class="agy-mock-pill-blue">${escapeHtml(state.profiles[state.activeProfileId]?.studioTitle || "AntiCustom Studio")}</span>
      </div>
      <div class="agy-mock-body">
        <div class="agy-mock-sidebar">
          <div class="active-proj">+ New Conversation</div>
          <div>Automations</div>
          <div>Plugins</div>
          <div style="margin-top:6px;font-size:10px;opacity:.7">Projects</div>
          <div class="active-proj">Anti Custom</div>
          <div>Prism Aurora UI</div>
        </div>
        <div class="agy-mock-chat">
          <div class="agy-user-bubble">${greeting}</div>
          <div class="agy-composer-pill">
            <div class="agy-composer-placeholder">How can I help you today?</div>
            <div class="agy-composer-toolbar">
              <div class="agy-toolbar-left">
                <span class="agy-circle-btn">+</span>
                <span class="agy-model-pill">✦ ${modelLabel} ▾</span>
                <span class="agy-token-strip" id="previewTokenStrip">
                  <span>${escapeHtml(compact.poolLabel)}</span>
                  <span class="agy-token-sep">·</span>
                  <span>${escapeHtml(compact.speedLabel)}</span>
                  <span class="agy-token-sep">·</span>
                  <span>${escapeHtml(compact.cacheLabel)}</span>
                  <span class="agy-token-sep">·</span>
                  <span class="agy-radial-ctx">${buildRadialContextSvg(ctxPct)}<span>${escapeHtml(compact.contextLabel)}</span></span>
                </span>
              </div>
              <span class="agy-prism-action"><span class="agy-prism-inner"><span class="agy-prism-stop"></span></span></span>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

function renderThemesView(container) {
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Chủ đề & Màu sắc</h2>
        <span class="muted">Giao diện mặc định: Prism Aurora · Nebula Glass + Kính mờ 60fps</span>
      </div>
      <button class="btn-ghost" id="resetThemeBtn">Khôi phục mặc định</button>
    </div>
    ${renderAntigravityMockPreview()}
    <div class="card">
      <strong>Chế độ bề mặt (Surface Mode)</strong>
      <div class="pill-row">
        ${state.surfaces.map((s) => `
          <button class="pill-btn ${state.theme.surfaceMode === s.id ? "active" : ""}" data-surface="${s.id}">${escapeHtml(s.name)}</button>
        `).join("")}
      </div>
    </div>
    <div class="card-grid">
      ${state.themes.map((t) => `
        <div class="card ${state.theme.id === t.id ? "selected" : ""}">
          <div class="swatch-row">
            <span class="swatch" style="background:${t.bg}"></span>
            <span class="swatch" style="background:${t.accent}"></span>
            <span class="swatch" style="background:${t.auroraRight}"></span>
            <strong>${escapeHtml(t.name)}</strong>
          </div>
          <small class="muted">${t.mode.toUpperCase()} • Accent ${escapeHtml(t.accent)}</small>
          <button class="btn" data-theme="${t.id}">${state.theme.id === t.id ? "Đang áp dụng" : "Áp dụng"}</button>
        </div>
      `).join("")}
    </div>
    <div class="card controls-grid">
      <label class="field">
        <span>Bộ Font chữ (8 packs)</span>
        <select id="fontSelect">
          ${state.fonts.map((f) => `<option value="${f.id}" ${state.theme.fontId === f.id ? "selected" : ""}>${escapeHtml(f.name)}</option>`).join("")}
        </select>
      </label>
      <label class="field">
        <span>Độ nhòe kính Blur (${state.theme.blurPx ?? 16}px)</span>
        <input type="range" id="blurRange" min="0" max="24" step="1" value="${state.theme.blurPx ?? 16}" />
      </label>
      <label class="field">
        <span>Cường độ Aurora Glow (${Math.round((state.theme.auroraIntensity ?? 0.9) * 100)}%)</span>
        <input type="range" id="auroraRange" min="0" max="1.5" step="0.05" value="${state.theme.auroraIntensity ?? 0.9}" />
      </label>
      <label class="field">
        <span>Code Dust nền (${Math.round((state.theme.codeDustOpacity ?? 0.045) * 1000) / 10}%)</span>
        <input type="range" id="dustRange" min="0" max="0.12" step="0.005" value="${state.theme.codeDustOpacity ?? 0.045}" />
      </label>
    </div>`;

  container.querySelectorAll("[data-theme]").forEach((btn) => {
    btn.onclick = async () => {
      await api("./api/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: { id: btn.dataset.theme } })
      });
      await refresh();
    };
  });
  container.querySelectorAll("[data-surface]").forEach((btn) => {
    btn.onclick = async () => {
      await api("./api/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: { surfaceMode: btn.dataset.surface } })
      });
      await refresh();
    };
  });
  document.getElementById("fontSelect").onchange = async (e) => {
    await api("./api/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: { fontId: e.target.value } })
    });
    await refresh();
  };
  document.getElementById("blurRange").onchange = async (e) => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { blurPx: Number(e.target.value) } }) });
    await refresh();
  };
  document.getElementById("auroraRange").onchange = async (e) => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { auroraIntensity: Number(e.target.value) } }) });
    await refresh();
  };
  document.getElementById("dustRange").onchange = async (e) => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: { codeDustOpacity: Number(e.target.value) } }) });
    await refresh();
  };
  document.getElementById("resetThemeBtn").onclick = async () => {
    await api("./api/config/reset", { method: "POST" });
    await refresh();
  };
}

function renderOverviewTelemetryView(container) {
  const t = telemetry;
  const w = t?.window5h || { remainingPct: 100, usedTokens: 0, limitTokens: 2000000, resetInMinutes: 300, emaTokensPerHour: 0, status: "healthy" };
  const pool = state.tokenPool;

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Tổng quan & Pool Token 5h Cá nhân</h2>
        <span class="muted">Đọc chỉ đọc từ transcript.jsonl cục bộ (Quét ${t?.scannedFiles ?? 0} phiên gần nhất)</span>
      </div>
      <button class="btn" id="refreshTelemetryBtn">Làm mới Telemetry</button>
    </div>
    ${renderAntigravityMockPreview()}
    <div class="card-grid">
      <div class="card">
        <span class="muted">Pool Token 5h còn lại</span>
        <strong style="font-size:22px">${w.remainingPct}%</strong>
        <div class="progress-track"><div class="progress-fill" style="width:${w.remainingPct}%"></div></div>
        <small class="muted">${w.usedTokens.toLocaleString("en-US")} / ${w.limitTokens.toLocaleString("en-US")} • Hồi sau ~${w.resetInMinutes}p</small>
      </div>
      <div class="card">
        <span class="muted">Tốc độ Decode thuần</span>
        <strong style="font-size:22px">${escapeHtml(t?.compact?.speedLabel || "— tok/s")}</strong>
        <small class="muted">${t?.decodeSpeed?.validSamples ?? 0} mẫu hợp lệ (lọc nhiễu & TTFT)</small>
      </div>
      <div class="card">
        <span class="muted">Tỉ lệ Cache Hit</span>
        <strong style="font-size:22px">${t?.cache?.hitPct ?? 0}%</strong>
        <small class="muted">${(t?.cache?.cacheReadTokens ?? 0).toLocaleString("en-US")} cached tokens</small>
      </div>
      <div class="card">
        <span class="muted">Context Window (${escapeHtml(t?.context?.modelLabel || "Model")})</span>
        <strong style="font-size:22px">${t?.context?.fillPct ?? 0}%</strong>
        <small class="muted">${(t?.context?.usedTokens ?? 0).toLocaleString("en-US")} / ${(t?.context?.limitTokens ?? 1000000).toLocaleString("en-US")}</small>
      </div>
    </div>

    <div class="card controls-grid">
      <label class="field">
        <span>Hạn mức Pool 5h tự đặt (tokens)</span>
        <input type="number" id="limit5hInput" min="10000" step="50000" value="${pool.limit5hTokens}" />
      </label>
      <label class="field">
        <span>Trọng số Cache Read (0 – 1)</span>
        <input type="number" id="cacheWeightInput" min="0" max="1" step="0.05" value="${pool.cacheReadWeight}" />
      </label>
      <label class="field">
        <span>Ngưỡng cảnh báo còn lại (%)</span>
        <input type="number" id="warnPctInput" min="1" max="90" value="${pool.warnRemainingPct}" />
      </label>
      <label class="field">
        <span>Phanh mềm PreInvocation Hook</span>
        <select id="softGateSelect">
          <option value="off" ${!pool.softGateEnabled ? "selected" : ""}>Tắt (Chỉ hiển thị số liệu)</option>
          <option value="warn" ${pool.softGateEnabled && pool.softGateMode === "warn" ? "selected" : ""}>Nhắc dùng /compact khi chạm ngưỡng</option>
          <option value="block" ${pool.softGateEnabled && pool.softGateMode === "block" ? "selected" : ""}>Nhắc + Chặn khi Pool về 0%</option>
        </select>
      </label>
      <div style="display:flex;align-items:flex-end;">
        <button class="btn" id="savePoolBtn">Lưu cấu hình Pool</button>
      </div>
    </div>`;

  document.getElementById("refreshTelemetryBtn").onclick = refresh;
  document.getElementById("savePoolBtn").onclick = async () => {
    const gate = document.getElementById("softGateSelect").value;
    await api("./api/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tokenPool: {
          limit5hTokens: Number(document.getElementById("limit5hInput").value),
          cacheReadWeight: Number(document.getElementById("cacheWeightInput").value),
          warnRemainingPct: Number(document.getElementById("warnPctInput").value),
          softGateEnabled: gate !== "off",
          softGateMode: gate === "block" ? "block" : "warn"
        }
      })
    });
    await refresh();
  };
}

function renderMediaView(container) {
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Ảnh nền & Video MP4</h2>
        <span class="muted">HTTP Media Server nội bộ hỗ trợ Range 206 & chống trùng lặp MD5</span>
      </div>
      <label class="btn" style="cursor:pointer;">
        + Tải Ảnh / Video MP4
        <input type="file" id="mediaUpload" accept=".mp4,.webm,.png,.jpg,.jpeg,.webp" style="display:none" />
      </label>
    </div>
    <div class="card-grid">
      ${mediaItems.length === 0 ? `<div class="card"><span class="muted">Chưa có tệp media nào. Hãy tải lên ảnh 2K hoặc video MP4 để xem trực tiếp.</span></div>` : ""}
      ${mediaItems.map((m) => `
        <div class="card ${state.media.activeId === m.id ? "selected" : ""}">
          ${m.kind === "video"
            ? `<video class="media-thumb" src="./media/user/${encodeURIComponent(m.filename)}" muted loop autoplay playsinline></video>`
            : `<img class="media-thumb" src="./media/user/${encodeURIComponent(m.filename)}" alt="${escapeHtml(m.title)}" />`}
          <strong>${escapeHtml(m.title)}</strong>
          <small class="muted">${m.kind.toUpperCase()} • ${(m.size / 1024).toFixed(1)} KB</small>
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
    await fetch("./api/media/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}`, "X-Filename": encodeURIComponent(file.name) },
      body: await file.arrayBuffer()
    });
    await refresh();
  };
  container.querySelectorAll("[data-apply]").forEach((b) => {
    b.onclick = async () => {
      const nextId = state.media.activeId === b.dataset.apply ? null : b.dataset.apply;
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: { activeId: nextId } }) });
      await refresh();
    };
  });
  container.querySelectorAll("[data-pl]").forEach((b) => {
    b.onclick = async () => {
      const item = mediaItems.find((x) => x.id === b.dataset.pl);
      await api(`./api/media/${b.dataset.pl}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inPlaylist: !item?.inPlaylist }) });
      await refresh();
    };
  });
  container.querySelectorAll("[data-lock]").forEach((b) => {
    b.onclick = async () => {
      const item = mediaItems.find((x) => x.id === b.dataset.lock);
      await api(`./api/media/${b.dataset.lock}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isLockScreen: !item?.isLockScreen }) });
      await refresh();
    };
  });
  container.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = async () => { await api(`./api/media/${b.dataset.del}`, { method: "DELETE" }); await refresh(); };
  });
}

function renderProfilesView(container) {
  const active = state.profiles[state.activeProfileId];
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Cá nhân hóa (Hồ sơ U1–U8)</h2>
        <span class="muted">Lưu riêng tên Studio, lời chào, mã Operator và bộ giao diện đi kèm</span>
      </div>
    </div>
    <div class="card controls-grid">
      <label class="field"><span>Tên Studio (${active.id})</span><input type="text" id="profTitle" value="${escapeHtml(active.studioTitle)}" /></label>
      <label class="field"><span>Lời chào</span><input type="text" id="profGreeting" value="${escapeHtml(active.greeting)}" /></label>
      <label class="field"><span>Mã Operator</span><input type="text" id="profOperator" value="${escapeHtml(active.operatorId)}" /></label>
      <div style="display:flex;align-items:flex-end;"><button class="btn" id="saveProfBtn">Lưu hồ sơ ${active.id}</button></div>
    </div>
    <div class="card-grid">
      ${Object.values(state.profiles).map((p) => `
        <div class="card ${state.activeProfileId === p.id ? "selected" : ""}">
          <strong>${p.id} — ${escapeHtml(p.studioTitle)}</strong>
          <small class="muted">${escapeHtml(p.operatorId)} • ${escapeHtml(p.greeting)}</small>
          <button class="btn" data-profile="${p.id}">${state.activeProfileId === p.id ? "Đang kích hoạt" : "Chuyển hồ sơ"}</button>
        </div>
      `).join("")}
    </div>`;

  document.getElementById("saveProfBtn").onclick = async () => {
    await api(`./api/profile/${active.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studioTitle: document.getElementById("profTitle").value,
        greeting: document.getElementById("profGreeting").value,
        operatorId: document.getElementById("profOperator").value
      })
    });
    await refresh();
  };
  container.querySelectorAll("[data-profile]").forEach((b) => {
    b.onclick = async () => {
      await api("./api/profile/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profileId: b.dataset.profile }) });
      await refresh();
    };
  });
}

function renderLockCardMarkup(lockCfg, profile, hasPin, timeStr) {
  const layoutId = lockCfg.layoutId || "macos-frosted";
  const greeting = escapeHtml(lockCfg.greetingOverride || profile?.greeting || "Chào mừng chủ nhân về nhà");
  const title = escapeHtml(profile?.studioTitle || "AntiCustom Studio");
  const op = escapeHtml(profile?.operatorId || "#0042");
  const pinInput = hasPin
    ? `<input id="previewPinInput" type="password" placeholder="Nhập mã PIN..." style="width:100%;padding:7px 12px;border-radius:999px;background:rgba(9,11,16,0.72);border:1px solid rgba(255,255,255,0.18);color:#fff;text-align:center;font-size:12px;" />`
    : `<div class="muted" style="font-size:11px;">Không yêu cầu PIN</div>`;
  const btn = `<button class="btn" id="previewUnlockBtn" style="width:100%;border-radius:999px;background:linear-gradient(90deg,#6366f1,#ec4899);">Đăng nhập & Mở khóa</button>`;

  if (layoutId === "split-studio-pro") {
    return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;width:min(480px,92%);padding:16px;border-radius:16px;background:rgba(13,17,25,0.78);border:1px solid rgba(255,255,255,0.16);backdrop-filter:blur(${lockCfg.blurPx ?? 14}px);">
      <div style="display:flex;flex-direction:column;justify-content:center;border-right:1px solid rgba(255,255,255,0.1);padding-right:12px;">
        <div id="liveLockClock" style="font-size:28px;font-weight:300;">${timeStr}</div>
        <small class="muted">${title} • ${op}</small>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;justify-content:center;">
        <strong style="font-size:12.5px;">${greeting}</strong>
        ${pinInput}
        ${btn}
      </div>
    </div>`;
  }

  if (layoutId === "terminal-tty") {
    return `<div style="width:min(360px,90%);padding:14px 16px;border-radius:10px;background:rgba(5,10,8,0.88);border:1px solid rgba(34,197,94,0.45);font-family:monospace;color:#4ade80;display:flex;flex-direction:column;gap:7px;">
      <div id="liveLockClock" style="font-size:11px;opacity:.8;">TTY1 • ${timeStr} • ${title}</div>
      <div style="font-size:12px;">op@${op}:~$ ${greeting}</div>
      ${pinInput}
      ${btn}
    </div>`;
  }

  const cardBorder = layoutId === "cyberpunk-hud"
    ? "border:1px solid rgba(56,189,248,0.55);clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px);"
    : layoutId === "tokyo-neon-grid"
      ? "border:1px solid rgba(192,132,252,0.55);"
      : "border:1px solid rgba(255,255,255,0.20);";

  return `<div style="width:min(290px,88%);padding:16px 18px;border-radius:16px;${cardBorder}background:rgba(15,19,30,0.68);backdrop-filter:blur(${lockCfg.blurPx ?? 14}px);text-align:center;display:flex;flex-direction:column;gap:8px;">
    <div id="liveLockClock" style="font-size:28px;font-weight:300;letter-spacing:1px;">${timeStr}</div>
    <small class="muted">${greeting}</small>
    ${pinInput}
    ${btn}
  </div>`;
}

function startPreviewCanvasFx(canvas, fxType, fxDensity) {
  if (!canvas || !canvas.getContext || fxType === "none") return () => {};
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const count = fxDensity === "high" ? 64 : fxDensity === "low" ? 20 : 40;
  const pts = Array.from({ length: count }, (_, i) => ({
    x: (i * 89) % 1000,
    y: (i * 47) % 400,
    s: 1.1 + (i % 4) * 0.55,
    r: 1.4 + (i % 3) * 0.7
  }));
  let raf = 0;
  let dead = false;
  const draw = () => {
    if (dead) return;
    if (!document.hidden) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && canvas.width !== Math.round(rect.width)) {
        canvas.width = Math.round(rect.width);
        canvas.height = Math.round(rect.height);
      }
      const w = canvas.width || 600;
      const h = canvas.height || 245;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        const px = (p.x / 1000) * w;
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
  };
  raf = requestAnimationFrame(draw);
  return () => {
    dead = true;
    if (raf) cancelAnimationFrame(raf);
  };
}

function openFullscreenLockModal({ mode = "lock" } = {}) {
  const existing = document.getElementById("acsFullscreenModal");
  if (existing) existing.remove();
  const modal = document.createElement("div");
  modal.id = "acsFullscreenModal";
  modal.className = "lock-fullscreen-modal";

  const lockCfg = state.lockScreen;
  const profile = state.profiles[state.activeProfileId];
  const activeLockMedia = mediaItems.find((m) => m.id === state.media.lockScreenId) || mediaItems.find((m) => m.id === state.media.activeId);
  const bgLayer = activeLockMedia
    ? activeLockMedia.kind === "video"
      ? `<video class="agy-preview-video" src="./media/user/${encodeURIComponent(activeLockMedia.filename)}" autoplay loop muted playsinline style="opacity:.7"></video>`
      : `<img class="agy-preview-video" src="./media/user/${encodeURIComponent(activeLockMedia.filename)}" alt="" style="opacity:.7" />`
    : "";

  if (mode === "hud") {
    modal.innerHTML = `
      ${bgLayer}
      <div style="position:relative;z-index:2;width:min(760px,92%);padding:28px;border-radius:16px;background:rgba(9,11,16,0.86);border:1px solid rgba(56,189,248,0.35);text-align:center;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#f59e0b;letter-spacing:.12em;">
          <span>${escapeHtml(profile.studioTitle.toUpperCase())}</span>
          <button class="btn-ghost" id="hudCloseBtn">BỎ QUA ▸</button>
        </div>
        <h2 style="margin:8px 0 0;letter-spacing:.12em;">YÊU CẦU QUYỀN TRUY CẬP</h2>
        <small style="color:#f59e0b;letter-spacing:.18em;">ACCESS PERMISSION • ${escapeHtml(profile.operatorId)}</small>
        <div><button class="btn" id="hudGrantBtn" style="padding:10px 26px;">CẤP QUYỀN &nbsp; GRANT ACCESS</button></div>
        <small class="muted">[ 01 / 06 ] AUTHORIZATION • ID CONFIRMED : ${escapeHtml(profile.operatorId)}</small>
      </div>`;
    document.body.appendChild(modal);
    document.getElementById("hudCloseBtn").onclick = () => modal.remove();
    document.getElementById("hudGrantBtn").onclick = () => modal.remove();
    return;
  }

  modal.innerHTML = `
    ${bgLayer}
    <canvas id="modalFxCanvas" class="lock-preview-canvas"></canvas>
    <button class="btn-ghost lock-modal-close" id="closeLockModalBtn">Đóng xem thử</button>
    <div style="position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;">
      ${renderLockCardMarkup(lockCfg, profile, lockCfg.hasPin, new Date().toTimeString().slice(0, 8))}
      <div id="modalPinStatus" class="muted" style="font-size:12px;"></div>
    </div>`;
  document.body.appendChild(modal);
  const stopFx = startPreviewCanvasFx(document.getElementById("modalFxCanvas"), lockCfg.fxType, lockCfg.fxDensity);
  const close = () => {
    stopFx();
    modal.remove();
  };
  document.getElementById("closeLockModalBtn").onclick = close;
  modal.querySelector("#previewUnlockBtn").onclick = async () => {
    if (!lockCfg.hasPin) return close();
    const pin = modal.querySelector("#previewPinInput")?.value || "";
    const res = await api("./api/lock/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin })
    });
    if (res.valid) close();
    else document.getElementById("modalPinStatus").textContent = "Mã PIN không đúng.";
  };
}

function renderLockScreenView(container) {
  const lockCfg = state.lockScreen;
  const profile = state.profiles[state.activeProfileId];
  const lockMedia = mediaItems.find((m) => m.id === state.media.lockScreenId);
  const previewMedia = lockMedia || mediaItems.find((m) => m.id === state.media.activeId);
  const layoutMeta = state.lockLayouts.find((l) => l.id === lockCfg.layoutId) || state.lockLayouts[0];

  const bgTag = previewMedia
    ? previewMedia.kind === "video"
      ? `<video class="agy-preview-video" src="./media/user/${encodeURIComponent(previewMedia.filename)}" autoplay loop muted playsinline style="opacity:.65"></video>`
      : `<img class="agy-preview-video" src="./media/user/${encodeURIComponent(previewMedia.filename)}" alt="" style="opacity:.65" />`
    : "";

  let subTabHtml = "";
  if (activeLockSubTab === 1) {
    subTabHtml = `
      <div class="section-header">
        <strong>8 Bố Cục Màn Hình Đăng Nhập</strong>
        <button class="btn-ghost" id="syncThemeLayoutBtn">Đồng bộ từ Theme chính</button>
      </div>
      <div class="card-grid">
        ${state.lockLayouts.map((l) => `
          <div class="card ${lockCfg.layoutId === l.id ? "selected" : ""}">
            <strong>${escapeHtml(l.name)}</strong>
            <small class="muted">${escapeHtml(l.description)}</small>
            <button class="btn" data-lock-layout="${l.id}">${lockCfg.layoutId === l.id ? "Đang chọn" : "Áp dụng"}</button>
          </div>
        `).join("")}
      </div>`;
  } else if (activeLockSubTab === 2) {
    subTabHtml = `
      <div class="card-grid">
        ${mediaItems.length === 0 ? `<div class="card"><span class="muted">Chưa có tệp Media. Hãy tải ảnh/video ở mục "Ảnh nền & Video".</span></div>` : ""}
        ${mediaItems.map((m) => `
          <div class="card ${state.media.lockScreenId === m.id ? "selected" : ""}">
            <strong>${escapeHtml(m.title)}</strong>
            <small class="muted">${m.kind.toUpperCase()}</small>
            <button class="btn" data-set-lock-media="${m.id}">${state.media.lockScreenId === m.id ? "Đang khóa nền riêng" : "Đặt làm nền Đ.Nhập"}</button>
          </div>
        `).join("")}
      </div>`;
  } else if (activeLockSubTab === 3) {
    subTabHtml = `
      <div class="card controls-grid">
        <label class="field">
          <span>Hiệu ứng hạt Canvas 60fps</span>
          <select id="lockFxSelect">
            ${state.fxTypes.map((f) => `<option value="${f.id}" ${lockCfg.fxType === f.id ? "selected" : ""}>${escapeHtml(f.name)}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span>Mật độ hạt</span>
          <select id="lockDensitySelect">
            <option value="low" ${lockCfg.fxDensity === "low" ? "selected" : ""}>Thấp (Tiết kiệm GPU)</option>
            <option value="medium" ${lockCfg.fxDensity === "medium" ? "selected" : ""}>Trung bình (60fps)</option>
            <option value="high" ${lockCfg.fxDensity === "high" ? "selected" : ""}>Cao (Dày đặc)</option>
          </select>
        </label>
        <label class="field">
          <span>Độ nhòe kính mờ (${lockCfg.blurPx ?? 14}px)</span>
          <input type="range" id="lockBlurRange" min="0" max="24" value="${lockCfg.blurPx ?? 14}" />
        </label>
        <label class="field">
          <span>Màn hình chào Boot Intro HUD</span>
          <select id="bootHudSelect">
            <option value="on" ${lockCfg.showBootHud ? "selected" : ""}>Bật khi khởi động</option>
            <option value="off" ${!lockCfg.showBootHud ? "selected" : ""}>Tắt</option>
          </select>
        </label>
      </div>`;
  } else {
    subTabHtml = `
      <div class="card controls-grid">
        <label class="field">
          <span>Lời chào riêng màn hình khóa</span>
          <input type="text" id="lockGreetingInput" value="${escapeHtml(lockCfg.greetingOverride || "")}" placeholder="Để trống = dùng theo hồ sơ U1–U8" />
        </label>
        <label class="field">
          <span>Phím tắt khóa nhanh</span>
          <input type="text" value="${escapeHtml(lockCfg.shortcut || "Ctrl+Shift+L")}" disabled />
        </label>
        <div style="display:flex;align-items:flex-end;">
          <button class="btn" id="saveLockTextBtn">Lưu lời chào</button>
        </div>
      </div>
      <div class="card controls-grid">
        <label class="field">
          <span>Đặt mã PIN cục bộ (4–32 ký tự • Lớp khóa UI)</span>
          <input type="text" id="newLockPinInput" placeholder="${lockCfg.hasPin ? "Đã bật PIN (nhập PIN mới để đổi)" : "Nhập mã PIN mới..."}" />
        </label>
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <button class="btn" id="savePinBtn">Lưu mã PIN (scrypt)</button>
          ${lockCfg.hasPin ? `<button class="btn-ghost" id="clearPinBtn">Gỡ mã PIN</button>` : ""}
        </div>
      </div>`;
  }

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Màn hình đăng nhập & Boot Intro HUD</h2>
        <span class="muted">Xem trước trực tiếp 60fps có Video + Hiệu ứng hạt Canvas thật</span>
      </div>
      <div class="pill-row">
        <button class="btn" id="openLockFullscreenBtn">Xem thử toàn màn hình</button>
        <button class="btn-ghost" id="testBootHudBtn">Test Boot HUD</button>
        <button class="btn-ghost" id="resetLockDefaultBtn">Mặc định</button>
      </div>
    </div>

    <div class="lock-preview-stage">
      ${bgTag}
      <canvas id="lockPreviewCanvas" class="lock-preview-canvas"></canvas>
      <span class="lock-preview-badge-tl">Xem trước • ${escapeHtml(layoutMeta.name)}</span>
      <span class="lock-preview-badge-tr">FX: ${escapeHtml(lockCfg.fxType)}</span>
      <div class="lock-card-slot">
        ${renderLockCardMarkup(lockCfg, profile, lockCfg.hasPin, new Date().toTimeString().slice(0, 8))}
      </div>
    </div>

    ${lockMedia ? `
      <div class="lock-override-banner">
        <span>Đang khóa nền riêng: <b>${escapeHtml(lockMedia.filename)}</b> (ưu tiên đè lên nền mặc định)</span>
        <button class="btn-ghost" id="clearLockMediaBtn">Gỡ nền riêng</button>
      </div>` : ""}

    <div class="subtab-bar">
      <button class="pill-btn ${activeLockSubTab === 1 ? "active" : ""}" data-lock-tab="1">1. Bố cục & Combo (8)</button>
      <button class="pill-btn ${activeLockSubTab === 2 ? "active" : ""}" data-lock-tab="2">2. Nền riêng & Video/Ảnh</button>
      <button class="pill-btn ${activeLockSubTab === 3 ? "active" : ""}" data-lock-tab="3">3. Hiệu ứng hạt & Kính mờ</button>
      <button class="pill-btn ${activeLockSubTab === 4 ? "active" : ""}" data-lock-tab="4">4. Nội dung, Âm thanh & Khóa</button>
    </div>
    ${subTabHtml}`;

  const stopFx = startPreviewCanvasFx(document.getElementById("lockPreviewCanvas"), lockCfg.fxType, lockCfg.fxDensity);
  const clockTimer = setInterval(() => {
    const el = document.getElementById("liveLockClock");
    if (el) el.textContent = new Date().toTimeString().slice(0, 8);
  }, 1000);
  lockCleanup = () => {
    stopFx();
    clearInterval(clockTimer);
  };

  container.querySelectorAll("[data-lock-tab]").forEach((b) => {
    b.onclick = () => {
      activeLockSubTab = Number(b.dataset.lockTab);
      render();
    };
  });
  document.getElementById("openLockFullscreenBtn").onclick = () => openFullscreenLockModal({ mode: "lock" });
  document.getElementById("testBootHudBtn").onclick = () => openFullscreenLockModal({ mode: "hud" });
  document.getElementById("resetLockDefaultBtn").onclick = async () => {
    await api("./api/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lockScreen: { layoutId: "macos-frosted", fxType: "neon_rain", fxDensity: "medium", blurPx: 14, showBootHud: true, greetingOverride: "" } })
    });
    await refresh();
  };
  document.getElementById("clearLockMediaBtn")?.addEventListener("click", async () => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: { lockScreenId: null } }) });
    await refresh();
  });

  container.querySelectorAll("[data-lock-layout]").forEach((b) => {
    b.onclick = async () => {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { layoutId: b.dataset.lockLayout } }) });
      await refresh();
    };
  });
  document.getElementById("syncThemeLayoutBtn")?.addEventListener("click", async () => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { layoutId: "github-theme-sync" } }) });
    await refresh();
  });
  container.querySelectorAll("[data-set-lock-media]").forEach((b) => {
    b.onclick = async () => {
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: { lockScreenId: b.dataset.setLockMedia } }) });
      await refresh();
    };
  });
  document.getElementById("lockFxSelect")?.addEventListener("change", async (e) => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { fxType: e.target.value } }) });
    await refresh();
  });
  document.getElementById("lockDensitySelect")?.addEventListener("change", async (e) => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { fxDensity: e.target.value } }) });
    await refresh();
  });
  document.getElementById("lockBlurRange")?.addEventListener("change", async (e) => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { blurPx: Number(e.target.value) } }) });
    await refresh();
  });
  document.getElementById("bootHudSelect")?.addEventListener("change", async (e) => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { showBootHud: e.target.value === "on" } }) });
    await refresh();
  });
  document.getElementById("saveLockTextBtn")?.addEventListener("click", async () => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lockScreen: { greetingOverride: document.getElementById("lockGreetingInput").value } }) });
    await refresh();
  });
  document.getElementById("savePinBtn")?.addEventListener("click", async () => {
    const pin = document.getElementById("newLockPinInput").value;
    await api("./api/lock/pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
    await refresh();
  });
  document.getElementById("clearPinBtn")?.addEventListener("click", async () => {
    await api("./api/lock/pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clear: true }) });
    await refresh();
  });
}

function renderAudioView(container) {
  const a = state.audio;
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Giọng đọc & Thông báo (Stop Hook)</h2>
        <span class="muted">Thông báo khi Agent hoàn tất thực sự (có debounce chống báo sớm subagent)</span>
      </div>
      <button class="btn" id="testAudioBtn">Thử thông báo ngay</button>
    </div>
    <div class="card controls-grid">
      <label class="field">
        <span>Chế độ thông báo</span>
        <select id="audioModeSelect">
          <option value="tts" ${a.enabled && a.mode === "tts" ? "selected" : ""}>Giọng đọc TTS (Windows System.Speech)</option>
          <option value="beep" ${a.enabled && a.mode === "beep" ? "selected" : ""}>Âm báo hệ thống (System Beep)</option>
          <option value="off" ${!a.enabled || a.mode === "off" ? "selected" : ""}>Tắt hoàn toàn</option>
        </select>
      </label>
      <label class="field">
        <span>Câu đọc khi hoàn thành</span>
        <input type="text" id="audioCompleteText" value="${escapeHtml(a.completionText)}" />
      </label>
      <label class="field">
        <span>Câu đọc khi gặp lỗi</span>
        <input type="text" id="audioErrorText" value="${escapeHtml(a.errorText)}" />
      </label>
      <label class="field">
        <span>Âm lượng (${a.volume}%)</span>
        <input type="range" id="audioVolumeRange" min="0" max="100" value="${a.volume}" />
      </label>
      <label class="field">
        <span>Tốc độ đọc (${a.voiceRate})</span>
        <input type="range" id="audioRateRange" min="-5" max="5" value="${a.voiceRate}" />
      </label>
      <label class="field">
        <span>Debounce chống báo trùng (ms)</span>
        <input type="number" id="audioDebounceInput" min="0" max="15000" step="250" value="${a.debounceMs}" />
      </label>
      <label class="field">
        <span>Thông báo khi tác vụ lỗi</span>
        <select id="audioErrorSelect">
          <option value="on" ${a.notifyOnError ? "selected" : ""}>Có</option>
          <option value="off" ${!a.notifyOnError ? "selected" : ""}>Không</option>
        </select>
      </label>
      <div style="display:flex;align-items:flex-end;">
        <button class="btn" id="saveAudioBtn">Lưu cấu hình âm thanh</button>
      </div>
    </div>
    <div id="audioStatusMsg" class="muted"></div>`;

  document.getElementById("saveAudioBtn").onclick = async () => {
    const modeVal = document.getElementById("audioModeSelect").value;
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
  document.getElementById("testAudioBtn").onclick = async () => {
    const res = await api("./api/audio/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: document.getElementById("audioCompleteText").value })
    });
    document.getElementById("audioStatusMsg").textContent = res.triggered
      ? `Đã kích hoạt thông báo (${res.dryRun ? "chế độ mô phỏng" : "Windows audio"}).`
      : "Thông báo đang tắt.";
  };
}

function renderSkillReaView(container) {
  const ps = state.promptStudio;
  const activeProfile = catalogRea.profiles.find((p) => p.id === ps.selectedReaProfileId) || catalogRea.profiles[0];
  const profileTools = catalogRea.tools.filter((t) => t.profileId === activeProfile?.id).slice(0, 12);

  let tabBody = "";
  if (activeSkillTab === "main") {
    tabBody = `
      <div class="card">
        <div class="section-header">
          <strong>Màn hình chính • Ghép Prompt nhanh</strong>
          <div class="pill-row">
            ${catalogForms.presets.map((p) => `<button class="pill-btn ${ps.selectedFormId === p.formId && ps.selectedReaProfileId === p.reaProfileId ? "active" : ""}" data-preset="${p.id}">${escapeHtml(p.name)}</button>`).join("")}
          </div>
        </div>

        <div class="section-header" style="margin-top:6px;">
          <span class="muted">1. Skills áp dụng (${ps.selectedSkills.length})</span>
          <button class="btn-ghost" id="goSkillsTabBtn">+ Chọn từ ${catalogSkills.total} Skills</button>
        </div>
        <div class="chip-row">
          ${ps.selectedSkills.length === 0 ? `<span class="muted">Chưa chọn Skill cho hội thoại này.</span>` : ""}
          ${ps.selectedSkills.map((s) => `<span class="chip">${escapeHtml(s)} <button data-rm-skill="${escapeHtml(s)}">×</button></span>`).join("")}
        </div>

        <div class="controls-grid" style="margin-top:6px;">
          <label class="field">
            <span>2. Form mẫu nhiệm vụ (${catalogForms.total})</span>
            <select id="psFormSelect">
              <option value="">-- Không dùng Form --</option>
              ${catalogForms.items.map((f) => `<option value="${f.id}" ${ps.selectedFormId === f.id ? "selected" : ""}>[${escapeHtml(f.categoryName)}] ${escapeHtml(f.title)}</option>`).join("")}
            </select>
          </label>
          <label class="field">
            <span>3. Hồ sơ REA (${catalogRea.total} tools)</span>
            <select id="psReaProfileSelect">
              ${catalogRea.profiles.map((p) => `<option value="${p.id}" ${ps.selectedReaProfileId === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
            </select>
          </label>
        </div>

        ${activeProfile ? `
          <div class="rea-info-box">
            <strong>${escapeHtml(activeProfile.name)}</strong> — ${escapeHtml(activeProfile.description)}
            <div class="muted" style="margin-top:4px;">Tools tiêu biểu: ${profileTools.map((t) => escapeHtml(t.name)).join(", ") || "Chưa quét"}</div>
          </div>` : ""}

        <label class="field" style="margin-top:4px;">
          <span>4. Ràng buộc riêng cho hội thoại này</span>
          <textarea class="prompt-textarea" id="psConstraintsInput" placeholder="VD: Chỉ sửa trong thư mục backend, giữ tương thích Node 24...">${escapeHtml(ps.customConstraints)}</textarea>
        </label>

        <div class="section-header">
          <div class="pill-row">
            <button class="btn" id="copyPromptBtn">Sao chép Prompt</button>
            <button class="btn-ghost" id="savePromptBtn">Lưu cấu hình</button>
            <label class="pill-btn" style="display:inline-flex;align-items:center;gap:6px;">
              <input type="checkbox" id="psHookToggle" ${ps.injectViaHook ? "checked" : ""} /> Gắn vào PreInvocation Hook
            </label>
          </div>
          <button class="btn-ghost" id="clearPromptBtn">Xóa sạch</button>
        </div>
        <div id="psStatusMsg" class="muted"></div>
      </div>

      <div class="card">
        <strong>Xem trước Prompt tổng hợp (Live Preview)</strong>
        <pre class="live-preview-pre" id="livePromptPreview">${escapeHtml(liveComposedPrompt || ps.lastComposedPrompt || "(Chọn Skill, Form, Hồ sơ REA hoặc nhập Ràng buộc để xem trước)")}</pre>
      </div>`;
  } else if (activeSkillTab === "skills") {
    tabBody = `
      <div class="card">
        <div class="section-header">
          <strong>Kho Skills Cục Bộ (${catalogSkills.total} skills)</strong>
          <input type="text" id="skillSearchInput" placeholder="Tìm nhanh skill..." value="${escapeHtml(skillQuery)}" style="min-width:220px;background:rgba(9,11,16,0.72);color:var(--acs-text);border:1px solid var(--acs-border);border-radius:8px;padding:6px 10px;" />
        </div>
        <div class="card-grid">
          ${catalogSkills.items.map((s) => {
            const added = ps.selectedSkills.includes(s.id);
            return `
              <div class="card ${added ? "selected" : ""}">
                <strong>${escapeHtml(s.name)}</strong>
                <small class="muted">${escapeHtml(s.description.slice(0, 110))}</small>
                <button class="btn" data-toggle-skill="${escapeHtml(s.id)}">${added ? "✓ Đã chọn" : "+ Thêm Skill"}</button>
              </div>`;
          }).join("")}
        </div>
      </div>`;
  } else if (activeSkillTab === "forms") {
    const filteredForms = formCategoryFilter
      ? catalogForms.items.filter((f) => f.categoryId === formCategoryFilter)
      : catalogForms.items;
    tabBody = `
      <div class="card">
        <div class="pill-row">
          <button class="pill-btn ${!formCategoryFilter ? "active" : ""}" data-form-cat="">Tất cả (${catalogForms.total})</button>
          ${catalogForms.categories.map((c) => `<button class="pill-btn ${formCategoryFilter === c.id ? "active" : ""}" data-form-cat="${c.id}">${escapeHtml(c.name)} (${c.count})</button>`).join("")}
        </div>
        <div class="card-grid">
          ${filteredForms.map((f) => `
            <div class="card ${ps.selectedFormId === f.id ? "selected" : ""}">
              <small class="muted">${escapeHtml(f.categoryName)}</small>
              <strong>${escapeHtml(f.title)}</strong>
              <small class="muted">${escapeHtml(f.template)}</small>
              <button class="btn" data-pick-form="${f.id}">${ps.selectedFormId === f.id ? "Đang chọn" : "Chọn Form"}</button>
            </div>
          `).join("")}
        </div>
      </div>`;
  } else {
    const q = reaToolQuery.trim().toLowerCase();
    const filteredTools = catalogRea.tools.filter((t) => {
      if (reaProfileFilter && t.profileId !== reaProfileFilter) return false;
      if (q && !t.name.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false;
      return true;
    }).slice(0, 60);

    tabBody = `
      <div class="card">
        <div class="section-header">
          <strong>Kho REA (${catalogRea.total} tools • 8 Hồ sơ)</strong>
          <input type="text" id="reaToolSearch" placeholder="Tìm tool REA..." value="${escapeHtml(reaToolQuery)}" style="min-width:200px;background:rgba(9,11,16,0.72);color:var(--acs-text);border:1px solid var(--acs-border);border-radius:8px;padding:6px 10px;" />
        </div>
        <div class="pill-row">
          <button class="pill-btn ${!reaProfileFilter ? "active" : ""}" data-rea-cat="">Tất cả</button>
          ${catalogRea.profiles.map((p) => `<button class="pill-btn ${reaProfileFilter === p.id ? "active" : ""}" data-rea-cat="${p.id}">${escapeHtml(p.id)}</button>`).join("")}
        </div>
        <div class="card-grid">
          ${filteredTools.map((t) => {
            const picked = ps.selectedReaTools.includes(t.name);
            return `
              <div class="card ${picked ? "selected" : ""}">
                <strong>${escapeHtml(t.name)}</strong>
                <small class="muted">${escapeHtml(t.description.slice(0, 100))}</small>
                <button class="btn-ghost" data-toggle-rea="${escapeHtml(t.name)}">${picked ? "✓ Đã gắn" : "+ Gắn tool lẻ"}</button>
              </div>`;
          }).join("")}
        </div>
      </div>`;
  }

  container.innerHTML = `
    <div class="section-header">
      <div class="subtab-bar">
        <button class="pill-btn ${activeSkillTab === "main" ? "active" : ""}" data-skill-tab="main">Hội thoại (0S-REA)</button>
        <button class="pill-btn ${activeSkillTab === "skills" ? "active" : ""}" data-skill-tab="skills">Skills (${catalogSkills.total})</button>
        <button class="pill-btn ${activeSkillTab === "forms" ? "active" : ""}" data-skill-tab="forms">Form (${catalogForms.total})</button>
        <button class="pill-btn ${activeSkillTab === "rea" ? "active" : ""}" data-skill-tab="rea">REA (${catalogRea.total} tools)</button>
      </div>
      <button class="btn-ghost" id="scanProjectBtn">Quét dự án</button>
    </div>
    ${tabBody}`;

  container.querySelectorAll("[data-skill-tab]").forEach((b) => {
    b.onclick = () => { activeSkillTab = b.dataset.skillTab; render(); };
  });
  document.getElementById("goSkillsTabBtn")?.addEventListener("click", () => { activeSkillTab = "skills"; render(); });
  document.getElementById("scanProjectBtn").onclick = async () => {
    const proj = await api("./api/project/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
    const msg = document.getElementById("psStatusMsg");
    if (msg) msg.textContent = `Phát hiện: ${proj.detectedStack.join(", ")} • Gợi ý preset: ${proj.suggestedPresetId}`;
  };

  async function syncCompose(save = false) {
    const res = await api("./api/prompt/compose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...state.promptStudio, save })
    });
    liveComposedPrompt = res.prompt;
    const pre = document.getElementById("livePromptPreview");
    if (pre) pre.textContent = liveComposedPrompt || "(Trống)";
    return res;
  }

  container.querySelectorAll("[data-preset]").forEach((b) => {
    b.onclick = async () => {
      const p = catalogForms.presets.find((x) => x.id === b.dataset.preset);
      if (!p) return;
      state.promptStudio = {
        ...state.promptStudio,
        selectedSkills: [...p.suggestedSkills],
        selectedFormId: p.formId,
        selectedReaProfileId: p.reaProfileId,
        customConstraints: p.constraints
      };
      await syncCompose(true);
      await refresh();
    };
  });
  container.querySelectorAll("[data-rm-skill]").forEach((b) => {
    b.onclick = async () => {
      state.promptStudio.selectedSkills = state.promptStudio.selectedSkills.filter((x) => x !== b.dataset.rmSkill);
      await syncCompose(true);
      render();
    };
  });
  document.getElementById("psFormSelect")?.addEventListener("change", async (e) => {
    state.promptStudio.selectedFormId = e.target.value;
    await syncCompose(true);
  });
  document.getElementById("psReaProfileSelect")?.addEventListener("change", async (e) => {
    state.promptStudio.selectedReaProfileId = e.target.value;
    await syncCompose(true);
    render();
  });
  document.getElementById("psConstraintsInput")?.addEventListener("input", async (e) => {
    state.promptStudio.customConstraints = e.target.value;
    await syncCompose(false);
  });
  document.getElementById("psHookToggle")?.addEventListener("change", async (e) => {
    state.promptStudio.injectViaHook = e.target.checked;
    await syncCompose(true);
  });
  document.getElementById("savePromptBtn")?.addEventListener("click", async () => {
    await syncCompose(true);
    const msg = document.getElementById("psStatusMsg");
    if (msg) msg.textContent = "Đã lưu cấu hình Prompt Studio.";
  });
  document.getElementById("copyPromptBtn")?.addEventListener("click", async () => {
    const res = await syncCompose(true);
    try { await navigator.clipboard.writeText(res.prompt || ""); } catch {}
    const msg = document.getElementById("psStatusMsg");
    if (msg) msg.textContent = "Đã sao chép Prompt tổng hợp vào Clipboard.";
  });
  document.getElementById("clearPromptBtn")?.addEventListener("click", async () => {
    state.promptStudio = { selectedSkills: [], selectedFormId: "", selectedReaProfileId: "mobile-android", selectedReaTools: [], customConstraints: "", injectViaHook: false, lastComposedPrompt: "" };
    await syncCompose(true);
    render();
  });

  document.getElementById("skillSearchInput")?.addEventListener("input", async (e) => {
    skillQuery = e.target.value;
    catalogSkills = await api(`./api/catalog/skills?q=${encodeURIComponent(skillQuery)}&limit=60`);
    render();
  });
  container.querySelectorAll("[data-toggle-skill]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.toggleSkill;
      const list = state.promptStudio.selectedSkills;
      state.promptStudio.selectedSkills = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
      await syncCompose(true);
      render();
    };
  });
  container.querySelectorAll("[data-form-cat]").forEach((b) => {
    b.onclick = () => { formCategoryFilter = b.dataset.formCat; render(); };
  });
  container.querySelectorAll("[data-pick-form]").forEach((b) => {
    b.onclick = async () => {
      state.promptStudio.selectedFormId = b.dataset.pickForm;
      activeSkillTab = "main";
      await syncCompose(true);
      render();
    };
  });
  document.getElementById("reaToolSearch")?.addEventListener("input", (e) => {
    reaToolQuery = e.target.value;
    render();
  });
  container.querySelectorAll("[data-rea-cat]").forEach((b) => {
    b.onclick = () => { reaProfileFilter = b.dataset.reaCat; render(); };
  });
  container.querySelectorAll("[data-toggle-rea]").forEach((b) => {
    b.onclick = async () => {
      const name = b.dataset.toggleRea;
      const list = state.promptStudio.selectedReaTools;
      state.promptStudio.selectedReaTools = list.includes(name) ? list.filter((x) => x !== name) : [...list, name];
      await syncCompose(true);
      render();
    };
  });
}

function renderI18nView(container) {
  const customEntries = Object.entries(state.i18n?.customTerms || {});
  const defaultCount = Object.keys(catalogGlossary.defaults || {}).length;
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Nội dung & Việt hóa</h2>
        <span class="muted">Từ điển mặc định (${defaultCount} mục) + Từ điển tùy chỉnh • Tự động bỏ qua Code Editor</span>
      </div>
      <button class="btn" id="toggleI18nBtn">${state.i18n?.enabled ? "Đang bật Việt hóa (Tắt)" : "Bật Việt hóa giao diện"}</button>
    </div>
    <div class="card controls-grid">
      <label class="field"><span>Cụm từ tiếng Anh gốc</span><input type="text" id="i18nKeyInput" placeholder="VD: Restart to Update" /></label>
      <label class="field"><span>Bản dịch tiếng Việt</span><input type="text" id="i18nValInput" placeholder="VD: Khởi động lại để cập nhật" /></label>
      <div style="display:flex;align-items:flex-end;"><button class="btn" id="addI18nTermBtn">+ Thêm từ điển</button></div>
    </div>
    <div class="card">
      <strong>Từ điển tùy chỉnh (${customEntries.length})</strong>
      ${customEntries.length === 0 ? `<small class="muted">Chưa có thuật ngữ tùy chỉnh nào.</small>` : ""}
      <div class="chip-row">
        ${customEntries.map(([k, v]) => `<span class="chip">${escapeHtml(k)} → ${escapeHtml(v)} <button data-del-i18n="${escapeHtml(k)}">×</button></span>`).join("")}
      </div>
    </div>`;

  document.getElementById("toggleI18nBtn").onclick = async () => {
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ i18n: { enabled: !state.i18n?.enabled } }) });
    await refresh();
  };
  document.getElementById("addI18nTermBtn").onclick = async () => {
    const k = document.getElementById("i18nKeyInput").value.trim();
    const v = document.getElementById("i18nValInput").value.trim();
    if (!k || !v) return;
    const next = { ...(state.i18n?.customTerms || {}), [k]: v };
    await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ i18n: { customTerms: next } }) });
    await refresh();
  };
  container.querySelectorAll("[data-del-i18n]").forEach((b) => {
    b.onclick = async () => {
      const next = { ...(state.i18n?.customTerms || {}) };
      delete next[b.dataset.delI18n];
      await api("./api/config", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ i18n: { customTerms: next } }) });
      await refresh();
    };
  });
}

function renderPluginsView(container) {
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Plug-ins mở rộng & Phát hiện Xung đột</h2>
        <span class="muted">Quét ${catalogPlugins.total} plugins tại ~/.gemini/config/plugins/ • ${catalogPlugins.conflicts.length} cảnh báo</span>
      </div>
      <button class="btn" id="rescanPluginsBtn">Quét lại Plugins</button>
    </div>
    ${catalogPlugins.conflicts.map((c) => `
      <div class="conflict-banner ${c.severity === "error" ? "error" : ""}">
        <strong>[${escapeHtml(c.type)}]</strong> ${escapeHtml(c.detail)}
      </div>
    `).join("")}
    <div class="card-grid">
      ${catalogPlugins.plugins.map((p) => `
        <div class="card">
          <strong>${escapeHtml(p.displayName)}</strong>
          <small class="muted">dir: <code>${escapeHtml(p.dir)}</code> • v${escapeHtml(p.version)}</small>
          <small class="muted">${escapeHtml(p.description || "Không có mô tả")}</small>
          <div class="chip-row">
            ${p.hasSkills ? `<span class="tag">Skills</span>` : ""}
            ${p.hasHooks ? `<span class="tag">Hooks</span>` : ""}
            ${p.hasSidecars ? `<span class="tag">Sidecar</span>` : ""}
            ${p.mcpServers.length ? `<span class="tag">MCP: ${p.mcpServers.length}</span>` : ""}
          </div>
          <small class="muted">${escapeHtml(p.customizationLink)}</small>
        </div>
      `).join("")}
    </div>`;

  document.getElementById("rescanPluginsBtn").onclick = async () => {
    catalogPlugins = await api("./api/catalog/plugins");
    render();
  };
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

async function renderProfileEnvView(container) {
  if (!sysEnv) {
    container.innerHTML = `<div class="card"><span class="muted">Đang tải thông tin môi trường...</span></div>`;
    sysEnv = await api("./api/system/environment");
    if (activeView !== "profile-env") return;
  }
  const e = sysEnv;
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Hồ sơ & Môi trường</h2>
        <span class="muted">Thông tin cấu hình cục bộ — Tuyệt đối không đọc cookie hay token đăng nhập Google</span>
      </div>
      <button class="btn-ghost" id="refreshEnvBtn">Làm mới</button>
    </div>
    <div class="card-grid">
      <div class="card"><span class="muted">Antigravity Desktop</span><strong>v${escapeHtml(e.antigravityVersion)}</strong><small class="muted mono">${escapeHtml(e.antigravityInstallDir)}</small></div>
      <div class="card"><span class="muted">Runtime & Hệ điều hành</span><strong>Node ${escapeHtml(e.nodeVersion)}</strong><small class="muted">${escapeHtml(e.platform)} • ${escapeHtml(e.arch)}</small></div>
      <div class="card"><span class="muted">Sidecar Loopback</span><strong>127.0.0.1:${e.sidecarPort}</strong><small class="muted">Uptime: ${e.uptimeSec}s • CDP Port: ${e.cdpPortConfigured || "Chưa bật"}</small></div>
    </div>
    <div class="card">
      <strong>Đường dẫn Cục bộ</strong>
      <div class="kv-grid">
        <div class="kv-row"><span class="muted">Workspace hiện tại</span><span class="mono">${escapeHtml(e.workspaceDir)}</span></div>
        <div class="kv-row"><span class="muted">Thư mục Dữ liệu Studio</span><span class="mono">${escapeHtml(e.dataDir)}</span></div>
        <div class="kv-row"><span class="muted">Thư mục Plugins</span><span class="mono">${escapeHtml(e.pluginsDir)}</span></div>
        <div class="kv-row"><span class="muted">Thư mục Skills</span><span class="mono">${escapeHtml(e.skillsDir)}</span></div>
      </div>
    </div>`;
  document.getElementById("refreshEnvBtn").onclick = async () => {
    sysEnv = await api("./api/system/environment");
    renderProfileEnvView(container);
  };
}

async function renderHealthView(container) {
  if (!sysHealth) {
    container.innerHTML = `<div class="card"><span class="muted">Đang đo sức khỏe hệ thống...</span></div>`;
    sysHealth = await api("./api/system/health");
    if (activeView !== "health") return;
  }
  const h = sysHealth;
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Sức khỏe & Tối ưu</h2>
        <span class="muted">Giám sát tài nguyên tiến trình Sidecar, dung lượng cache và chế độ tiết kiệm GPU</span>
      </div>
      <button class="btn-ghost" id="refreshHealthBtn">Đo lại</button>
    </div>
    <div class="card-grid">
      <div class="card"><span class="muted">RAM tiến trình (RSS)</span><strong style="font-size:20px">${h.rssMB} MB</strong><small class="muted">Heap: ${h.heapUsedMB} / ${h.heapTotalMB} MB</small></div>
      <div class="card"><span class="muted">Kho Media cục bộ</span><strong style="font-size:20px">${formatBytes(h.mediaBytes)}</strong><small class="muted">${h.mediaFiles} tệp • Uptime ${h.uptimeSec}s</small></div>
      <div class="card"><span class="muted">Bản sao lưu & Tệp tạm</span><strong style="font-size:20px">${formatBytes(h.backupBytes)}</strong><small class="muted">${h.tmpFiles} tệp .tmp đang chờ dọn</small></div>
    </div>
    <div class="card">
      <div class="section-header">
        <div>
          <strong>Chế độ Tiết kiệm GPU (GPU Saver Mode)</strong>
          <div class="muted">Chuyển bề mặt về Pure Solid, giảm mật độ hạt FX xuống Low và tạm dừng video khi ẩn cửa sổ.</div>
        </div>
        <button class="btn" id="toggleGpuSaverBtn">${h.gpuSaverMode ? "Đang bật (Tắt)" : "Bật Tiết kiệm GPU"}</button>
      </div>
    </div>
    <div class="card">
      <div class="section-header">
        <div>
          <strong>Dọn Cache An toàn</strong>
          <div class="muted">Chỉ xóa tệp <code>.tmp.*</code> và tệp mồ côi trong <code>user_media/</code>; giữ nguyên cấu hình, media đã gắn và bản sao lưu.</div>
        </div>
        <button class="btn-ghost" id="purgeCacheBtn">Dọn cache ngay</button>
      </div>
      <div id="healthActionMsg" class="muted"></div>
    </div>`;

  document.getElementById("refreshHealthBtn").onclick = async () => {
    sysHealth = await api("./api/system/health");
    renderHealthView(container);
  };
  document.getElementById("toggleGpuSaverBtn").onclick = async () => {
    await api("./api/system/gpu-saver", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !h.gpuSaverMode })
    });
    sysHealth = await api("./api/system/health");
    await refresh();
  };
  document.getElementById("purgeCacheBtn").onclick = async () => {
    const res = await api("./api/system/purge-cache", { method: "POST" });
    sysHealth = await api("./api/system/health");
    await renderHealthView(container);
    const msg = document.getElementById("healthActionMsg");
    if (msg) msg.textContent = `Đã dọn ${res.removedTmp} tệp tạm và ${res.removedOrphans} tệp mồ côi (giải phóng ${formatBytes(res.freedBytes)}).`;
  };
}

async function renderSystemView(container) {
  if (!sysDiag) {
    container.innerHTML = `<div class="card"><span class="muted">Đang kiểm tra các công cụ trên máy...</span></div>`;
    sysDiag = await api("./api/system/diagnostics");
    if (activeView !== "system") return;
  }
  const d = sysDiag;
  const folderButtons = [
    ["data", "Dữ liệu Studio"],
    ["media", "Kho Media"],
    ["backups", "Thư mục Backup"],
    ["workspace", "Workspace"],
    ["plugins", "Plugins"],
    ["skills", "Skills"]
  ];
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Quản trị Máy tính (Chẩn đoán chỉ đọc)</h2>
        <span class="muted">Cổng Sidecar: ${d.sidecarPort} • CDP: ${d.cdpReachable ? "Đang mở" : "Chưa bật"}</span>
      </div>
      <button class="btn-ghost" id="reprobeRuntimesBtn">Kiểm tra lại</button>
    </div>
    <div class="card-grid">
      ${d.runtimes.map((r) => `
        <div class="card">
          <div class="section-header">
            <strong>${escapeHtml(r.label)}</strong>
            <span class="${r.ok ? "status-ok" : "status-bad"}">${r.ok ? "✓ Sẵn sàng" : "✗ Không thấy"}</span>
          </div>
          <small class="muted mono">${escapeHtml(r.version || "Chưa cài hoặc chưa có trong PATH")}</small>
        </div>
      `).join("")}
    </div>
    <div class="card">
      <strong>Mở nhanh Thư mục trên Windows Explorer</strong>
      <div class="pill-row">
        ${folderButtons.map(([k, label]) => `<button class="btn-ghost" data-open-folder="${k}">${escapeHtml(label)}</button>`).join("")}
      </div>
      <div id="openFolderMsg" class="muted"></div>
    </div>`;

  document.getElementById("reprobeRuntimesBtn").onclick = async () => {
    sysDiag = await api("./api/system/diagnostics?refresh=1");
    renderSystemView(container);
  };
  container.querySelectorAll("[data-open-folder]").forEach((b) => {
    b.onclick = async () => {
      const res = await api("./api/system/open-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: b.dataset.openFolder })
      });
      const msg = document.getElementById("openFolderMsg");
      if (msg) msg.textContent = res.target ? `Thư mục: ${res.target}` : "Không mở được thư mục.";
    };
  });
}

async function renderBackupView(container) {
  if (!backupList) {
    container.innerHTML = `<div class="card"><span class="muted">Đang tải danh sách bản sao lưu...</span></div>`;
    backupList = (await api("./api/backup/list")).snapshots || [];
    if (activeView !== "backup") return;
  }
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Bảo mật & Sao lưu (SHA-256)</h2>
        <span class="muted">Lưu tối đa 10 snapshot atomic gần nhất • Tự loại bỏ mã PIN hash khi xuất JSON</span>
      </div>
      <div class="pill-row">
        <button class="btn" id="createSnapshotBtn">+ Tạo snapshot</button>
        <button class="btn-ghost" id="exportBackupBtn">Xuất JSON</button>
        <label class="btn-ghost" style="cursor:pointer;">
          Nhập JSON
          <input type="file" id="importBackupInput" accept=".json" style="display:none" />
        </label>
        <button class="btn-ghost" id="factoryResetBtn">Khôi phục mặc định</button>
      </div>
    </div>
    <div id="backupStatusMsg" class="muted"></div>
    <div class="card-grid">
      ${backupList.length === 0 ? `<div class="card"><span class="muted">Chưa có snapshot sao lưu nào.</span></div>` : ""}
      ${backupList.map((s) => `
        <div class="card">
          <div class="section-header">
            <strong class="mono">${escapeHtml(s.id)}</strong>
            <span class="${s.valid ? "status-ok" : "status-bad"}">${s.valid ? "✓ SHA-256 OK" : "✗ Lỗi"}</span>
          </div>
          <small class="muted">${escapeHtml(s.createdAt)} • ${formatBytes(s.sizeBytes)}</small>
          <small class="muted mono">sha256: ${escapeHtml(s.sha256.slice(0, 16))}...</small>
          <div class="pill-row">
            <button class="btn" data-restore-snap="${escapeHtml(s.id)}">Khôi phục</button>
            <button class="btn-ghost" data-del-snap="${escapeHtml(s.id)}">Xóa</button>
          </div>
        </div>
      `).join("")}
    </div>`;

  document.getElementById("createSnapshotBtn").onclick = async () => {
    await api("./api/backup/create", { method: "POST" });
    backupList = (await api("./api/backup/list")).snapshots || [];
    renderBackupView(container);
  };
  document.getElementById("exportBackupBtn").onclick = async () => {
    const bundle = await api("./api/backup/export");
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `anticustom-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  document.getElementById("importBackupInput").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const bundle = JSON.parse(await file.text());
      const res = await api("./api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bundle })
      });
      if (res.error) {
        document.getElementById("backupStatusMsg").textContent = `Lỗi khôi phục: ${res.error}`;
        return;
      }
      backupList = (await api("./api/backup/list")).snapshots || [];
      await refresh();
    } catch (err) {
      document.getElementById("backupStatusMsg").textContent = `File JSON không hợp lệ: ${err.message}`;
    }
  };
  document.getElementById("factoryResetBtn").onclick = async () => {
    if (!confirm("Khôi phục toàn bộ cấu hình về mặc định?")) return;
    await api("./api/config/reset", { method: "POST" });
    await refresh();
  };
  container.querySelectorAll("[data-restore-snap]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm(`Khôi phục cấu hình từ ${b.dataset.restoreSnap}?`)) return;
      await api("./api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: b.dataset.restoreSnap })
      });
      backupList = (await api("./api/backup/list")).snapshots || [];
      await refresh();
    };
  });
  container.querySelectorAll("[data-del-snap]").forEach((b) => {
    b.onclick = async () => {
      await api(`./api/backup/${encodeURIComponent(b.dataset.delSnap)}`, { method: "DELETE" });
      backupList = (await api("./api/backup/list")).snapshots || [];
      renderBackupView(container);
    };
  });
}

function render() {
  stopLockTimers();
  applyStudioPreviewVariables();
  const container = document.getElementById("viewContainer");
  const profile = state.profiles[state.activeProfileId];
  document.getElementById("activeProfileBadge").textContent = `Hồ sơ: ${state.activeProfileId}`;
  document.getElementById("brandTitle").textContent = profile?.studioTitle || "AntiCustom Studio";

  if (telemetry?.compact) {
    const c = telemetry.compact;
    document.getElementById("liveTokenMini").textContent = `${c.poolLabel} · ${c.speedLabel} · ${c.cacheLabel} · ${c.contextLabel}`;
  }

  if (activeView === "themes") return renderThemesView(container);
  if (activeView === "overview") return renderOverviewTelemetryView(container);
  if (activeView === "profile-env") return renderProfileEnvView(container);
  if (activeView === "health") return renderHealthView(container);
  if (activeView === "system") return renderSystemView(container);
  if (activeView === "backup") return renderBackupView(container);
  if (activeView === "media") return renderMediaView(container);
  if (activeView === "lockscreen") return renderLockScreenView(container);
  if (activeView === "audio") return renderAudioView(container);
  if (activeView === "skill-rea") return renderSkillReaView(container);
  if (activeView === "i18n") return renderI18nView(container);
  if (activeView === "plugins") return renderPluginsView(container);
  if (activeView === "profiles") return renderProfilesView(container);

  container.innerHTML = `<div class="card"><span class="muted">Không tìm thấy phân hệ.</span></div>`;
}

async function refresh() {
  const health = await api("./api/health");
  sessionToken = health.sessionToken;
  document.getElementById("cdpBadge").textContent = health.cdpConnected ? "CDP Đã kết nối" : "Chế độ Aux Pane";
  const [cfgRes, mediaRes, telRes, skillsRes, formsRes, reaRes, pluginsRes, glossaryRes] = await Promise.all([
    api("./api/config"),
    api("./api/media/list"),
    api("./api/telemetry/summary"),
    api(`./api/catalog/skills?q=${encodeURIComponent(skillQuery)}&limit=60`),
    api("./api/catalog/forms"),
    api("./api/catalog/rea"),
    api("./api/catalog/plugins"),
    api("./api/i18n/glossary")
  ]);
  state = cfgRes;
  mediaItems = mediaRes.items || [];
  telemetry = telRes;
  catalogSkills = skillsRes;
  catalogForms = formsRes;
  catalogRea = reaRes;
  catalogPlugins = pluginsRes;
  catalogGlossary = glossaryRes;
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
const events = new EventSource("./api/events");
events.addEventListener("config:updated", refresh);
events.addEventListener("media:updated", refresh);
setInterval(async () => {
  telemetry = await api("./api/telemetry/summary");
  render();
}, 15000);
