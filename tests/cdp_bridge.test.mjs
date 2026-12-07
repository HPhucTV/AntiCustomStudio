import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {
  isAntigravityUiTarget,
  resolveDevToolsPortCandidates,
  buildPageRuntimeScript,
  createCdpBridge,
  GREETING_RX,
  matchesDefaultGreeting,
  sanitizeBgPosition,
  computeHoleClipPath
} from "../sidecars/studio_hub/cdp_bridge.mjs";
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
  assert.ok(bundle.code.includes("releaseVideoDecoder"));
  assert.ok(bundle.code.includes("sidebar-navigation-items"));
  assert.ok(bundle.code.includes("acs-metrics-style"));
  assert.ok(bundle.code.includes("AbortController"));
  assert.ok(bundle.code.includes("syncPrebakedGlass"));
  assert.ok(!bundle.code.includes(":has("));
  assert.ok(!bundle.code.includes("transcript.jsonl"));

  const dry = await enableCdpAndRestart({ dryRun: true, antigravityExe: "C:\\Antigravity\\Antigravity.exe" });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.restarted, false);
});

test("matchesDefaultGreeting, sanitizeBgPosition, and computeHoleClipPath helpers", () => {
  assert.ok(GREETING_RX instanceof RegExp);
  assert.equal(matchesDefaultGreeting("Hey Duy, what should we build today?"), true);
  assert.equal(matchesDefaultGreeting("Good to see you, Duy. What's next?"), true);
  assert.equal(matchesDefaultGreeting("What should we build today?"), true);
  assert.equal(matchesDefaultGreeting("What are we building today?"), true);
  assert.equal(matchesDefaultGreeting("Welcome back, Duy!"), true);
  assert.equal(matchesDefaultGreeting("Where should we pick up?"), true);
  assert.equal(matchesDefaultGreeting("Ready to build?"), true);
  assert.equal(matchesDefaultGreeting("Ready when you are."), true);
  assert.equal(matchesDefaultGreeting("Refactor the auth module"), false);
  assert.equal(matchesDefaultGreeting(""), false);

  assert.equal(sanitizeBgPosition("center 30%"), "center 30%");
  assert.equal(sanitizeBgPosition("center center"), "center center");
  assert.equal(sanitizeBgPosition("center top"), "center top");
  assert.equal(sanitizeBgPosition("center bottom"), "center bottom");
  assert.equal(sanitizeBgPosition("50% 30%"), "50% 30%");
  assert.equal(sanitizeBgPosition("center; background:url(evil)"), "center 30%");
  assert.equal(sanitizeBgPosition(""), "center 30%");

  assert.equal(
    computeHoleClipPath(
      { left: 0, top: 0, width: 1200, height: 800 },
      { left: 700, top: 40, width: 480, height: 740 }
    ),
    "polygon(evenodd, 0 0, 1200px 0, 1200px 800px, 0 800px, 0 0, 700px 40px, 700px 780px, 1180px 780px, 1180px 40px, 700px 40px)"
  );
  assert.equal(computeHoleClipPath({ left: 0, top: 0, width: 0, height: 800 }, { left: 10, top: 10, width: 100, height: 100 }), "");
  assert.equal(computeHoleClipPath({ left: 0, top: 0, width: 500, height: 500 }, { left: 600, top: 600, width: 100, height: 100 }), "");
});

test("createCdpBridge hardens CDP lifecycle, avoids Runtime.enable, deduplicates idle polls, and cleans up on stop", async () => {
  const sent = [];
  class MockWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      queueMicrotask(() => this.onopen?.());
    }
    send(raw) {
      const msg = JSON.parse(raw);
      sent.push(msg);
      let result = {};
      if (msg.method === "Page.addScriptToEvaluateOnNewDocument") {
        result = { identifier: "doc-script-1" };
      } else if (msg.method === "Runtime.evaluate") {
        const expr = String(msg.params?.expression || "");
        if (expr.includes("readConversationId")) {
          result = { result: { value: "11111111-1111-1111-1111-111111111111" } };
        } else {
          result = { result: { value: true } };
        }
      }
      queueMicrotask(() => {
        this.onmessage?.({ data: JSON.stringify({ id: msg.id, result }) });
      });
    }
    close() {
      this.readyState = 3;
      this.onclose?.();
    }
  }

  const fetchImpl = async () => ({
    ok: true,
    json: async () => [
      {
        id: "target-1",
        type: "page",
        url: "https://127.0.0.1:9222/workbench.html",
        webSocketDebuggerUrl: "ws://127.0.0.1:9222/devtools/page/target-1"
      }
    ]
  });

  const bridge = createCdpBridge({
    port: 9222,
    getSnapshot: () => ({ theme: { id: "prism-aurora" } }),
    webSocketFactory: (url) => new MockWebSocket(url),
    fetchImpl
  });

  const ok1 = await bridge.attachIfAvailable();
  assert.equal(ok1, true);
  assert.equal(bridge.getActiveConversationId(), "11111111-1111-1111-1111-111111111111");

  const methods1 = sent.map((m) => m.method);
  assert.ok(methods1.includes("Page.enable"));
  assert.ok(methods1.includes("Page.setBypassCSP"));
  assert.ok(methods1.includes("Runtime.addBinding"));
  assert.ok(methods1.includes("Page.addScriptToEvaluateOnNewDocument"));
  assert.ok(!methods1.includes("Runtime.enable"));

  const bypassMsg = sent.find((m) => m.method === "Page.setBypassCSP");
  assert.deepEqual(bypassMsg.params, { enabled: true });

  const countAfterFirst = sent.length;
  const ok2 = await bridge.attachIfAvailable();
  assert.equal(ok2, true);
  const sentOnSecond = sent.slice(countAfterFirst);
  assert.equal(sentOnSecond.length, 0);

  await bridge.stop();
  const stopMethods = sent.slice(countAfterFirst).map((m) => m.method);
  assert.ok(stopMethods.includes("Page.removeScriptToEvaluateOnNewDocument"));
  const removeMsg = sent.find((m) => m.method === "Page.removeScriptToEvaluateOnNewDocument");
  assert.deepEqual(removeMsg.params, { identifier: "doc-script-1" });
  const disposeEval = sent.find(
    (m) => m.method === "Runtime.evaluate" && String(m.params?.expression || "").includes("dispose()")
  );
  assert.ok(disposeEval);

  const script = buildPageRuntimeScript({ owner: 456, initialState: {} }).code;
  assert.ok(script.includes("window.self !== window.top"));
  assert.ok(script.includes("DOMContentLoaded"));
  assert.ok(script.includes("galaxy-canvas"));
  assert.ok(script.includes("syncGalaxyCanvas"));
  assert.ok(script.includes("prefers-reduced-motion"));
  assert.ok(!script.includes(":has("));
});
