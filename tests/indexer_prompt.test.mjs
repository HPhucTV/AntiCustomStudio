import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { listFormCategories, listForms, getFormById, listComboPresets } from "../sidecars/studio_hub/forms_catalog.mjs";
import {
  parseSkillFrontmatter,
  scanLocalSkills,
  searchSkills,
  listReaProfiles,
  scanReaTools,
  scanProjectWorkspace,
  composePrompt
} from "../sidecars/studio_hub/skills_rea_indexer.mjs";

test("forms_catalog exposes exactly 70 forms across 7 categories and 6 combo presets", () => {
  const cats = listFormCategories();
  const forms = listForms();
  const presets = listComboPresets();

  assert.equal(cats.length, 7);
  assert.equal(forms.length, 70);
  assert.equal(presets.length, 6);
  assert.equal(getFormById("rea-02")?.categoryId, "rea");
});

test("parseSkillFrontmatter handles quoted and multiline YAML descriptions", () => {
  const single = `---\nname: brainstorming\ndescription: "Explore ideas before coding"\n---\n# Body`;
  assert.deepEqual(parseSkillFrontmatter(single, "fallback"), {
    name: "brainstorming",
    description: "Explore ideas before coding"
  });

  const multi = `---\nname: agy-custom\ndescription: >-\n  Line one\n  Line two\n---\n`;
  assert.deepEqual(parseSkillFrontmatter(multi, "fallback"), {
    name: "agy-custom",
    description: "Line one Line two"
  });
});

test("scanLocalSkills, scanReaTools, scanProjectWorkspace, and composePrompt work end-to-end", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "acs-idx-"));
  const skillsDir = path.join(tmp, "skills");
  const reaDir = path.join(tmp, "rea");
  const wsDir = path.join(tmp, "ws");

  await fs.mkdir(path.join(skillsDir, "my-skill"), { recursive: true });
  await fs.writeFile(path.join(skillsDir, "my-skill", "SKILL.md"), "---\nname: my-skill\ndescription: Custom helper\n---\n", "utf8");

  await fs.mkdir(reaDir, { recursive: true });
  await fs.writeFile(path.join(reaDir, "inspect_android_package.json"), JSON.stringify({ name: "inspect_android_package", description: "APK check" }), "utf8");
  await fs.writeFile(path.join(reaDir, "analyze_javascript_application.json"), JSON.stringify({ name: "analyze_javascript_application", description: "JS ASAR" }), "utf8");

  await fs.mkdir(wsDir, { recursive: true });
  await fs.writeFile(path.join(wsDir, "plugin.json"), "{}", "utf8");

  const skills = await scanLocalSkills({ skillsDir, forceRefresh: true });
  assert.equal(skills.length, 1);
  assert.equal(searchSkills(skills, { query: "helper" }).total, 1);

  const reaTools = await scanReaTools({ reaDir, forceRefresh: true });
  assert.equal(reaTools.length, 2);
  assert.equal(reaTools.find((t) => t.name === "inspect_android_package")?.profileId, "mobile-android");
  assert.equal(listReaProfiles().length, 8);

  const proj = await scanProjectWorkspace(wsDir);
  assert.ok(proj.detectedStack.includes("Antigravity Plugin"));
  assert.equal(proj.suggestedPresetId, "studio-full-rea");

  const prompt = composePrompt({
    skills: ["my-skill"],
    form: getFormById("rea-02"),
    reaProfile: listReaProfiles()[1],
    extraReaTools: ["analyze_javascript_application"],
    constraints: "Chỉ sửa trong sidecars/"
  });
  assert.ok(prompt.includes("my-skill"));
  assert.ok(prompt.includes("analyze_javascript_application"));
  assert.ok(prompt.includes("Chỉ sửa trong sidecars/"));

  await fs.rm(tmp, { recursive: true, force: true });
});
