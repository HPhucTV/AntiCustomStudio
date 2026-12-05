import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { pathToFileURL } from "node:url";
import { scanLocalSkills, searchSkills, listReaProfiles } from "../sidecars/studio_hub/skills_rea_indexer.mjs";

const TOOLS = [
  {
    name: "studio_get_active_prompt_context",
    description: "Read the user's currently saved AntiCustom Studio Prompt Studio selection (skills, form, REA profile, constraints, and composed prompt).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "studio_search_skills",
    description: "Search locally installed Antigravity skills (~/.gemini/config/skills) by keyword.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keyword to filter skills" },
        limit: { type: "integer", minimum: 1, maximum: 50, description: "Max items to return" }
      },
      additionalProperties: false
    }
  },
  {
    name: "studio_list_rea_profiles",
    description: "List the 8 curated REA domain profiles configured in AntiCustom Studio.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  }
];

export async function handleMcpRequest(msg, { dataDir, skillsDir } = {}) {
  if (!msg || typeof msg !== "object") return null;
  const { id, method, params } = msg;

  if (method === "notifications/initialized") {
    return null;
  }
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "anti-custom-studio", version: "0.1.0" }
      }
    };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }
  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments || {};

    if (toolName === "studio_get_active_prompt_context") {
      let promptStudio = {};
      try {
        const cfg = JSON.parse(await fs.readFile(path.join(dataDir, "studio_config.json"), "utf8"));
        promptStudio = cfg.promptStudio || {};
      } catch {
        promptStudio = {};
      }
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(promptStudio, null, 2) }] }
      };
    }

    if (toolName === "studio_search_skills") {
      const skills = await scanLocalSkills({ skillsDir });
      const res = searchSkills(skills, { query: args.query || "", limit: args.limit || 20 });
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(res, null, 2) }] }
      };
    }

    if (toolName === "studio_list_rea_profiles") {
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(listReaProfiles(), null, 2) }] }
      };
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Unknown tool: ${toolName}` }
    };
  }

  if (id !== undefined) {
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  }
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dataDir = process.env.PLUGIN_DATA || path.resolve(import.meta.dirname, "../data");
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed);
      const res = await handleMcpRequest(req, { dataDir });
      if (res) process.stdout.write(`${JSON.stringify(res)}\n`);
    } catch {
      // Ignore malformed JSON-RPC line
    }
  });
}
