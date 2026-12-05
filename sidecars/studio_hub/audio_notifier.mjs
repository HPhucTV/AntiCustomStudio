import { spawn } from "node:child_process";

export function evaluateTurnCompletion(payload = {}, prevState = {}, audioConfig = {}, nowMs = Date.now()) {
  if (!audioConfig?.enabled || audioConfig.mode === "off") {
    return { shouldNotify: false, reason: "disabled" };
  }
  if (payload.continuationActive === true) {
    return { shouldNotify: false, reason: "continuation_active" };
  }
  if (payload.fullyIdle === false) {
    return { shouldNotify: false, reason: "not_idle" };
  }
  if (payload.terminationReason === "USER_CANCELED") {
    return { shouldNotify: false, reason: "user_canceled" };
  }

  const isError = payload.terminationReason === "ERROR" || Boolean(payload.error);
  if (isError && audioConfig.notifyOnError === false) {
    return { shouldNotify: false, reason: "error_muted" };
  }

  const debounceMs = Math.max(0, Number(audioConfig.debounceMs ?? 1500));
  if (prevState?.lastNotifiedAt && nowMs - prevState.lastNotifiedAt < debounceMs) {
    return { shouldNotify: false, reason: "debounced" };
  }

  const convId = String(payload.conversationId || "");
  const execNum = payload.executionNum ?? 0;
  if (convId && prevState?.lastConversationId === convId && prevState?.lastExecutionNum === execNum) {
    return { shouldNotify: false, reason: "duplicate_turn" };
  }

  const text = isError
    ? String(audioConfig.errorText || "Phát hiện lỗi trong tác vụ.")
    : String(audioConfig.completionText || "Tác vụ đã hoàn tất.");

  return {
    shouldNotify: true,
    kind: isError ? "error" : "complete",
    text,
    nextState: {
      lastNotifiedAt: nowMs,
      lastConversationId: convId,
      lastExecutionNum: execNum
    }
  };
}

export function sanitizeTtsText(text) {
  return String(text || "Tác vụ đã hoàn tất.")
    .replace(/[\r\n\t\x00-\x1f]/g, " ")
    .trim()
    .slice(0, 240);
}

export function buildWindowsAudioInvocation({ mode = "tts", text = "", volume = 80, voiceRate = 0 } = {}) {
  const cleanText = sanitizeTtsText(text);
  const clampedVol = Math.min(100, Math.max(0, Math.round(Number(volume) || 80)));
  const clampedRate = Math.min(10, Math.max(-10, Math.round(Number(voiceRate) || 0)));

  if (mode === "beep") {
    return {
      command: "powershell.exe",
      args: [
        "-NoProfile",
        "-NonInteractive",
        "-WindowStyle",
        "Hidden",
        "-Command",
        "[System.Media.SystemSounds]::Asterisk.Play()"
      ],
      env: { ...process.env, ACS_TTS_TEXT: cleanText }
    };
  }

  const script = [
    "Add-Type -AssemblyName System.Speech;",
    "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;",
    `$s.Volume = ${clampedVol};`,
    `$s.Rate = ${clampedRate};`,
    "if ($env:ACS_TTS_TEXT) { $s.Speak($env:ACS_TTS_TEXT) }"
  ].join(" ");

  return {
    command: "powershell.exe",
    args: ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script],
    env: { ...process.env, ACS_TTS_TEXT: cleanText }
  };
}

export function triggerAudioNotification(audioConfig = {}, { text, dryRun = false, spawnImpl = spawn } = {}) {
  if (!audioConfig?.enabled || audioConfig.mode === "off") {
    return { triggered: false, reason: "disabled" };
  }
  const invocation = buildWindowsAudioInvocation({
    mode: audioConfig.mode || "tts",
    text: text || audioConfig.completionText || "Tác vụ đã hoàn tất.",
    volume: audioConfig.volume,
    voiceRate: audioConfig.voiceRate
  });

  if (dryRun || process.platform !== "win32") {
    return { triggered: true, dryRun: true, invocation };
  }

  const child = spawnImpl(invocation.command, invocation.args, {
    env: invocation.env,
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  child.unref?.();
  return { triggered: true, dryRun: false, pid: child.pid ?? null };
}
