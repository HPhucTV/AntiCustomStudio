let sessionToken = "";
let state = null;
let mediaItems = [];
let telemetry = null;
let activeView = "themes";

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

function render() {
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
  if (activeView === "media") return renderMediaView(container);
  if (activeView === "profiles") return renderProfilesView(container);

  container.innerHTML = `
    <div class="card">
      <h3>Phân hệ thuộc lộ trình Phase 2–4</h3>
      <p class="muted">Đã có đặc tả kiến trúc & kỹ thuật đầy đủ trong thư mục <code>docs/</code>. Giao diện Phase 1 đang hoạt động cho: <b>Chủ đề & Màu sắc (Prism Aurora)</b>, <b>Tổng quan & Token 5h</b>, <b>Ảnh nền & Video</b>, và <b>Cá nhân hóa (U1–U8)</b>.</p>
    </div>`;
}

async function refresh() {
  const health = await api("./api/health");
  sessionToken = health.sessionToken;
  document.getElementById("cdpBadge").textContent = health.cdpConnected ? "CDP Đã kết nối" : "Chế độ Aux Pane";
  const [cfgRes, mediaRes, telRes] = await Promise.all([
    api("./api/config"),
    api("./api/media/list"),
    api("./api/telemetry/summary")
  ]);
  state = cfgRes;
  mediaItems = mediaRes.items || [];
  telemetry = telRes;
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
