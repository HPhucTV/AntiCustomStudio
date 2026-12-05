import test from "node:test";
import assert from "node:assert/strict";
import { getDefaultGlossary, mergeGlossary } from "../sidecars/studio_hub/i18n_catalog.mjs";
import { shouldSkipElement, translateTextValue, createI18nEngine } from "../runtime/i18n_engine.js";

test("i18n_catalog provides >=50 default terms and merges custom overrides", () => {
  const defaults = getDefaultGlossary();
  assert.ok(Object.keys(defaults).length >= 50);
  const merged = mergeGlossary({ "New Conversation": "Tạo chat mới", "Custom Term": "Thuật ngữ riêng" });
  assert.equal(merged["New Conversation"], "Tạo chat mới");
  assert.equal(merged["Custom Term"], "Thuật ngữ riêng");
});

test("i18n_engine skips code/editor elements, translates UI text, and restores cleanly", () => {
  assert.equal(translateTextValue("  Settings  ", { Settings: "Cài đặt" }), "  Cài đặt  ");

  const codeParent = { nodeType: 1, tagName: "CODE", getAttribute: () => null, hasAttribute: () => false, className: "", parentElement: null };
  assert.equal(shouldSkipElement(codeParent), true);

  const monacoParent = { nodeType: 1, tagName: "DIV", getAttribute: () => null, hasAttribute: () => false, className: "monaco-editor", parentElement: null };
  assert.equal(shouldSkipElement(monacoParent), true);

  const uiTextNode = { nodeType: 3, nodeValue: "Settings", parentElement: null };
  const codeTextNode = { nodeType: 3, nodeValue: "Settings", parentElement: codeParent };
  const uiButton = { nodeType: 1, tagName: "BUTTON", getAttribute: () => null, hasAttribute: () => false, className: "", childNodes: [uiTextNode], parentElement: null };
  uiTextNode.parentElement = uiButton;
  codeParent.childNodes = [codeTextNode];

  const mockDoc = {
    body: {
      nodeType: 1,
      tagName: "BODY",
      getAttribute: () => null,
      hasAttribute: () => false,
      className: "",
      childNodes: [uiButton, codeParent],
      parentElement: null
    }
  };

  const engine = createI18nEngine(mockDoc);
  engine.apply({ Settings: "Cài đặt" });
  assert.equal(uiTextNode.nodeValue, "Cài đặt");
  assert.equal(codeTextNode.nodeValue, "Settings");

  engine.restore();
  assert.equal(uiTextNode.nodeValue, "Settings");
});
