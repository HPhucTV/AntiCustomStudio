import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { evaluateTurnCompletion, buildWindowsAudioInvocation } from "../sidecars/studio_hub/audio_notifier.mjs";
import { handleStopHook } from "../hooks/stop_notify.mjs";

const BASE_AUDIO = {
  enabled: true,
  mode: "tts",
  completionText: "Xong rồi nha",
  errorText: "Có lỗi xảy ra",
  notifyOnError: true,
  volume: 85,
  voiceRate: 1,
  debounceMs: 1500
};

test("evaluateTurnCompletion suppresses premature, canceled, and debounced stops", () => {
  assert.equal(evaluateTurnCompletion({ fullyIdle: false }, {}, BASE_AUDIO, 5000).shouldNotify, false);
  assert.equal(evaluateTurnCompletion({ continuationActive: true, fullyIdle: true }, {}, BASE_AUDIO, 5000).shouldNotify, false);
  assert.equal(evaluateTurnCompletion({ terminationReason: "USER_CANCELED", fullyIdle: true }, {}, BASE_AUDIO, 5000).shouldNotify, false);
  assert.equal(evaluateTurnCompletion({ terminationReason: "NO_TOOL_CALL", fullyIdle: true }, { lastNotifiedAt: 4500 }, BASE_AUDIO, 5000).shouldNotify, false);
  assert.equal(
    evaluateTurnCompletion(
      { conversationId: "c1", executionNum: 2, terminationReason: "NO_TOOL_CALL", fullyIdle: true },
      { lastConversationId: "c1", lastExecutionNum: 2, lastNotifiedAt: 1000 },
      BASE_AUDIO,
      5000
    ).shouldNotify,
    false
  );

  const ok = evaluateTurnCompletion(
    { conversationId: "c1", executionNum: 3, terminationReason: "NO_TOOL_CALL", fullyIdle: true },
    { lastConversationId: "c1", lastExecutionNum: 2, lastNotifiedAt: 1000 },
    BASE_AUDIO,
    5000
  );
  assert.equal(ok.shouldNotify, true);
  assert.equal(ok.kind, "complete");
  assert.equal(ok.text, "Xong rồi nha");
});

test("buildWindowsAudioInvocation passes text via ACS_TTS_TEXT env var without shell interpolation", () => {
  const malicious = 'Done"; Start-Process calc.exe; #';
  const inv = buildWindowsAudioInvocation({ mode: "tts", text: malicious, volume: 90, voiceRate: 2 });
  assert.equal(inv.command, "powershell.exe");
  assert.equal(inv.env.ACS_TTS_TEXT, malicious);
  assert.ok(!inv.args.join(" ").includes("calc.exe"));
  assert.ok(inv.args.join(" ").includes("$env:ACS_TTS_TEXT"));
});

test("handleStopHook persists stop_state and suppresses rapid repeat calls", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "acs-stop-"));
  await fs.writeFile(path.join(dir, "studio_config.json"), JSON.stringify({ audio: BASE_AUDIO }), "utf8");

  const payload = { conversationId: "conv-1", executionNum: 1, terminationReason: "NO_TOOL_CALL", fullyIdle: true };
  await handleStopHook({ payload, dataDir: dir, nowMs: 10000, dryRun: true });
  const state1 = JSON.parse(await fs.readFile(path.join(dir, "stop_state.json"), "utf8"));
  assert.equal(state1.lastNotifiedAt, 10000);

  // Rapid duplicate within debounce window must not update lastNotifiedAt
  await handleStopHook({ payload: { ...payload, executionNum: 2 }, dataDir: dir, nowMs: 10500, dryRun: true });
  const state2 = JSON.parse(await fs.readFile(path.join(dir, "stop_state.json"), "utf8"));
  assert.equal(state2.lastNotifiedAt, 10000);

  await fs.rm(dir, { recursive: true, force: true });
});
