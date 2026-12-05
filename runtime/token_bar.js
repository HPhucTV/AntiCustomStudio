const ATTR = "data-anticustom-studio";

export function buildRadialSvg(pct) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 6;
  const c = 2 * Math.PI * r;
  const dash = ((clamped / 100) * c).toFixed(2);
  const stroke = clamped >= 85 ? "#f87171" : clamped >= 65 ? "#fbbf24" : "#cbd5e1";
  return `<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="${r}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/><circle cx="8" cy="8" r="${r}" fill="none" stroke="${stroke}" stroke-width="2" stroke-dasharray="${dash} ${c.toFixed(2)}" transform="rotate(-90 8 8)"/></svg>`;
}

export function renderTokenStripHtml(summary = {}) {
  const c = summary.compact || {
    poolLabel: "5h 100%",
    speedLabel: "— tok/s",
    cacheLabel: "Cache 0.0%",
    contextLabel: "0%"
  };
  const ctxPct = summary.context?.fillPct ?? 0;
  return [
    `<span>${c.poolLabel}</span>`,
    `<span style="opacity:.45">·</span>`,
    `<span>${c.speedLabel}</span>`,
    `<span style="opacity:.45">·</span>`,
    `<span>${c.cacheLabel}</span>`,
    `<span style="opacity:.45">·</span>`,
    `<span style="display:inline-flex;align-items:center;gap:4px">${buildRadialSvg(ctxPct)}<span>${c.contextLabel}</span></span>`
  ].join("");
}

export function mountTokenBar(doc = document, { apiBase = "", pollMs = 15000 } = {}) {
  let el = doc.querySelector(`[${ATTR}="token-bar"]`);
  if (!el) {
    el = doc.createElement("div");
    el.setAttribute(ATTR, "token-bar");
    el.style.cssText = "position:fixed;bottom:14px;right:18px;z-index:2147483000;display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:rgba(15,19,30,0.78);border:1px solid rgba(255,255,255,0.18);color:#ECEFF4;font:500 12px/1.2 'Segoe UI',system-ui,sans-serif;font-variant-numeric:tabular-nums;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,0.4);";
    doc.body.appendChild(el);
  }
  el.innerHTML = renderTokenStripHtml({});

  let timer = null;
  async function update() {
    if (!apiBase) return;
    try {
      const res = await fetch(`${apiBase}/api/telemetry/summary`);
      if (res.ok) {
        el.innerHTML = renderTokenStripHtml(await res.json());
      }
    } catch {
      // Ignore transient loopback errors
    }
  }

  if (apiBase && pollMs > 0) {
    update();
    timer = setInterval(update, pollMs);
  }

  return {
    element: el,
    update,
    unmount() {
      if (timer) clearInterval(timer);
      el?.remove();
    }
  };
}
