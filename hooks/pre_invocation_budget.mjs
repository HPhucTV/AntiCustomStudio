import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { collectTelemetry } from "../sidecars/studio_hub/telemetry.mjs";

export async function evaluateBudgetHook({ dataDir, brainDir, nowMs } = {}) {
  const configPath = path.join(dataDir, "studio_config.json");
  let config;
  try {
    config = JSON.parse(await fs.readFile(configPath, "utf8"));
  } catch {
    return {};
  }

  const tokenPool = config?.tokenPool;
  if (!tokenPool?.softGateEnabled) {
    return {};
  }

  const telemetry = await collectTelemetry({ brainDir, tokenPool, nowMs });
  const rem = telemetry.window5h.remainingPct;
  const warnAt = Number(tokenPool.warnRemainingPct ?? 20);

  if (rem > warnAt) {
    return {};
  }

  const msg = `[AntiCustom Studio] Pool Token 5h cá nhân còn ${rem}% (${telemetry.window5h.usedTokens.toLocaleString("en-US")} / ${telemetry.window5h.limitTokens.toLocaleString("en-US")} tokens). Khuyến nghị dùng /compact hoặc nghỉ ngắn (${telemetry.window5h.resetInMinutes} phút nữa hồi dần).`;

  if (tokenPool.softGateMode === "block" && rem <= 0) {
    return {
      injectSteps: [{ errorMessage: { userMessage: msg } }],
      terminationBehavior: "terminate"
    };
  }

  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: msg,
          metadata: { user_markdown: `> **Cảnh báo Ngân sách Token cá nhân:** Còn **${rem}%** trong pool 5h.` }
        }
      }
    ]
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    // Drain stdin without blocking
    for await (const _chunk of process.stdin) {
      // no-op
    }
    const dataDir = process.env.PLUGIN_DATA || path.resolve(import.meta.dirname, "../data");
    const result = await evaluateBudgetHook({ dataDir });
    process.stdout.write(JSON.stringify(result));
  } catch {
    process.stdout.write("{}");
  }
}
