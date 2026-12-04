// The repository as the checks see it: its tool folders, their mods and the
// files in them. A tool is a top-level folder with a `mods/` folder in it.

import { readdirSync, readFileSync, existsSync, lstatSync } from "node:fs";
import { join, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The tests point the checks at a repository of their own with HERDR_TOOLS_ROOT.
export const ROOT = process.env.HERDR_TOOLS_ROOT || join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// Folders at the root that are never tools, whatever is in them.
const NOT_TOOLS = new Set(["ci", "scripts", "dist", "node_modules"]);
// Files Herdr writes into a mod folder on a check. They are ignored by git and are not the mod's.
const APP_WRITTEN = new Set(["gpui-kit.d.ts", "jsconfig.json"]);

export const isAppWritten = (name) => APP_WRITTEN.has(name);
// A path relative to the repository root, with forward slashes, as git and GitHub show it.
export const repoPath = (path) => relative(ROOT, path).split(sep).join("/");

// ==================== Read: files as text, JSON or bytes ====================

export const readText = (path) => readFileSync(path, "utf8");
export const readBytes = (path) => readFileSync(path);

// A JSON file's value, or { error } with the parser's message.
export function readJson(path) {
  try {
    return { value: JSON.parse(readText(path)) };
  } catch (error) {
    return { error: error.message };
  }
}

// ==================== Find: tools, mods and their files ====================

const entries = (path) => readdirSync(path, { withFileTypes: true });
const folderNames = (path) => entries(path).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();

// Every file under a folder, as absolute paths, symlinks included as themselves.
export function filesUnder(folder) {
  return entries(folder).flatMap((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

export const isSymlink = (path) => lstatSync(path).isSymbolicLink();

// One mod of a tool: its folder and the files that are its own.
function describeMod(tool, name) {
  const folder = join(ROOT, tool, "mods", name);
  const files = filesUnder(folder).filter((path) => !isAppWritten(path.split(sep).pop()));
  return { tool, name, folder, files, scripts: files.filter((path) => path.endsWith(".js")) };
}

// One tool: its folder, its mods and its optional keys.json.
function describeTool(name) {
  const folder = join(ROOT, name);
  const mods = folderNames(join(folder, "mods")).map((mod) => describeMod(name, mod));
  const keysPath = join(folder, "keys.json");
  return { name, folder, mods, keysPath: existsSync(keysPath) ? keysPath : null };
}

export function findTools() {
  return folderNames(ROOT)
    .filter((name) => !name.startsWith(".") && !NOT_TOOLS.has(name) && existsSync(join(ROOT, name, "mods")))
    .map(describeTool);
}

export const findMods = () => findTools().flatMap((tool) => tool.mods);
