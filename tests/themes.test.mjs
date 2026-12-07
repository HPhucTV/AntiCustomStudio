import test from "node:test";
import assert from "node:assert/strict";
import {
  listThemes,
  listSurfaces,
  listFonts,
  buildThemeCss,
  buildAntigravityHostCss,
  sanitizeCssImageUrl
} from "../sidecars/studio_hub/themes.mjs";

test("prism-aurora is the first default theme, alongside 7 themes, 3 surfaces, and 8 fonts", () => {
  const themes = listThemes();
  assert.equal(themes.length, 7);
  assert.equal(themes[0].id, "prism-aurora");
  assert.equal(listSurfaces().length, 3);
  assert.equal(listFonts().length, 8);
});

test("buildThemeCss emits Prism Aurora nebula variables and avoids global :has()", () => {
  const css = buildThemeCss({
    id: "prism-aurora",
    surfaceMode: "liquid-glass",
    fontId: "custom",
    customFontName: "JetBrains Mono; } body { display: none;",
    opacity: 0.84,
    blurPx: 16,
    auroraIntensity: 0.9
  });

  assert.ok(css.includes('--acs-bg: #090B10'));
  assert.ok(css.includes('--acs-accent: #60A5FA'));
  assert.ok(css.includes('--acs-aurora-left:'));
  assert.ok(css.includes('--acs-prism-ring:'));
  assert.ok(!css.includes(":has("));
  assert.ok(!css.includes("display: none"));
  assert.ok(css.includes("JetBrains Mono"));
});

test("buildAntigravityHostCss uses prebakedGlass (backdrop-filter: none) for static media and preserves blur otherwise", () => {
  const prebakedCss = buildAntigravityHostCss(
    { id: "prism-aurora", surfaceMode: "liquid-glass", blurPx: 16, prebakedGlass: true },
    { hasMedia: true, hasVideoMedia: false }
  );
  assert.ok(!prebakedCss.includes("backdrop-filter: blur("));
  assert.ok(prebakedCss.includes("backdrop-filter: none !important;"));
  assert.ok(!prebakedCss.includes(":has("));

  const videoCss = buildAntigravityHostCss(
    { id: "prism-aurora", surfaceMode: "liquid-glass", blurPx: 16, prebakedGlass: true },
    { hasMedia: true, hasVideoMedia: true }
  );
  assert.ok(videoCss.includes("backdrop-filter: blur(16.0px) saturate(165%) !important;"));

  const disabledPrebakedCss = buildAntigravityHostCss(
    { id: "prism-aurora", surfaceMode: "liquid-glass", blurPx: 16, prebakedGlass: false },
    { hasMedia: true, hasVideoMedia: false }
  );
  assert.ok(disabledPrebakedCss.includes("backdrop-filter: blur(16.0px) saturate(165%) !important;"));
});

test("buildAntigravityHostCss includes wideTableScroll CSS by default and omits when disabled", () => {
  const defaultCss = buildAntigravityHostCss({ id: "prism-aurora" });
  assert.ok(defaultCss.includes('.agy-shell [data-testid="agent-response"] .md-table-wrap'));
  assert.ok(defaultCss.includes("overflow-x: auto !important;"));
  assert.ok(!defaultCss.includes(":has("));

  const disabledCss = buildAntigravityHostCss({ id: "prism-aurora", wideTableScroll: false });
  assert.ok(!disabledCss.includes(".md-table-wrap"));
});

test("sanitizeCssImageUrl and buildAntigravityHostCss handle safe and malicious avatar URLs", () => {
  assert.equal(sanitizeCssImageUrl("https://example.com/avatar.png"), "https://example.com/avatar.png");
  assert.equal(sanitizeCssImageUrl("http://127.0.0.1:8080/a.png"), "http://127.0.0.1:8080/a.png");
  assert.equal(sanitizeCssImageUrl("http://localhost:3000/a.png"), "http://localhost:3000/a.png");
  assert.equal(sanitizeCssImageUrl("data:image/png;base64,iVBORw0KGgo="), "data:image/png;base64,iVBORw0KGgo=");
  assert.equal(sanitizeCssImageUrl("blob:https://example.com/1234"), "blob:https://example.com/1234");

  assert.equal(sanitizeCssImageUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeCssImageUrl('"); body{display:none}'), "");
  assert.equal(sanitizeCssImageUrl("https://example.com/a.png;body{display:none}"), "");
  assert.equal(sanitizeCssImageUrl("https://example.com/a.png\\test"), "");

  const avatarCss = buildAntigravityHostCss(
    { id: "prism-aurora" },
    { profile: { avatarUrl: "https://example.com/avatar.png", avatarSize: 64, avatarRadius: 100 } }
  );
  assert.ok(avatarCss.includes('.agy-shell [data-testid="user-message"]'));
  assert.ok(avatarCss.includes('.agy-shell [data-testid="user-message"]::after'));
  assert.ok(avatarCss.includes("padding-right: 58px !important;"));
  assert.ok(avatarCss.includes("width: 48px !important;"));
  assert.ok(avatarCss.includes("height: 48px !important;"));
  assert.ok(avatarCss.includes("border-radius: 50% !important;"));
  assert.ok(avatarCss.includes('background-image: url("https://example.com/avatar.png") !important;'));
  assert.ok(!avatarCss.includes(":has("));

  const maliciousCss = buildAntigravityHostCss(
    { id: "prism-aurora" },
    { profile: { avatarUrl: '"); body{display:none}', avatarSize: 28, avatarRadius: 50 } }
  );
  assert.ok(!maliciousCss.includes('[data-testid="user-message"]::after'));
  assert.ok(!maliciousCss.includes("display:none"));
});
