// Installing, updating and removing Herdr Tools from the dialog: the tool
// list is downloaded from the repository, a tool's files are written into
// mods/, its shortcuts go into keys.json and a layout tool takes its place in
// the layout on screen. Removing undoes each of those. Nothing is downloaded
// until the person opens "Get tools" or presses a button there.

import { readdir, unlink, rmdir, mkdir, exists } from "fs/promises";
import { appHome, readTextFile, writeTextFile } from "herdr";
import { fingerprint, turnOff, toolState, bindKeys, unbindKeys, keyLabel, layoutUses, swapMod, readCatalog } from "./catalog.js";

const SELF = "tool-list";
// Where the tools come from, unless this mod's own mod.json names another
// place in `tool.source` (a fork, or a branch being tried out).
const DEFAULT_SOURCE = "https://raw.githubusercontent.com/DoHyuk-Centric/herdr-tools/main";
// Herdr's own layouts: replaced whole on every start, so nothing is placed there.
export const SHIPPED_LAYOUTS = ["main", "terminals", "win98"];

const modFolder = (mod) => `${appHome()}/mods/${mod}`;
const modJsonPath = (mod) => `${modFolder(mod)}/mod.json`;
const layoutPath = (name) => `${appHome()}/layouts/${name}.json`;
const keysPath = () => `${appHome()}/keys.json`;
const toJson = (value) => JSON.stringify(value, null, 2) + "\n";
const list = (combos) => combos.map(keyLabel).join(", ");

// ==================== Source: where the tools are downloaded from ====================

async function sourceUrl() {
  try {
    const source = JSON.parse(await readTextFile(modJsonPath(SELF)))?.tool?.source;
    if (typeof source === "string" && /^https?:\/\//.test(source)) return source.replace(/\/+$/, "");
  } catch {
    // an unreadable mod.json: the repository
  }
  return DEFAULT_SOURCE;
}

const hostOf = (url) => url.split("/")[2];

async function download(url) {
  let response;
  try {
    response = await fetch(url);
  } catch (e) {
    throw new Error(`couldn't reach ${hostOf(url)} (${e?.message ?? e})`);
  }
  if (!response.ok) throw new Error(`${hostOf(url)} answered ${response.status} for ${url.split("/").pop()}`);
  return response.text();
}

// ==================== Catalog: the tools the repository offers ====================

export async function fetchCatalog() {
  const source = await sourceUrl();
  return { source, tools: readCatalog(JSON.parse(await download(`${source}/tools.json`))) };
}

// ==================== State: what is on this computer for a tool ====================

async function readLocalMod(mod) {
  if (!(await exists(modFolder(mod.name)))) return { exists: false, isTool: false, files: {} };
  const names = Object.keys(mod.files);
  const texts = await Promise.all(names.map((file) => readTextFile(`${modFolder(mod.name)}/${file}`)));
  const files = Object.fromEntries(names.map((file, i) => [file, texts[i]]));
  let isTool = false;
  try {
    isTool = Boolean(JSON.parse(files["mod.json"] ?? "null")?.tool?.name);
  } catch {
    // a mod.json that isn't JSON: not one of ours
  }
  // Tool List's own folder is a tool even from before it said so in its mod.json.
  return { exists: true, isTool: isTool || mod.name === SELF, files };
}

async function readLocal(tool) {
  const mods = await Promise.all(tool.mods.map(readLocalMod));
  return Object.fromEntries(tool.mods.map((mod, i) => [mod.name, mods[i]]));
}

// Each catalog tool's state here: { [id]: "absent" | "current" | "changed" | "taken" }.
export async function readStates(tools) {
  const locals = await Promise.all(tools.map(readLocal));
  return Object.fromEntries(tools.map((tool, i) => [tool.id, toolState(tool, locals[i])]));
}

// ==================== Install: download a tool and put it in place ====================

// Installs the tool, or brings an installed one up to the repository's
// version. `layoutName` is the layout on screen. Returns what to tell the
// person, one sentence per thing done.
export async function installTool(source, tool, layoutName) {
  const local = await readLocal(tool);
  refuseTakenNames(tool, local);
  const downloaded = await downloadMods(source, tool);
  await writeMods(tool, downloaded, local);
  const keyNotes = await bindToolKeys(tool);
  const layoutNotes = await placeInLayout(tool, layoutName);
  return [...keyNotes, ...layoutNotes];
}

function refuseTakenNames(tool, local) {
  const taken = tool.mods.find((mod) => local[mod.name].exists && !local[mod.name].isTool);
  if (taken) throw new Error(`mods/${taken.name} is already there and isn't a Herdr Tool; move it first`);
}

// Every file of every mod, before anything is written: a failed download
// leaves this computer as it was. A file that doesn't match the tool list
// means the repository is between two versions.
async function downloadMods(source, tool) {
  const downloadFile = async (mod, file) => {
    const text = await download(`${source}/${tool.id}/mods/${mod.name}/${file}`);
    if (fingerprint(file, text) !== mod.files[file]) throw new Error(`${mod.name}/${file} doesn't match the tool list yet; try again in a few minutes`);
    return [file, text];
  };
  const downloadMod = async (mod) => [mod.name, Object.fromEntries(await Promise.all(Object.keys(mod.files).map((file) => downloadFile(mod, file))))];
  return Object.fromEntries(await Promise.all(tool.mods.map(downloadMod)));
}

async function writeFile(path, text) {
  const before = await readTextFile(path);
  if (before !== text) await writeTextFile(path, text, before);
}

// A dialog tool the person switched off stays off through an update.
function keepSwitchedOff(newModJson, oldModJson) {
  try {
    if (JSON.parse(oldModJson)?.tool?.off) return toJson(turnOff(JSON.parse(newModJson)));
  } catch {
    // no old mod.json, or not JSON: nothing to keep
  }
  return newModJson;
}

// mod.json goes last, so the app first meets the folder when it is complete.
async function writeMod(mod, files, localMod) {
  if (!localMod.exists) await mkdir(modFolder(mod.name), { recursive: true });
  const others = Object.keys(files).filter((file) => file !== "mod.json");
  await Promise.all(others.map((file) => writeFile(`${modFolder(mod.name)}/${file}`, files[file])));
  await writeFile(modJsonPath(mod.name), keepSwitchedOff(files["mod.json"], localMod.files["mod.json"]));
}

async function writeMods(tool, downloaded, local) {
  for (const mod of tool.mods) await writeMod(mod, downloaded[mod.name], local[mod.name]);
}

// The person's keys.json as an object, with the text it was read from.
async function readUserKeys() {
  const before = await readTextFile(keysPath());
  if (before === null) return null;
  return { before, keys: JSON.parse(before) };
}

async function bindToolKeys(tool) {
  if (!tool.keys) return [];
  const user = await readUserKeys().catch(() => null);
  if (!user) return ["keys.json couldn't be read, so its shortcut wasn't added."];
  const { added, taken } = bindKeys(user.keys, tool.keys);
  if (added.length) await writeTextFile(keysPath(), toJson(user.keys), user.before);
  return [
    ...(added.length ? [`${list(added)} added to keys.json.`] : []),
    ...(taken.length ? [`${list(taken)} is already used here, so it wasn't bound.`] : []),
  ];
}

// A layout tool goes into the layout on screen, where the mod it replaces is.
// In one of Herdr's own layouts it waits for a layout of the person's own.
async function placeInLayout(tool, layoutName) {
  const blocks = tool.mods.filter((mod) => mod.kind === "block" && mod.replaces);
  if (!blocks.length) return [];
  if (SHIPPED_LAYOUTS.includes(layoutName)) return [`"${layoutName}" is Herdr's own layout: make your own copy to switch it on.`];
  const before = await readTextFile(layoutPath(layoutName));
  if (before === null) return [];
  const tree = JSON.parse(before);
  const placed = blocks.filter((mod) => !layoutUses(tree, mod.name) && swapMod(tree, mod.replaces, mod.name));
  if (placed.length) await writeTextFile(layoutPath(layoutName), toJson(tree), before);
  return placed.length ? [`Switched on in the ${layoutName} layout.`] : [];
}

// ==================== Remove: take a tool out again ====================

// Puts Herdr's own mods back in every layout, takes the tool's shortcuts out
// of keys.json and deletes its folders. What the tool saved (notes, a shell
// choice) is not touched. `settle` waits for the app to apply a layout change,
// so no folder is deleted while its mod is still on screen.
export async function removeTool(tool, settle) {
  if (tool.id === SELF) throw new Error("Tool List can't remove itself; delete mods/tool-list by hand");
  if (await takeOutOfLayouts(tool)) await settle();
  await unbindToolKeys(tool);
  for (const mod of tool.mods) await deleteFolder(modFolder(mod.name));
}

async function takeOutOfLayout(file, blocks) {
  const path = `${appHome()}/layouts/${file}`;
  const before = await readTextFile(path);
  let tree;
  try {
    tree = JSON.parse(before);
  } catch {
    return false; // not a layout this can read: left alone
  }
  const swapped = blocks.reduce((count, mod) => count + swapMod(tree, mod.name, mod.replaces), 0);
  if (swapped) await writeTextFile(path, toJson(tree), before);
  return swapped > 0;
}

// Resolves true when any layout file was changed.
async function takeOutOfLayouts(tool) {
  const blocks = tool.mods.filter((mod) => mod.kind === "block" && mod.replaces);
  if (!blocks.length) return false;
  const files = (await readdir(`${appHome()}/layouts`)).filter((name) => name.endsWith(".json"));
  let changed = false;
  for (const file of files) changed = (await takeOutOfLayout(file, blocks)) || changed;
  return changed;
}

async function unbindToolKeys(tool) {
  if (!tool.keys) return;
  const user = await readUserKeys().catch(() => null);
  if (user && unbindKeys(user.keys, tool.keys).length) await writeTextFile(keysPath(), toJson(user.keys), user.before);
}

// The folder and everything in it, the files the app wrote there included.
async function deleteFolder(folder) {
  if (!(await exists(folder))) return;
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) await deleteFolder(`${folder}/${entry.name}`);
    else await unlink(`${folder}/${entry.name}`);
  }
  await rmdir(folder);
}
