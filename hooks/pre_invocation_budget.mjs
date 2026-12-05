import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { collectTelemetry, getDefaultConversationsDir } from "../sidecars/studio_hub/telemetry.mjs";

export async function evaluateBudgetHook({ dataDir, conversationsDir = getDefaultConversationsDir(), nowMs } = {}) {
  const configPath = path.join(dataDir, "studio_config.json");
  let config;
  try {
    config = JSON.parse(await fs.readFile(configPath, "utf8"));
  } catch {
    return {};
  }

  const injectSteps = [];

  const ps = config?.promptStudio;
  if (ps?.injectViaHook) {
    const text = String(ps.lastComposedPrompt || ps.customConstraints || "").trim();
    if (text) {
      injectSteps.push({
        systemMessage: {
          systemMessage: `[AntiCustom Studio Prompt Context]\n${text}`
        }
      });
    }
  }

  const tokenPool = config?.tokenPool;
  if (tokenPool?.softGateEnabled) {
    const activeProfile = config?.profiles?.[config?.activeProfileId];
    const quotaAnchor = activeProfile?.quotaAnchor || null;
    const telemetry = await collectTelemetry({ conversationsDir, tokenPool, quotaAnchor, nowMs });
    const rem = telemetry.window5h.remainingPct;
    const warnAt = Number(tokenPool.warnRemainingPct ?? 20);

    if (rem <= warnAt) {
      const msg = `[AntiCustom Studio] Pool Token 5h còn ${rem}% (${telemetry.window5h.weightedTokens.toLocaleString("en-US")} / ${telemetry.window5h.limitTokens.toLocaleString("en-US")} tokens · hồi sau ${telemetry.window5h.countdownText}). Khuyến nghị dùng /compact hoặc nghỉ ngắn.`;
      if (tokenPool.softGateMode === "block" && rem <= 0) {
        return {
          injectSteps: [...injectSteps, { errorMessage: { userMessage: msg } }],
          terminationBehavior: "terminate"
        };
      }
      injectSteps.push({
        systemMessage: {
          systemMessage: msg,
          metadata: { user_markdown: `> **Cảnh báo Ngân sách Token cá nhân:** Còn **${rem}%** trong pool 5h.` }
        }
      });
    }
  }

  return injectSteps.length > 0 ? { injectSteps } : {};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    for await (const _chunk of process.stdin) {
      // drain stdin
    }
    const dataDir = process.env.PLUGIN_DATA || path.resolve(import.meta.dirname, "../data");
    const result = await evaluateBudgetHook({ dataDir });
    process.stdout.write(JSON.stringify(result));
  } catch {
    process.stdout.write("{}");
  }
}
