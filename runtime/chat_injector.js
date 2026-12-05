export function insertPromptIntoComposer(doc = document, promptText = "") {
  const text = String(promptText || "").trim();
  if (!text) return { inserted: false, reason: "empty_prompt" };

  const selectors = [
    'textarea[placeholder*="How can I help"]',
    'textarea[placeholder*="Ask"]',
    '[contenteditable="true"][role="textbox"]',
    "textarea"
  ];
  let target = null;
  for (const sel of selectors) {
    target = doc.querySelector?.(sel) || null;
    if (target) break;
  }
  if (!target) {
    return { inserted: false, reason: "composer_not_found" };
  }

  if (target.tagName === "TEXTAREA" || "value" in target) {
    target.value = text;
  } else {
    target.textContent = text;
  }
  target.focus?.();
  if (typeof Event === "function") {
    target.dispatchEvent?.(new Event("input", { bubbles: true }));
  }
  return { inserted: true };
}
