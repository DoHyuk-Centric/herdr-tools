// Builds tools.json, the list Tool List's "Get tools" view downloads: every
// tool folder of this repository, its mods, each file's fingerprint and the
// shortcuts it expects. Run it after changing any tool:
//   node scripts/build-catalog.mjs           writes tools.json
//   node scripts/build-catalog.mjs --check   fails when tools.json is out of date

import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fingerprint, isSafeName, isAppWritten, readCatalog } from "../tool-list/mods/tool-list/catalog.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG = join(ROOT, "tools.json");

function main() {
  const built = JSON.stringify({ tools: findToolFolders().map(describeTool) }, null, 2) + "\n";
  readCatalog(JSON.parse(built));
  if (process.argv.includes("--check")) checkCatalog(built);
  else writeCatalog(built);
}

// ==================== Find: the tool folders of the repository ====================

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const folders = (path) => readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);

// A tool is a top-level folder with a mods/ folder in it.
function findToolFolders() {
  return folders(ROOT).filter((name) => !name.startsWith(".") && existsSync(join(ROOT, name, "mods"))).sort();
}

// ==================== Describe: one tool, from its own files ====================

function fail(message) {
  console.error(`build-catalog: ${message}`);
  process.exit(1);
}

// A mod's files with their fingerprints. Tool List writes flat folders only.
function describeFiles(id, mod) {
  const folder = join(ROOT, id, "mods", mod);
  const entries = readdirSync(folder, { withFileTypes: true }).filter((entry) => !isAppWritten(entry.name));
  const nested = entries.find((entry) => entry.isDirectory());
  if (nested) fail(`${id}/mods/${mod}/${nested.name} is a folder; a mod's files must sit directly in its folder`);
  const unsafe = entries.find((entry) => !isSafeName(entry.name));
  if (unsafe) fail(`${id}/mods/${mod}/${unsafe.name}: use only letters, digits, ".", "_" and "-" in file names`);
  const names = entries.map((entry) => entry.name).sort();
  return Object.fromEntries(names.map((name) => [name, fingerprint(name, readFileSync(join(folder, name), "utf8"))]));
}

function describeMod(id, mod) {
  const tool = readJson(join(ROOT, id, "mods", mod, "mod.json")).tool;
  if (!tool?.name) fail(`${id}/mods/${mod}/mod.json needs a "tool" entry with a name`);
  if (tool.kind === "block" && !tool.replaces) fail(`${id}/mods/${mod}/mod.json: a "block" tool needs "replaces"`);
  return { name: mod, kind: tool.kind === "block" ? "block" : "dialog", ...(tool.replaces ? { replaces: tool.replaces } : {}), files: describeFiles(id, mod) };
}

// The tool's name and description are those of the mod named like its folder.
function describeTool(id) {
  const mods = folders(join(ROOT, id, "mods")).sort((a, b) => (a === id ? -1 : b === id ? 1 : a.localeCompare(b)));
  if (mods[0] !== id) fail(`${id}/mods/ needs a mod named "${id}"`);
  const main = readJson(join(ROOT, id, "mods", id, "mod.json")).tool ?? {};
  const keysFile = join(ROOT, id, "keys.json");
  return {
    id,
    name: main.name,
    about: main.about ?? "",
    ...(main.reaches ? { reaches: main.reaches } : {}),
    mods: mods.map((mod) => describeMod(id, mod)),
    ...(existsSync(keysFile) ? { keys: readJson(keysFile) } : {}),
  };
}

// ==================== Finish: write tools.json, or compare with it ====================

function writeCatalog(built) {
  writeFileSync(CATALOG, built);
  console.log(`tools.json: ${JSON.parse(built).tools.length} tools`);
}

// Line endings aside: a Windows checkout has its own.
function checkCatalog(built) {
  const committed = existsSync(CATALOG) ? readFileSync(CATALOG, "utf8").replace(/\r/g, "") : "";
  if (committed !== built) fail("tools.json is out of date; run `node scripts/build-catalog.mjs` and commit the result");
  console.log("tools.json is up to date");
}

main();
