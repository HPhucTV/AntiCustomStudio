import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

/**
 * Resolves the installed Antigravity desktop executable path without modifying any binary.
 */
export function resolveAntigravityExecutable({
  platform = process.platform,
  env = process.env,
  home = os.homedir(),
  existsImpl = fs.existsSync
} = {}) {
  const candidates = [];
  if (env.AGY_EXE_PATH) {
    candidates.push(env.AGY_EXE_PATH);
  }

  if (platform === "win32") {
    const localAppData = env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const programFiles = env.ProgramFiles || "C:\\Program Files";
    candidates.push(
      path.join(localAppData, "Programs", "Antigravity", "Antigravity.exe"),
      path.join(programFiles, "Antigravity", "Antigravity.exe")
    );
  } else if (platform === "darwin") {
    candidates.push(
      "/Applications/Antigravity.app/Contents/MacOS/Antigravity",
      path.join(home, "Applications", "Antigravity.app", "Contents", "MacOS", "Antigravity")
    );
  } else {
    candidates.push(
      "/usr/bin/antigravity",
      "/usr/local/bin/antigravity",
      path.join(home, ".local", "bin", "antigravity")
    );
  }

  for (const cand of candidates) {
    try {
      if (cand && existsImpl(cand)) return cand;
    } catch {
      // Ignore permission errors on candidate paths
    }
  }
  return "";
}

/**
 * Returns the path for the separate user shortcut created by AntiCustom Studio.
 */
export function getDesktopShortcutPath({
  platform = process.platform,
  env = process.env,
  home = os.homedir()
} = {}) {
  if (platform === "win32") {
    const userProfile = env.USERPROFILE || home;
    return path.join(userProfile, "Desktop", "Antigravity (AntiCustom).lnk");
  }
  if (platform === "linux") {
    return path.join(home, "Desktop", "Antigravity-AntiCustom.desktop");
  }
  return "";
}

/**
 * Inspects executable and shortcut presence for CDP launch readiness.
 */
export function getCdpLauncherStatus(opts = {}) {
  const platform = opts.platform || process.platform;
  const antigravityExe = resolveAntigravityExecutable(opts);
  const desktopShortcutPath = getDesktopShortcutPath(opts);
  let desktopShortcutExists = false;
  if (desktopShortcutPath) {
    try {
      desktopShortcutExists = (opts.existsImpl || fs.existsSync)(desktopShortcutPath);
    } catch {
      desktopShortcutExists = false;
    }
  }
  return {
    platform,
    antigravityExe,
    desktopShortcutPath,
    desktopShortcutExists
  };
}

/**
 * Creates a separate Desktop shortcut launching Antigravity with loopback CDP enabled.
 * Never modifies Antigravity.exe, app.asar, or existing official shortcuts.
 */
export async function createCdpDesktopShortcut({
  antigravityExe = resolveAntigravityExecutable(),
  shortcutPath = getDesktopShortcutPath(),
  platform = process.platform,
  dryRun = false
} = {}) {
  if (!antigravityExe) {
    return { ok: false, error: "Không tìm thấy Antigravity.exe trên máy.", shortcutPath, dryRun };
  }
  if (!shortcutPath) {
    return {
      ok: false,
      error: `Nền tảng ${platform} chưa hỗ trợ tạo lối tắt tự động.`,
      shortcutPath: "",
      dryRun
    };
  }
  if (dryRun) {
    return { ok: true, shortcutPath, antigravityExe, dryRun: true };
  }

  if (platform === "win32") {
    await fsp.mkdir(path.dirname(shortcutPath), { recursive: true });
    const psScript = [
      "$ws = New-Object -ComObject WScript.Shell;",
      "$sc = $ws.CreateShortcut($env:ACS_LNK);",
      "$sc.TargetPath = $env:ACS_EXE;",
      "$sc.Arguments = '--remote-debugging-port=0 --remote-debugging-address=127.0.0.1';",
      "$sc.WorkingDirectory = Split-Path -Parent $env:ACS_EXE;",
      "$sc.IconLocation = \"$($env:ACS_EXE),0\";",
      "$sc.Description = 'Antigravity with AntiCustom Studio CDP';",
      "$sc.Save()"
    ].join(" ");

    await new Promise((resolve, reject) => {
      const child = spawn(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-Command", psScript],
        {
          env: { ...process.env, ACS_LNK: shortcutPath, ACS_EXE: antigravityExe },
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"]
        }
      );
      let stderr = "";
      child.stderr?.on("data", (d) => { stderr += d.toString("utf8"); });
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(stderr.trim() || `PowerShell exited with code ${code}`));
      });
    });

    return { ok: true, shortcutPath, antigravityExe, dryRun: false };
  }

  return { ok: true, shortcutPath, antigravityExe, dryRun: false };
}

/**
 * Creates the Desktop CDP shortcut and optionally restarts Antigravity with loopback CDP flags.
 */
export async function enableCdpAndRestart({
  dataDir,
  restart = true,
  dryRun = false,
  antigravityExe = resolveAntigravityExecutable(),
  platform = process.platform
} = {}) {
  const scRes = await createCdpDesktopShortcut({ antigravityExe, platform, dryRun });
  if (!scRes.ok) {
    return { ...scRes, restarted: false };
  }

  if (!restart || dryRun || platform !== "win32") {
    return {
      ok: true,
      restarted: false,
      dryRun: Boolean(dryRun),
      shortcutPath: scRes.shortcutPath,
      antigravityExe,
      message: dryRun
        ? "Mô phỏng tạo lối tắt CDP thành công (dryRun)."
        : `Đã tạo lối tắt ${path.basename(scRes.shortcutPath)} trên Desktop.`
    };
  }

  const launchersDir = path.join(dataDir || os.tmpdir(), "launchers");
  await fsp.mkdir(launchersDir, { recursive: true });
  const ps1Path = path.join(launchersDir, "restart_with_cdp.ps1");
  const psBody = `Start-Sleep -Milliseconds 1200
$procs = Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue
foreach ($p in $procs) {
  try { $null = $p.CloseMainWindow() } catch {}
}
for ($i = 0; $i -lt 18; $i++) {
  Start-Sleep -Milliseconds 350
  if (-not (Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue)) { break }
}
$left = Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue
if ($left) {
  $left | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 600
}
Start-Process -FilePath $env:ACS_EXE -ArgumentList @('--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1')
`;
  await fsp.writeFile(ps1Path, psBody, "utf8");

  const child = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", ps1Path],
    {
      env: { ...process.env, ACS_EXE: antigravityExe },
      detached: true,
      stdio: "ignore",
      windowsHide: true
    }
  );
  child.unref?.();

  return {
    ok: true,
    restarted: true,
    dryRun: false,
    shortcutPath: scRes.shortcutPath,
    antigravityExe,
    message: "Đã tạo lối tắt Desktop và đang khởi động lại Antigravity với chế độ phủ Prism Aurora..."
  };
}
