import { mountTokenBar } from "./token_bar.js";
import { createLockScreenController } from "./lockscreen.js";
import { createI18nEngine } from "./i18n_engine.js";
import { insertPromptIntoComposer } from "./chat_injector.js";

const STYLE_ATTR = "data-anticustom-studio";

export function createRuntimeEngine(doc = document, { onVerifyPin } = {}) {
  let videoEl = null;
  let styleEl = null;
  let auroraEl = null;
  let tokenBarHandle = null;
  const lockController = createLockScreenController(doc, { onVerifyPin });
  const i18nEngine = createI18nEngine(doc);

  function onVisibilityChange() {
    if (!videoEl) return;
    if (doc.hidden) {
      videoEl.pause();
    } else {
      videoEl.play().catch(() => {});
    }
  }

  return {
    applyTheme(cssText, themeId = "prism-aurora") {
      doc.documentElement.setAttribute("data-acs-theme", themeId);
      if (!styleEl) {
        styleEl = doc.createElement("style");
        styleEl.setAttribute(STYLE_ATTR, "theme");
        doc.head.appendChild(styleEl);
      }
      styleEl.textContent = cssText;

      if (!auroraEl) {
        auroraEl = doc.createElement("div");
        auroraEl.setAttribute(STYLE_ATTR, "aurora-layer");
        auroraEl.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:-2;opacity:var(--acs-aurora-intensity,0.9);background:radial-gradient(48% 55% at 14% 98%,var(--acs-aurora-left),transparent 72%),radial-gradient(46% 50% at 50% 99%,var(--acs-aurora-center),transparent 72%),radial-gradient(50% 58% at 88% 96%,var(--acs-aurora-right),transparent 72%);";
        doc.body.prepend(auroraEl);
      }
    },
    applyVideoWallpaper(mediaUrl) {
      if (!mediaUrl) {
        if (videoEl) {
          videoEl.pause();
          videoEl.remove();
          videoEl = null;
        }
        return;
      }
      if (!videoEl) {
        videoEl = doc.createElement("video");
        videoEl.setAttribute(STYLE_ATTR, "wallpaper-video");
        videoEl.autoplay = true;
        videoEl.loop = true;
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.style.cssText = "position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:-3;pointer-events:none;";
        doc.body.prepend(videoEl);
        doc.addEventListener("visibilitychange", onVisibilityChange);
      }
      if (videoEl.src !== mediaUrl) {
        videoEl.src = mediaUrl;
      }
    },
    enableTokenBar(options = {}) {
      if (!tokenBarHandle) {
        tokenBarHandle = mountTokenBar(doc, options);
      }
      return tokenBarHandle;
    },
    lockController,
    applyI18n(glossary) {
      i18nEngine.apply(glossary);
    },
    disableI18n() {
      i18nEngine.restore();
    },
    insertPrompt(promptText) {
      return insertPromptIntoComposer(doc, promptText);
    },
    teardown() {
      doc.removeEventListener("visibilitychange", onVisibilityChange);
      lockController.teardown();
      i18nEngine.teardown();
      tokenBarHandle?.unmount?.();
      tokenBarHandle = null;
      doc.documentElement.removeAttribute("data-acs-theme");
      doc.querySelectorAll(`[${STYLE_ATTR}]`).forEach((el) => el.remove());
      videoEl = null;
      styleEl = null;
      auroraEl = null;
    }
  };
}
