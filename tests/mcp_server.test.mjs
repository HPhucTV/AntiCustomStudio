import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { handleMcpRequest } from "../mcp/studio_mcp.mjs";
import { evaluateBudgetHook } from "../hooks/pre_invocation_budget.mjs";

test("MCP server handles initialize, tools/list, and all 3 tools/call handlers", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "acs-mcp-"));
  const dataDir = path.join(tmp, "data");
  const skillsDir = path.join(tmp, "skills");
  await fs.mkdir(dataDir, { recursive: true });
  await fs.mkdir(path.join(skillsDir, "alpha-skill"), { recursive: true });
  await fs.writeFile(path.join(skillsDir, "alpha-skill", "SKILL.md"), "---\nname: alpha-skill\ndescription: Alpha helper\n---\n", "utf8");
  await fs.writeFile(path.join(dataDir, "studio_config.json"), JSON.stringify({ promptStudio: { customConstraints: "Keep ESM" } }), "utf8");

  const init = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "initialize" }, { dataDir, skillsDir });
  assert.equal(init.result.serverInfo.name, "anti-custom-studio");

  const list = await handleMcpRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" }, { dataDir, skillsDir });
  assert.equal(list.result.tools.length, 3);

  const ctxRes = await handleMcpRequest({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "studio_get_active_prompt_context", arguments: {} } }, { dataDir, skillsDir });
  assert.ok(ctxRes.result.content[0].text.includes("Keep ESM"));

  const skillRes = await handleMcpRequest({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "studio_search_skills", arguments: { query: "alpha" } } }, { dataDir, skillsDir });
  assert.ok(skillRes.result.content[0].text.includes("alpha-skill"));

  const reaRes = await handleMcpRequest({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "studio_list_rea_profiles", arguments: {} } }, { dataDir, skillsDir });
  assert.ok(reaRes.result.content[0].text.includes("mobile-android"));

  await fs.rm(tmp, { recursive: true, force: true });
});

test("PreInvocation hook injects promptStudio context when injectViaHook is enabled", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-pre-"));
  await fs.writeFile(
    path.join(dataDir, "studio_config.json"),
    JSON.stringify({
      tokenPool: { softGateEnabled: false },
      promptStudio: { injectViaHook: true, lastComposedPrompt: "Use strict TDD." }
    }),
    "utf8"
  );

  const res = await evaluateBudgetHook({ dataDir });
  assert.equal(res.injectSteps.length, 1);
  assert.ok(res.injectSteps[0].systemMessage.systemMessage.includes("Use strict TDD."));
  await fs.rm(dataDir, { recursive: true, force: true });
});
