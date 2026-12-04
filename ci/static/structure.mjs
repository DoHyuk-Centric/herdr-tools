// The layout CONTRIBUTING.md promises: every tool folder has its documents,
// its preview and its mods, every mod describes itself for Tool List, and the
// root READMEs list the tool.

import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { ROOT, findTools, readText, readBytes, readJson, repoPath } from "../lib/repo.mjs";

export const name = "structure";

const DOCUMENTS = ["README.md", "README.ko.md", "RECIPE.md"];
// The sections a RECIPE.md has, in Herdr's order for a brief another agent builds from.
const RECIPE_SECTIONS = ["What you see", "How it behaves", "Built from", "Watch out", "Done when"];
const TOOL_KINDS = new Set(["block", "dialog"]);
const SAFE_NAME = /^[a-z0-9][a-z0-9-]*$/;
const VERSION = /\b\d+\.\d+\.\d+\b/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function check(report) {
  const tools = findTools();
  if (!tools.length) report.error(".", "no tool folder found (a top-level folder with mods/ in it)");
  for (const tool of tools) {
    checkToolFolder(tool, report);
    checkDocuments(tool, report);
    for (const mod of tool.mods) checkMod(tool, mod, report);
    checkKeysFile(tool, report);
  }
  checkModNamesAreUnique(tools, report);
  checkRootReadmes(tools, report);
}

// ==================== Tool folder: its name, its documents and its preview ====================

function checkToolFolder(tool, report) {
  if (!SAFE_NAME.test(tool.name)) report.error(tool.name, "a tool folder is named in lowercase letters, digits and dashes");
  if (!tool.mods.length) report.error(`${tool.name}/mods`, "has no mod folder");
  if (!tool.mods.some((mod) => mod.name === tool.name)) report.error(`${tool.name}/mods`, `has no mod named after the tool (mods/${tool.name}/)`);
  checkPreview(tool, report);
}

function checkPreview(tool, report) {
  const path = join(tool.folder, "preview.png");
  if (!existsSync(path)) return report.error(`${tool.name}/preview.png`, "is missing");
  if (!readBytes(path).subarray(0, 8).equals(PNG_SIGNATURE)) report.error(`${tool.name}/preview.png`, "is not a PNG image");
}

function checkDocuments(tool, report) {
  for (const document of DOCUMENTS) {
    if (!existsSync(join(tool.folder, document))) report.error(`${tool.name}/${document}`, "is missing");
  }
  checkReadmeNamesVersion(tool, report);
  checkRecipeSections(tool, report);
  for (const document of DOCUMENTS) checkLocalLinks(join(tool.folder, document), report);
}

// The README names the Herdr app version the tool was built on, and that of every mod it copied.
function checkReadmeNamesVersion(tool, report) {
  const path = join(tool.folder, "README.md");
  if (!existsSync(path)) return;
  const readme = readText(path);
  if (!VERSION.test(readme)) report.error(repoPath(path), "does not name the Herdr app version the tool was built on");
  for (const mod of tool.mods) {
    const version = readJson(join(mod.folder, "mod.json")).value?.cloned_from?.version;
    if (version && !readme.includes(version)) report.error(repoPath(path), `does not name ${version}, the version mods/${mod.name} was copied from`);
  }
}

function checkRecipeSections(tool, report) {
  const path = join(tool.folder, "RECIPE.md");
  if (!existsSync(path)) return;
  const headings = readText(path).split(/\r?\n/).filter((line) => line.startsWith("## ")).map((line) => line.slice(3).trim());
  for (const section of RECIPE_SECTIONS) {
    if (!headings.includes(section)) report.error(repoPath(path), `has no "## ${section}" section`);
  }
}

// Links and images that point into the repository lead to a file that is there.
function checkLocalLinks(path, report) {
  if (!existsSync(path)) return;
  for (const [, target] of readText(path).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue;
    const file = decodeURI(target.split("#")[0]);
    if (file && !existsSync(join(dirname(path), file))) report.error(repoPath(path), `links to ${target}, which does not exist`);
  }
}

// ==================== Mod: what mod.json says about it ====================

function checkMod(tool, mod, report) {
  const where = `${tool.name}/mods/${mod.name}/mod.json`;
  if (!SAFE_NAME.test(mod.name)) report.error(`${tool.name}/mods/${mod.name}`, "a mod folder is named in lowercase letters, digits and dashes");
  if (!existsSync(join(mod.folder, "main.js")) && !existsSync(join(mod.folder, "link.js"))) report.error(`${tool.name}/mods/${mod.name}`, "has neither main.js nor link.js");
  if (!existsSync(join(mod.folder, "mod.json"))) return report.error(where, "is missing");
  const { value: manifest, error } = readJson(join(mod.folder, "mod.json"));
  if (error) return report.error(where, `is not valid JSON: ${error}`);
  checkToolEntry(manifest, where, report);
  checkClonedFrom(manifest, where, report);
  checkPalette(tool, mod, manifest, where, report);
  checkDerivedNotice(mod, manifest, report);
}

// The `tool` entry Tool List reads: name, one line about it, its kind.
function checkToolEntry(manifest, where, report) {
  const entry = manifest.tool;
  if (!entry || typeof entry !== "object") return report.error(where, 'has no "tool" entry (name, about, kind)');
  for (const field of ["name", "about"]) {
    if (typeof entry[field] !== "string" || !entry[field].trim()) report.error(where, `"tool.${field}" is missing or empty`);
  }
  if (!TOOL_KINDS.has(entry.kind)) report.error(where, `"tool.kind" is ${JSON.stringify(entry.kind)}; it is "block" or "dialog"`);
  if (entry.replaces !== undefined && !SAFE_NAME.test(String(entry.replaces))) report.error(where, '"tool.replaces" is not a mod name');
  if (entry.replaces !== undefined && entry.kind !== "block") report.error(where, 'only a "block" tool replaces a mod');
}

function checkClonedFrom(manifest, where, report) {
  const origin = manifest.cloned_from;
  if (origin === undefined) return;
  if (!SAFE_NAME.test(String(origin?.name)) || !/^\d+\.\d+\.\d+$/.test(String(origin?.version))) {
    report.error(where, '"cloned_from" needs the shipped mod\'s name and the app version it was copied from');
  }
}

// A palette entry opens a mod of this tool, or runs a command of this mod.
function checkPalette(tool, mod, manifest, where, report) {
  for (const entry of manifest.palette ?? []) {
    if (typeof entry?.title !== "string" || typeof entry?.command !== "string") {
      report.error(where, "a palette entry needs a title and a command");
      continue;
    }
    checkCommandTarget(tool, entry.command, entry.args?.name, where, report);
  }
}

// What a palette entry or a key of a tool may run: `mod.open` on a mod of this tool, or a
// command of one of its mods. An app command behind a tool's own title (a "Refresh" that
// closes terminals) is not for a tool to add.
function checkCommandTarget(tool, command, opened, where, report) {
  const modNames = tool.mods.map((mod) => mod.name);
  if (command === "mod.open") {
    if (!modNames.includes(opened)) report.error(where, `opens ${JSON.stringify(opened)}, which is not a mod of ${tool.name}`);
    return;
  }
  if (!modNames.some((name) => command.startsWith(`${name}.`))) {
    report.error(where, `runs ${command}, which is not a command of this tool: a tool's palette entries and keys reach its own mods only`);
  }
}

// A copy of a shipped mod says so, and lists what it changed, at the top of its main.js
// (the README's licence note promises it, and Apache-2.0 asks for it).
function checkDerivedNotice(mod, manifest, report) {
  const path = join(mod.folder, "main.js");
  if (!manifest.cloned_from || !existsSync(path)) return;
  const head = readText(path).split(/\r?\n/).slice(0, 12).filter((line) => line.trimStart().startsWith("//")).join(" ").toLowerCase();
  if (!head.includes(String(manifest.cloned_from.name)) || !/chang|adds|added|differ/.test(head)) {
    report.error(repoPath(path), `is a copy of the shipped ${manifest.cloned_from.name} mod: say so and list the changes in a comment at the top`);
  }
}

// ==================== keys.json: the shortcuts a tool expects ====================

function checkKeysFile(tool, report) {
  if (!tool.keysPath) return;
  const where = `${tool.name}/keys.json`;
  const { value: keys, error } = readJson(tool.keysPath);
  if (error) return report.error(where, `is not valid JSON: ${error}`);
  for (const [section, bindings] of Object.entries(keys ?? {})) {
    if (!bindings || typeof bindings !== "object" || Array.isArray(bindings)) {
      report.error(where, `section ${JSON.stringify(section)} is not a list of keys`);
      continue;
    }
    for (const [key, command] of Object.entries(bindings)) checkBinding(tool, key, command, where, report);
  }
}

// A binding is `"key": "command"` or `"key": "command:argument"`, and reaches this tool only.
function checkBinding(tool, key, command, where, report) {
  if (typeof command !== "string" || !command) return report.error(where, `${key} has no command`);
  const [target, argument] = command.split(":");
  if (target === "mod.open") return checkCommandTarget(tool, target, argument, where, report);
  if (!tool.mods.some((mod) => target.startsWith(`${mod.name}.`))) {
    report.error(where, `${key} runs ${target}, which is not a command of this tool: a tool binds keys to its own mods only`);
  }
}

// ==================== Repository: names and the root READMEs ====================

function checkModNamesAreUnique(tools, report) {
  const owners = new Map();
  for (const tool of tools) {
    for (const mod of tool.mods) {
      if (owners.has(mod.name)) report.error(`${tool.name}/mods/${mod.name}`, `the mod name is also used by ${owners.get(mod.name)}`);
      owners.set(mod.name, tool.name);
    }
  }
}

// Each root README has a table row that links to the tool's folder.
function checkRootReadmes(tools, report) {
  for (const readme of ["README.md", "README.ko.md"]) {
    const path = join(ROOT, readme);
    if (!existsSync(path)) {
      report.error(readme, "is missing");
      continue;
    }
    const rows = readText(path).split(/\r?\n/).filter((line) => line.trimStart().startsWith("|"));
    for (const tool of tools) {
      if (!rows.some((row) => row.includes(`](${tool.name}/`))) report.error(readme, `has no table row linking to ${tool.name}/`);
    }
  }
}
