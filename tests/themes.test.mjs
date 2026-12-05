import test from "node:test";
import assert from "node:assert/strict";
import { listThemes, listSurfaces, listFonts, buildThemeCss } from "../sidecars/studio_hub/themes.mjs";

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
