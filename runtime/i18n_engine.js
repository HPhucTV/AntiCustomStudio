const SKIP_TAGS = new Set(["CODE", "PRE", "SCRIPT", "STYLE", "TEXTAREA", "INPUT", "SELECT", "OPTION", "SVG", "CANVAS"]);

export function shouldSkipElement(el) {
  let curr = el;
  while (curr && curr.nodeType === 1) {
    const tag = String(curr.tagName || "").toUpperCase();
    if (SKIP_TAGS.has(tag)) return true;
    if (curr.getAttribute?.("contenteditable") === "true") return true;
    if (curr.hasAttribute?.("data-acs-no-i18n")) return true;
    const cls = String(curr.className || "");
    if (cls.includes("monaco-editor") || cls.includes("xterm")) return true;
    curr = curr.parentElement || curr.parentNode;
  }
  return false;
}

export function translateTextValue(text, glossary) {
  const str = String(text ?? "");
  const trimmed = str.trim();
  if (!trimmed || !glossary || !Object.prototype.hasOwnProperty.call(glossary, trimmed)) {
    return null;
  }
  const translated = glossary[trimmed];
  const leading = str.slice(0, str.indexOf(trimmed));
  const trailing = str.slice(str.indexOf(trimmed) + trimmed.length);
  return `${leading}${translated}${trailing}`;
}

export function createI18nEngine(doc = document) {
  const originals = new WeakMap();
  const trackedNodes = new Set();
  let observer = null;
  let activeGlossary = null;

  function processTextNode(node) {
    if (!node || node.nodeType !== 3 || !activeGlossary) return;
    if (shouldSkipElement(node.parentElement || node.parentNode)) return;
    const baseText = originals.has(node) ? originals.get(node) : node.nodeValue;
    const next = translateTextValue(baseText, activeGlossary);
    if (next && next !== node.nodeValue) {
      if (!originals.has(node)) {
        originals.set(node, node.nodeValue);
        trackedNodes.add(node);
      }
      node.nodeValue = next;
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      processTextNode(root);
      return;
    }
    if (root.nodeType === 1 && shouldSkipElement(root)) return;
    const children = root.childNodes || [];
    for (let i = 0; i < children.length; i++) {
      walk(children[i]);
    }
  }

  return {
    apply(glossary) {
      activeGlossary = glossary;
      if (doc.body) walk(doc.body);
      if (!observer && typeof MutationObserver === "function" && doc.body) {
        observer = new MutationObserver((mutations) => {
          for (const m of mutations) {
            for (const added of m.addedNodes || []) {
              walk(added);
            }
          }
        });
        observer.observe(doc.body, { childList: true, subtree: true });
      }
    },
    restore() {
      observer?.disconnect?.();
      observer = null;
      activeGlossary = null;
      for (const node of trackedNodes) {
        if (originals.has(node)) {
          node.nodeValue = originals.get(node);
          originals.delete(node);
        }
      }
      trackedNodes.clear();
    },
    teardown() {
      this.restore();
    }
  };
}
