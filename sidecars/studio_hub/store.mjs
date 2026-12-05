import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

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
      themeId: "prism-aurora",
      surfaceMode: "liquid-glass",
      fontId: "auto",
      wallpaperId: null,
      lockLayoutId: "macos-frosted"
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
      customFontName: ""
    },
    media: {
      activeId: null,
      lockScreenId: null,
      playlistIds: [],
      playlistIntervalSec: 300,
      pauseWhenHidden: true
    },
    tokenPool: {
      limit5hTokens: 10000000,
      cacheReadWeight: 0.1,
      contextWindowOverride: 0,
      warnRemainingPct: 20,
      softGateEnabled: false,
      softGateMode: "warn",
      showInlineBar: true
    }
  };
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
      config = deepMerge(config, partial);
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
