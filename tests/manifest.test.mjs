import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

test("plugin.json uses only official Antigravity top-level fields", async () => {
  const allowedKeys = new Set([
    "name",
    "displayName",
    "version",
    "description",
    "logo",
    "suggestedPrompts",
    "author",
    "homepage",
    "repository",
    "disabled"
  ]);
  const raw = await fs.readFile(path.join(ROOT, "plugin.json"), "utf8");
  const parsed = JSON.parse(raw);

  assert.equal(parsed.name, "anti-custom-studio");
  assert.equal(parsed.displayName, "AntiCustom Studio");
  assert.ok(Array.isArray(parsed.suggestedPrompts));
  assert.ok(parsed.suggestedPrompts.length <= 3);
  for (const key of Object.keys(parsed)) {
    assert.ok(allowedKeys.has(key), `Unexpected top-level field: ${key}`);
  }
});

test("sidecar.json configures AUX_PANE web UI", async () => {
  const raw = await fs.readFile(path.join(ROOT, "sidecars/studio_hub/sidecar.json"), "utf8");
  const parsed = JSON.parse(raw);

  assert.equal(parsed.command, "node");
  assert.deepEqual(parsed.args, ["server.mjs"]);
  assert.equal(parsed.has_web_ui, true);
  assert.equal(parsed.ui_config?.views?.[0]?.entrypoint, "SIDECAR_UI_ENTRYPOINT_AUX_PANE");
});

test("hooks.json uses flat PreInvocation and Stop handler arrays at plugin root", async () => {
  const raw = await fs.readFile(path.join(ROOT, "hooks.json"), "utf8");
  const parsed = JSON.parse(raw);
  const pre = parsed["token-budget-guard"]?.PreInvocation;
  const stop = parsed["audio-stop-notifier"]?.Stop;

  assert.ok(Array.isArray(pre));
  assert.equal(pre.length, 1);
  assert.equal(pre[0].type, "command");
  assert.equal(pre[0].matcher, undefined);
  assert.equal(pre[0].hooks, undefined);

  assert.ok(Array.isArray(stop));
  assert.equal(stop.length, 1);
  assert.equal(stop[0].type, "command");
  assert.equal(stop[0].matcher, undefined);
  assert.equal(stop[0].hooks, undefined);
});

test("mcp_config.json namespaces server under anti-custom-studio", async () => {
  const raw = await fs.readFile(path.join(ROOT, "mcp_config.json"), "utf8");
  const parsed = JSON.parse(raw);
  assert.ok(parsed.mcpServers["anti-custom-studio"]);
  assert.equal(parsed.mcpServers["anti-custom-studio"].command, "node");
});
