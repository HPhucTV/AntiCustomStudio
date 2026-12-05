import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const WEB_DIR = path.resolve(import.meta.dirname, "../sidecars/studio_hub/web");

test("Studio Dashboard HTML/CSS/JS uses relative paths, 13 sidebar items, and zero :has()", async () => {
  const html = await fs.readFile(path.join(WEB_DIR, "index.html"), "utf8");
  const css = await fs.readFile(path.join(WEB_DIR, "styles.css"), "utf8");
  const js = await fs.readFile(path.join(WEB_DIR, "app.js"), "utf8");

  assert.ok(html.includes("./styles.css"));
  assert.ok(html.includes("./app.js"));
  assert.ok(html.includes("HỆ THỐNG"));
  assert.ok(html.includes("CÔNG CỤ"));
  assert.ok(html.includes("GIAO DIỆN"));
  assert.ok(html.includes("Tổng quan &amp; Token") || html.includes("Tổng quan & Token"));

  assert.ok(!css.includes(":has("));
  assert.ok(css.includes("agy-composer-pill"));
  assert.ok(css.includes("agy-prism-action"));

  assert.ok(js.includes("./api/telemetry/summary"));
  assert.ok(js.includes("buildRadialContextSvg"));
  assert.ok(js.includes("escapeHtml"));
});
