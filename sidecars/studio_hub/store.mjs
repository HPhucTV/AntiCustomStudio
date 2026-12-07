import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { detectAccountSwitch } from "./quota_parser.mjs";

const PROFILE_IDS = ["U1", "U2", "U3", "U4", "U5", "U6", "U7", "U8"];

export function createDefaultConfig() {
  const profiles = {};
  for (const id of PROFILE_IDS) {
    profiles[id] = {
      id,
      studioTitle: "AntiCustom Studio",
      greeting: "Chào mừng chủ nhân về nhà",
      operatorId: id === "U1" ? "#0042" : `#00${id.slice(1)}0`,
      avatarUrl: "",
      avatarSize: 28,
      avatarRadius: 50,
      enableGreetingReplace: true,
      themeId: "prism-aurora",
      surfaceMode: "liquid-glass",
      fontId: "auto",
      wallpaperId: null,
      lockLayoutId: "macos-frosted",
      quotaAnchor: null
    };
  }
  return {
    schemaVersion: 1,
    activeProfileId: "U1",
    profiles,
    theme: {
      id: "prism-aurora",
      surfaceMode: "liquid-glass",
      fontId: "auto",
      opacity: 0.84,
      blurPx: 16,
      auroraIntensity: 0.9,
      codeDustOpacity: 0.045,
      syncTitlebar: true,
      customFontName: "",
      galaxyFx: "auto",
      prebakedGlass: true,
      wideTableScroll: true
    },
    media: {
      activeId: null,
      lockScreenId: null,
      playlistIds: [],
      playlistIntervalSec: 300,
      pauseWhenHidden: true,
      bgPosition: "center 30%"
    },
    tokenPool: {
      limit5hTokens: 50000000,
      limitWeeklyTokens: 250000000,
      cacheReadWeight: 0.05,
      contextWindowOverride: 0,
      warnRemainingPct: 20,
      softGateEnabled: false,
      softGateMode: "warn",
      showInlineBar: true,
      showWeeklyInBar: false,
      cacheDisplayMode: "latest",
      windowResetAtMs: 0,
      calibratedV2: true
    },
    lockScreen: {
      enabled: true,
      showBootHud: true,
      layoutId: "macos-frosted",
      fxType: "neon_rain",
      fxDensity: "medium",
      blurPx: 14,
      shortcut: "Ctrl+Shift+L",
      greetingOverride: "",
      pinHash: "",
      pinSalt: ""
    },
    audio: {
      enabled: true,
      mode: "tts",
      completionText: "Tác vụ đã hoàn tất.",
      errorText: "Phát hiện lỗi trong tác vụ.",
      notifyOnError: true,
      volume: 80,
      voiceRate: 0,
      debounceMs: 1500
    },
    promptStudio: {
      selectedSkills: [],
      selectedFormId: "",
      selectedReaProfileId: "mobile-android",
      selectedReaTools: [],
      customConstraints: "",
      injectViaHook: false,
      lastComposedPrompt: ""
    },
    i18n: {
      enabled: false,
      customTerms: {}
    },
    health: {
      gpuSaverMode: false
    }
  };
}

export function sanitizeConfigForClient(cfg) {
  const out = structuredClone(cfg);
  const hasPin = Boolean(out.lockScreen?.pinHash && out.lockScreen?.pinSalt);
  if (out.lockScreen) {
    delete out.lockScreen.pinHash;
    delete out.lockScreen.pinSalt;
    out.lockScreen.hasPin = hasPin;
  }
  return out;
}

function deepMerge(target, source) {
  const out = structuredClone(target);
  for (const [k, v] of Object.entries(source || {})) {
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      out[k] &&
      typeof out[k] === "object" &&
      !Array.isArray(out[k])
    ) {
      out[k] = deepMerge(out[k], v);
    } else if (v !== undefined) {
      out[k] = structuredClone(v);
    }
  }
  return out;
}

async function writeAtomicJson(filePath, data) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmpPath, filePath);
}

export async function createStore(dataDir) {
  await fs.mkdir(dataDir, { recursive: true });
  const configPath = path.join(dataDir, "studio_config.json");
  let config = createDefaultConfig();

  try {
    const raw = await fs.readFile(configPath, "utf8");
    const parsed = JSON.parse(raw);
    config = deepMerge(config, parsed);
    if (
      !parsed?.tokenPool?.calibratedV2
      && parsed?.tokenPool?.limit5hTokens === 10000000
      && parsed?.tokenPool?.cacheReadWeight === 0.1
    ) {
      config.tokenPool.limit5hTokens = 50000000;
      config.tokenPool.cacheReadWeight = 0.05;
      config.tokenPool.calibratedV2 = true;
      await writeAtomicJson(configPath, config);
    }
  } catch (err) {
    if (err.code !== "ENOENT") {
      try {
        const corruptPath = path.join(dataDir, `studio_config.corrupt.${Date.now()}.json`);
        await fs.rename(configPath, corruptPath);
      } catch {
        // Ignore if file disappeared concurrently
      }
    }
    await writeAtomicJson(configPath, config);
  }

  return {
    dataDir,
    configPath,
    getConfig() {
      return structuredClone(config);
    },
    async patchConfig(partial) {
      const sanitizedPartial = structuredClone(partial || {});
      if (sanitizedPartial.lockScreen) {
        delete sanitizedPartial.lockScreen.pinHash;
        delete sanitizedPartial.lockScreen.pinSalt;
      }
      config = deepMerge(config, sanitizedPartial);
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    },
    getActiveQuotaAnchor() {
      const profile = config.profiles?.[config.activeProfileId];
      return profile?.quotaAnchor ? structuredClone(profile.quotaAnchor) : null;
    },
    async syncQuotaAnchor({ source = "dom-sync", groups = null, fiveHour = null, weekly = null, syncedAtMs = Date.now() } = {}) {
      const profileId = config.activeProfileId;
      const profile = config.profiles[profileId];
      const prevAnchor = profile?.quotaAnchor || null;
      const switchCheck = detectAccountSwitch(prevAnchor, { primary: { fiveHour, weekly } }, syncedAtMs);

      const nextAnchor = {
        source,
        syncedAtMs,
        fiveHour: fiveHour || (switchCheck.switched ? null : prevAnchor?.fiveHour || null),
        weekly: weekly || (switchCheck.switched ? null : prevAnchor?.weekly || null),
        groups: groups || (switchCheck.switched ? null : prevAnchor?.groups || null)
      };

      profile.quotaAnchor = nextAnchor;
      await writeAtomicJson(configPath, config);
      return {
        anchor: structuredClone(nextAnchor),
        accountSwitched: switchCheck.switched,
        switchReason: switchCheck.reason
      };
    },
    async resetAccountQuota({ nowMs = Date.now() } = {}) {
      const profileId = config.activeProfileId;
      const profile = config.profiles[profileId];
      const nextAnchor = {
        source: "account-reset",
        syncedAtMs: nowMs,
        fiveHour: { remainingPct: 100, resetAtMs: 0, refreshInText: "" },
        weekly: { remainingPct: 100, resetAtMs: 0, refreshInText: "" },
        groups: null
      };
      profile.quotaAnchor = nextAnchor;
      await writeAtomicJson(configPath, config);
      return structuredClone(nextAnchor);
    },
    async setLockPinHashes(pinHash, pinSalt) {
      config.lockScreen.pinHash = String(pinHash || "");
      config.lockScreen.pinSalt = String(pinSalt || "");
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    },
    async updateProfile(profileId, partial) {
      if (!PROFILE_IDS.includes(profileId)) {
        throw new Error(`Invalid profile ID: ${profileId}`);
      }
      config.profiles[profileId] = deepMerge(config.profiles[profileId], partial);
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    },
    async switchProfile(profileId) {
      if (!PROFILE_IDS.includes(profileId)) {
        throw new Error(`Invalid profile ID: ${profileId}`);
      }
      config.activeProfileId = profileId;
      const p = config.profiles[profileId];
      config.theme.id = p.themeId;
      config.theme.surfaceMode = p.surfaceMode;
      config.theme.fontId = p.fontId;
      config.media.activeId = p.wallpaperId;
      config.lockScreen.layoutId = p.lockLayoutId || "macos-frosted";
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    },
    async replaceConfig(nextConfig) {
      const currentPinHash = config.lockScreen?.pinHash || "";
      const currentPinSalt = config.lockScreen?.pinSalt || "";
      const cleanNext = structuredClone(nextConfig || {});
      if (cleanNext.lockScreen) {
        delete cleanNext.lockScreen.pinHash;
        delete cleanNext.lockScreen.pinSalt;
      }
      config = deepMerge(createDefaultConfig(), cleanNext);
      config.lockScreen.pinHash = currentPinHash;
      config.lockScreen.pinSalt = currentPinSalt;
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    },
    async resetDefaults() {
      config = createDefaultConfig();
      await writeAtomicJson(configPath, config);
      return structuredClone(config);
    }
  };
}
