const ATTR = "data-anticustom-studio";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderBootHudHtml({
  studioTitle = "AntiCustom Studio",
  greeting = "Chào mừng chủ nhân về nhà",
  operatorId = "#0042",
  themeName = "PRISM AURORA"
} = {}) {
  return `
    <div style="position:relative;width:100%;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:24px 32px;color:#ECEFF4;font-family:'Segoe UI',system-ui,sans-serif;background:radial-gradient(60% 60% at 50% 45%, rgba(56,189,248,0.16), rgba(9,11,16,0.96));">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <div style="font-size:16px;font-weight:700;letter-spacing:.14em;color:#f59e0b;">${escapeHtml(studioTitle.toUpperCase())}</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:3px;">${escapeHtml(greeting)}</div>
          <div style="font-size:10.5px;color:#64748b;margin-top:8px;letter-spacing:.08em;">THEME: ${escapeHtml(themeName)} • STUDIO PROFILE</div>
        </div>
        <button data-acs-hud-skip style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.18);color:#ECEFF4;padding:6px 14px;border-radius:8px;cursor:pointer;font-size:11.5px;letter-spacing:.08em;">BỎ QUA ▸</button>
      </div>
      <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
        <div style="font-size:26px;font-weight:700;letter-spacing:.12em;">YÊU CẦU QUYỀN TRUY CẬP</div>
        <div style="font-size:11px;letter-spacing:.22em;color:#f59e0b;">${escapeHtml(studioTitle.toUpperCase())} • ACCESS PERMISSION</div>
        <button data-acs-hud-grant style="background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.55);color:#fff;padding:10px 26px;border-radius:10px;cursor:pointer;font-size:12.5px;font-weight:600;letter-spacing:.12em;box-shadow:0 0 24px rgba(56,189,248,0.22);">CẤP QUYỀN &nbsp; GRANT ACCESS</button>
        <div style="font-size:11.5px;color:#94a3b8;">Nhấn Enter / Space hoặc bấm nút để tiếp tục</div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;letter-spacing:.1em;color:#94a3b8;border-top:1px solid rgba(255,255,255,0.08);padding-top:12px;">
        <span>[ 01 / 06 ] AUTHORIZATION</span>
        <span>AWAITING OPERATOR CONSENT</span>
        <span>ID CONFIRMED : ${escapeHtml(operatorId)}</span>
      </div>
    </div>`;
}

export function renderLockScreenHtml({
  layoutId = "macos-frosted",
  studioTitle = "AntiCustom Studio",
  greeting = "Chào mừng chủ nhân về nhà",
  operatorId = "#0042",
  hasPin = false,
  timeStr = "20:00:00",
  dateStr = ""
} = {}) {
  const safeTitle = escapeHtml(studioTitle);
  const safeGreeting = escapeHtml(greeting);
  const safeOp = escapeHtml(operatorId);
  const safeTime = escapeHtml(timeStr);
  const safeDate = escapeHtml(dateStr);

  const pinField = hasPin
    ? `<input data-acs-lock-pin type="password" placeholder="Nhập mã PIN..." style="width:100%;padding:9px 14px;border-radius:999px;background:rgba(9,11,16,0.72);border:1px solid rgba(255,255,255,0.18);color:#fff;text-align:center;outline:none;font-size:13px;" />`
    : `<div style="font-size:11.5px;color:#94a3b8;">Không yêu cầu PIN • Bấm để mở khóa</div>`;

  const unlockBtn = `<button data-acs-lock-submit style="width:100%;padding:9px 16px;border-radius:999px;border:none;cursor:pointer;font-weight:600;font-size:12.5px;color:#fff;background:linear-gradient(90deg,#6366f1,#ec4899);">Đăng nhập &amp; Mở khóa</button>`;

  if (layoutId === "split-studio-pro") {
    return `
      <div style="display:grid;grid-template-columns:1.1fr 1fr;gap:28px;width:min(760px,92%);padding:28px;border-radius:20px;background:rgba(13,17,25,0.76);border:1px solid rgba(255,255,255,0.14);backdrop-filter:blur(16px);color:#ECEFF4;">
        <div style="display:flex;flex-direction:column;justify-content:center;border-right:1px solid rgba(255,255,255,0.1);padding-right:24px;">
          <div style="font-size:48px;font-weight:300;letter-spacing:2px;">${safeTime}</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:4px;">${safeDate || safeTitle}</div>
          <div style="margin-top:16px;font-size:11px;color:#60a5fa;letter-spacing:.08em;">OPERATOR ${safeOp} • READY</div>
        </div>
        <div style="display:flex;flex-direction:column;justify-content:center;gap:12px;">
          <div style="font-weight:600;font-size:15px;">${safeGreeting}</div>
          ${pinField}
          ${unlockBtn}
          <div data-acs-lock-err style="font-size:11.5px;color:#f87171;min-height:16px;"></div>
        </div>
      </div>`;
  }

  if (layoutId === "terminal-tty") {
    return `
      <div style="width:min(520px,92%);padding:22px 24px;border-radius:12px;background:rgba(5,10,8,0.9);border:1px solid rgba(34,197,94,0.45);font-family:'Cascadia Code','Consolas',monospace;color:#4ade80;display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:11px;opacity:.75;">ANTIGRAVITY TTY1 — ${safeTitle.toUpperCase()} (${safeTime})</div>
        <div style="font-size:13px;">operator@${safeOp}:~$ verify-session --unlock</div>
        <div style="font-size:12px;color:#bbf7d0;">${safeGreeting}</div>
        ${pinField}
        ${unlockBtn}
        <div data-acs-lock-err style="font-size:11.5px;color:#f87171;min-height:16px;"></div>
      </div>`;
  }

  const borderStyle = layoutId === "cyberpunk-hud"
    ? "border:1px solid rgba(56,189,248,0.55);box-shadow:0 0 28px rgba(56,189,248,0.18);clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px);"
    : layoutId === "tokyo-neon-grid"
      ? "border:1px solid rgba(192,132,252,0.55);box-shadow:0 0 30px rgba(168,85,247,0.22);"
      : layoutId === "aurora-mesh"
        ? "border:1px solid rgba(52,211,153,0.42);background:linear-gradient(145deg,rgba(10,30,36,0.82),rgba(15,23,42,0.84));"
        : layoutId === "minimal-obsidian"
          ? "border:1px solid rgba(255,255,255,0.10);background:rgba(11,13,18,0.9);"
          : "border:1px solid rgba(255,255,255,0.20);background:rgba(15,19,30,0.68);";

  return `
    <div style="width:min(380px,90%);padding:26px 24px;border-radius:20px;${borderStyle}backdrop-filter:blur(16px);color:#ECEFF4;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;">
      <div style="font-size:40px;font-weight:300;letter-spacing:2px;line-height:1;">${safeTime}</div>
      <div style="font-size:11.5px;color:#94a3b8;">${safeTitle} • ${safeOp}</div>
      <div style="font-size:13.5px;font-weight:600;margin-top:4px;">${safeGreeting}</div>
      ${pinField}
      ${unlockBtn}
      <div data-acs-lock-err style="font-size:11.5px;color:#f87171;min-height:16px;"></div>
    </div>`;
}

export function startCanvasFx(canvas, { fxType = "neon_rain", fxDensity = "medium", doc = canvas?.ownerDocument } = {}) {
  if (!canvas || !canvas.getContext || fxType === "none") {
    return { stop() {} };
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return { stop() {} };

  const count = fxDensity === "high" ? 72 : fxDensity === "low" ? 24 : 44;
  const items = Array.from({ length: count }, (_, i) => ({
    x: (i * 97) % 1000,
    y: (i * 53) % 600,
    speed: 1.2 + (i % 5) * 0.65,
    size: 1.5 + (i % 3) * 0.9
  }));

  let rafId = 0;
  let stopped = false;

  function resize() {
    const rect = canvas.getBoundingClientRect?.();
    if (rect && rect.width > 0 && rect.height > 0) {
      canvas.width = Math.round(rect.width);
      canvas.height = Math.round(rect.height);
    }
  }
  resize();

  function frame() {
    if (stopped) return;
    if (doc?.hidden) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    const w = canvas.width || 640;
    const h = canvas.height || 360;
    ctx.clearRect(0, 0, w, h);

    for (const p of items) {
      const px = (p.x / 1000) * w;
      p.y = (p.y + p.speed) % (h + 24);
      if (fxType === "neon_rain" || fxType === "matrix") {
        ctx.strokeStyle = fxType === "matrix" ? "rgba(74, 222, 128, 0.45)" : "rgba(56, 189, 248, 0.48)";
        ctx.lineWidth = p.size * 0.7;
        ctx.beginPath();
        ctx.moveTo(px, p.y);
        ctx.lineTo(px, p.y + 14);
        ctx.stroke();
      } else {
        ctx.fillStyle = fxType === "aurora" ? "rgba(52, 211, 153, 0.42)" : "rgba(192, 132, 252, 0.45)";
        ctx.beginPath();
        ctx.arc(px, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    rafId = requestAnimationFrame(frame);
  }

  rafId = requestAnimationFrame(frame);
  return {
    stop() {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
    }
  };
}

export function createLockScreenController(doc = document, { onVerifyPin } = {}) {
  let overlay = null;
  let fxHandle = null;
  let clockTimer = null;
  let shortcutHandler = null;
  let keyHudHandler = null;

  function clearOverlay() {
    fxHandle?.stop?.();
    fxHandle = null;
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = null;
    if (keyHudHandler) {
      doc.removeEventListener("keydown", keyHudHandler);
      keyHudHandler = null;
    }
    overlay?.remove();
    overlay = null;
  }

  function ensureOverlay() {
    clearOverlay();
    overlay = doc.createElement("div");
    overlay.setAttribute(ATTR, "lockscreen");
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;background:#090B10;";
    doc.body.appendChild(overlay);
    return overlay;
  }

  return {
    showBootHud(options = {}) {
      const root = ensureOverlay();
      root.innerHTML = renderBootHudHtml(options);
      const dismiss = () => clearOverlay();
      root.querySelector("[data-acs-hud-skip]")?.addEventListener("click", dismiss);
      root.querySelector("[data-acs-hud-grant]")?.addEventListener("click", dismiss);
      keyHudHandler = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          dismiss();
        }
      };
      doc.addEventListener("keydown", keyHudHandler);
    },
    lock(options = {}) {
      const root = ensureOverlay();
      const canvas = doc.createElement("canvas");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
      const slot = doc.createElement("div");
      slot.style.cssText = "position:relative;z-index:2;display:flex;align-items:center;justify-content:center;width:100%;height:100%;";
      root.appendChild(canvas);
      root.appendChild(slot);

      const renderCard = () => {
        const now = new Date();
        slot.innerHTML = renderLockScreenHtml({
          ...options,
          timeStr: now.toTimeString().slice(0, 8),
          dateStr: now.toLocaleDateString("vi-VN")
        });
        const submit = slot.querySelector("[data-acs-lock-submit]");
        const pinInput = slot.querySelector("[data-acs-lock-pin]");
        const errEl = slot.querySelector("[data-acs-lock-err]");
        const attemptUnlock = async () => {
          const pin = pinInput?.value || "";
          const ok = onVerifyPin ? await onVerifyPin(pin) : true;
          if (ok) {
            clearOverlay();
          } else if (errEl) {
            errEl.textContent = "Mã PIN không đúng, vui lòng thử lại.";
          }
        };
        submit?.addEventListener("click", attemptUnlock);
        pinInput?.addEventListener("keydown", (e) => {
          if (e.key === "Enter") attemptUnlock();
        });
      };

      renderCard();
      fxHandle = startCanvasFx(canvas, { fxType: options.fxType, fxDensity: options.fxDensity, doc });
    },
    bindShortcut(getLockOptions) {
      if (shortcutHandler) doc.removeEventListener("keydown", shortcutHandler);
      shortcutHandler = (e) => {
        if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "l") {
          e.preventDefault();
          this.lock(typeof getLockOptions === "function" ? getLockOptions() : {});
        }
      };
      doc.addEventListener("keydown", shortcutHandler);
    },
    unlock: clearOverlay,
    teardown() {
      if (shortcutHandler) {
        doc.removeEventListener("keydown", shortcutHandler);
        shortcutHandler = null;
      }
      clearOverlay();
    }
  };
}
