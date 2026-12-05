import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { isAntigravityUiTarget, resolveDevToolsPortCandidates, buildPageRuntimeScript } from "../sidecars/studio_hub/cdp_bridge.mjs";
import { buildAntigravityHostCss } from "../sidecars/studio_hub/themes.mjs";
import { enableCdpAndRestart } from "../sidecars/studio_hub/cdp_launcher.mjs";
import { buildRadialSvg, renderTokenStripHtml } from "../runtime/token_bar.js";
import { renderBootHudHtml, renderLockScreenHtml } from "../runtime/lockscreen.js";

test("CDP target filter accepts Antigravity UI pages and ignores local dev servers", () => {
  assert.equal(isAntigravityUiTarget({ type: "page", url: "https://127.0.0.1:5387/workbench.html" }), true);
  assert.equal(isAntigravityUiTarget({ type: "page", url: "app://antigravity/index.html" }), true);
  assert.equal(isAntigravityUiTarget({ type: "page", url: "http://127.0.0.1:3000/" }), false);
  assert.equal(isAntigravityUiTarget({ type: "page", url: "http://localhost:5173/" }), false);
  assert.equal(isAntigravityUiTarget({ type: "background_page", url: "https://127.0.0.1:5387/" }), false);
});

test("runtime/token_bar.js renders radial SVG pie and compact telemetry strip", () => {
  const svg = buildRadialSvg(10);
  assert.ok(svg.includes("<svg"));
  assert.ok(svg.includes("stroke-dasharray"));

  const html = renderTokenStripHtml({
    compact: {
      poolLabel: "5h 100%",
      speedLabel: "109.3 tok/s",
      cacheLabel: "Cache 80.1%",
      contextLabel: "10%"
    },
    context: { fillPct: 10 }
  });
  assert.ok(html.includes("5h 100%"));
  assert.ok(html.includes("109.3 tok/s"));
  assert.ok(html.includes("Cache 80.1%"));
  assert.ok(html.includes("10%"));
});

test("runtime/engine.js handles document.hidden pause, clean teardown, and zero :has()", async () => {
  const src = await fs.readFile(path.resolve(import.meta.dirname, "../runtime/engine.js"), "utf8");
  assert.ok(src.includes("visibilitychange"));
  assert.ok(src.includes("teardown"));
  assert.ok(!src.includes(":has("));
});

test("runtime/lockscreen.js renders Boot HUD, all 8 layouts with XSS escaping, and zero :has()", async () => {
  const src = await fs.readFile(path.resolve(import.meta.dirname, "../runtime/lockscreen.js"), "utf8");
  assert.ok(!src.includes(":has("));

  const hud = renderBootHudHtml({ studioTitle: "<script>alert(1)</script>", operatorId: "#0042" });
  assert.ok(hud.includes("YÊU CẦU QUYỀN TRUY CẬP"));
  assert.ok(hud.includes("CẤP QUYỀN"));
  assert.ok(!hud.includes("<script>alert(1)</script>"));

  const layouts = [
    "cyberpunk-hud", "macos-frosted", "split-studio-pro", "terminal-tty",
    "minimal-obsidian", "aurora-mesh", "tokyo-neon-grid", "github-theme-sync"
  ];
  for (const layoutId of layouts) {
    const html = renderLockScreenHtml({ layoutId, greeting: "Xin chào", hasPin: true, timeStr: "19:36:35" });
    assert.ok(html.includes("19:36:35"));
    assert.ok(html.includes("Đăng nhập &amp; Mở khóa"));
  }
});

test("buildAntigravityHostCss, resolveDevToolsPortCandidates, buildPageRuntimeScript, and dryRun launcher", async () => {
  const hostCss = buildAntigravityHostCss({ id: "prism-aurora", surfaceMode: "liquid-glass" });
  assert.ok(hostCss.includes("--background"));
  assert.ok(hostCss.includes(".surface-composer-card"));
  assert.ok(hostCss.includes('[data-testid="user-message-bubble"]'));
  assert.ok(!hostCss.includes(":has("));

  const ports = resolveDevToolsPortCandidates({ env: { AGY_CDP_PORT: "9222" }, existsImpl: () => false });
  assert.ok(ports.ports.includes(9222));

  const bundle = buildPageRuntimeScript({ owner: 123, initialState: { config: { theme: { id: "prism-aurora" } } } });
  assert.ok(bundle.code.includes("dispose"));
  assert.ok(bundle.code.includes("visibilitychange"));
  assert.ok(bundle.code.includes("acs-token-strip-host"));
  assert.ok(!bundle.code.includes(":has("));

  const dry = await enableCdpAndRestart({ dryRun: true, antigravityExe: "C:\\Antigravity\\Antigravity.exe" });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.restarted, false);
});
