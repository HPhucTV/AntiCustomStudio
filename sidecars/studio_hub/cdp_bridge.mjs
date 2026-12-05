export function isAntigravityUiTarget(target) {
  if (!target || target.type !== "page" || typeof target.url !== "string") {
    return false;
  }
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(target.url)) {
    return false;
  }
  return /^https:\/\/127\.0\.0\.1:\d+/i.test(target.url)
    || target.url.includes("workbench")
    || target.url.includes("launchpad")
    || target.url.startsWith("app://");
}

export function createCdpBridge({ port = Number(process.env.AGY_CDP_PORT || 0) } = {}) {
  let connected = false;
  return {
    isConnected() {
      return connected;
    },
    async attachIfAvailable() {
      if (!port) {
        connected = false;
        return false;
      }
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        const targets = await res.json();
        connected = Array.isArray(targets) && targets.some(isAntigravityUiTarget);
        return connected;
      } catch {
        connected = false;
        return false;
      }
    },
    async pushDelta() {
      return connected;
    }
  };
}
