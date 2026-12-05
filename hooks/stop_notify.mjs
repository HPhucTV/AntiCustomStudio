import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { evaluateTurnCompletion, triggerAudioNotification } from "../sidecars/studio_hub/audio_notifier.mjs";

async function writeAtomicJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

export async function handleStopHook({ payload = {}, dataDir, nowMs = Date.now(), dryRun = false } = {}) {
  let config;
  try {
    config = JSON.parse(await fs.readFile(path.join(dataDir, "studio_config.json"), "utf8"));
  } catch {
    return {};
  }

  const audioConfig = config?.audio;
  const statePath = path.join(dataDir, "stop_state.json");
  let prevState = {};
  try {
    prevState = JSON.parse(await fs.readFile(statePath, "utf8"));
  } catch {
    prevState = {};
  }

  const decision = evaluateTurnCompletion(payload, prevState, audioConfig, nowMs);
  if (!decision.shouldNotify) {
    return {};
  }

  await writeAtomicJson(statePath, decision.nextState);
  triggerAudioNotification(audioConfig, { text: decision.text, dryRun });
  return {};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const chunks = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    const payload = raw ? JSON.parse(raw) : {};
    const dataDir = process.env.PLUGIN_DATA || path.resolve(import.meta.dirname, "../data");
    const result = await handleStopHook({ payload, dataDir });
    process.stdout.write(JSON.stringify(result));
  } catch {
    process.stdout.write("{}");
  }
}
