import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { stripJsonComments, scanInstalledPlugins } from "../sidecars/studio_hub/conflict_scanner.mjs";

test("stripJsonComments removes comments safely while keeping https:// URLs intact", () => {
  const jsonc = `{
    // line comment
    "name": "demo",
    "homepage": "https://example.com/docs", /* block */
  }`;
  const parsed = JSON.parse(stripJsonComments(jsonc));
  assert.equal(parsed.name, "demo");
  assert.equal(parsed.homepage, "https://example.com/docs");
});

test("scanInstalledPlugins detects duplicate names, duplicate MCP servers, misplaced hooks, and unknown keys", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "acs-plug-"));

  await fs.mkdir(path.join(root, "plug-a", "hooks"), { recursive: true });
  await fs.writeFile(path.join(root, "plug-a", "plugin.json"), JSON.stringify({ name: "shared-name", extraKey: 1 }), "utf8");
  await fs.writeFile(path.join(root, "plug-a", "mcp_config.json"), JSON.stringify({ mcpServers: { search: {} } }), "utf8");
  await fs.writeFile(path.join(root, "plug-a", "hooks", "hooks.json"), "{}", "utf8");

  await fs.mkdir(path.join(root, "plug-b"), { recursive: true });
  await fs.writeFile(path.join(root, "plug-b", "plugin.json"), JSON.stringify({ name: "shared-name" }), "utf8");
  await fs.writeFile(path.join(root, "plug-b", "mcp_config.json"), JSON.stringify({ mcpServers: { search: {} } }), "utf8");

  const res = await scanInstalledPlugins({ pluginsDir: root });
  assert.equal(res.total, 2);
  assert.equal(res.plugins[0].customizationLink, "customization://plug-a");

  const types = new Set(res.conflicts.map((c) => c.type));
  assert.ok(types.has("unknown_manifest_keys"));
  assert.ok(types.has("duplicate_plugin_name"));
  assert.ok(types.has("duplicate_mcp_server"));
  assert.ok(types.has("misplaced_hooks_json"));

  await fs.rm(root, { recursive: true, force: true });
});
