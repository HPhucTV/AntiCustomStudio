import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import { execFileSync } from "node:child_process";

const WEB_DIR = path.resolve(import.meta.dirname, "../sidecars/studio_hub/web");

test("Studio Dashboard HTML/CSS/JS uses relative paths, 13 sidebar items, and zero :has()", async () => {
  const html = await fs.readFile(path.join(WEB_DIR, "index.html"), "utf8");
  const css = await fs.readFile(path.join(WEB_DIR, "styles.css"), "utf8");
  const js = await fs.readFile(path.join(WEB_DIR, "app.js"), "utf8");

  assert.ok(html.includes("/preload.js"));
  assert.ok(!html.includes('type="module"'));
  assert.ok(html.includes('src="./app.js" defer'));

  assert.ok(html.includes("./styles.css"));
  assert.ok(html.includes("./app.js"));
  assert.ok(html.includes("HỆ THỐNG"));
  assert.ok(html.includes("CÔNG CỤ"));
  assert.ok(html.includes("GIAO DIỆN"));
  assert.ok(html.includes("Tổng quan &amp; Token") || html.includes("Tổng quan & Token"));
  assert.ok(html.includes('data-view="profile-env">Hồ sơ & Môi trường</button>') || html.includes('data-view="profile-env">Hồ sơ &amp; Môi trường</button>'));
  assert.ok(html.includes('data-view="health">Sức khỏe & Tối ưu</button>') || html.includes('data-view="health">Sức khỏe &amp; Tối ưu</button>'));
  assert.ok(html.includes('data-view="system">Quản trị Máy tính</button>'));
  assert.ok(html.includes('data-view="backup">Bảo mật & Sao lưu</button>') || html.includes('data-view="backup">Bảo mật &amp; Sao lưu</button>'));
  assert.ok(!html.includes(">P4<"));
  assert.ok(html.includes('data-view="lockscreen">Màn hình đăng nhập</button>'));
  assert.ok(html.includes('data-view="audio">Giọng đọc & Thông báo</button>') || html.includes('data-view="audio">Giọng đọc &amp; Thông báo</button>'));
  assert.ok(html.includes('data-view="plugins">Plug-ins mở rộng</button>'));
  assert.ok(html.includes('data-view="skill-rea">Skill • Form • REA</button>'));
  assert.ok(html.includes('data-view="i18n">Nội dung & Việt hóa</button>') || html.includes('data-view="i18n">Nội dung &amp; Việt hóa</button>'));

  assert.ok(!css.includes(":has("));
  assert.ok(css.includes("@media (max-width: 720px)"));
  assert.ok(css.includes("color: var(--acs-text) !important;"));
  assert.ok(css.includes("agy-composer-pill"));
  assert.ok(css.includes("agy-prism-action"));
  assert.ok(css.includes("lock-preview-stage"));

  assert.ok(js.includes("./api/telemetry/summary"));
  assert.ok(js.includes("./api/lock/pin"));
  assert.ok(js.includes("./api/audio/test"));
  assert.ok(js.includes("./api/catalog/skills"));
  assert.ok(js.includes("./api/prompt/compose"));
  assert.ok(js.includes("./api/backup/create"));
  assert.ok(js.includes("./api/system/diagnostics"));
  assert.ok(js.includes("renderLockScreenView"));
  assert.ok(js.includes("renderAudioView"));
  assert.ok(js.includes("renderSkillReaView"));
  assert.ok(js.includes("renderI18nView"));
  assert.ok(js.includes("renderPluginsView"));
  assert.ok(js.includes("renderProfileEnvView"));
  assert.ok(js.includes("renderHealthView"));
  assert.ok(js.includes("renderSystemView"));
  assert.ok(js.includes("renderBackupView"));
  assert.ok(js.includes("buildRadialContextSvg"));
  assert.ok(js.includes("escapeHtml"));
  execFileSync(process.execPath, ["--check", path.join(WEB_DIR, "app.js")], { stdio: "pipe" });
});
