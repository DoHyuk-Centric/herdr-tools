// The rules of the Herdr Tools catalog, with no Herdr in them: how a file is
// fingerprinted, how a tool's files here compare with the repository's, and
// how a tool's keys and layout placements are added and taken back. The
// dialog (main.js), the installer (installer.js) and the repository's
// catalog builder (scripts/build-catalog.mjs, run by Node) all use this file,
// so the three can't disagree.

// ==================== Names: what a catalog may ask to be written ====================

// A mod folder or a file in it: plain characters, never hidden, never a path.
export const isSafeName = (name) => typeof name === "string" && /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(name);

// Files the app writes into every mod folder: not part of a tool.
export const isAppWritten = (name) => name.startsWith(".") || name.endsWith(".d.ts") || name === "jsconfig.json" || name === "node_modules";

// ==================== Dialog tools: on and off, inside mod.json ====================

// Off moves the palette entries aside inside the mod's own mod.json (the
// palette reads that file each time it opens); on moves them back.
export function turnOff(json) {
  if (json.palette) json.tool.palette = json.palette;
  delete json.palette;
  json.tool.off = true;
  return json;
}

export function turnOn(json) {
  if (json.tool?.palette) json.palette = json.tool.palette;
  delete json.tool?.palette;
  delete json.tool?.off;
  return json;
}

// ==================== Fingerprints: is this file the repository's? ====================

// FNV-1a over the text without carriage returns, so a Windows checkout and a
// download of the same file agree.
function hashText(text) {
  let hash = 0x811c9dc5;
  for (const char of text.replace(/\r/g, "")) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])]));
}

// A mod.json as the repository has it: switched on, keys in one order. A tool
// that is switched off here is still the same version.
function canonicalModJson(text) {
  try {
    return JSON.stringify(sortKeys(turnOn(JSON.parse(text))));
  } catch {
    return text;
  }
}

export const fingerprint = (fileName, text) => hashText(fileName === "mod.json" ? canonicalModJson(text) : text);

// ==================== State: a catalog tool against the files here ====================

// `local` is what is on this computer for each of the tool's mods:
//   { [mod]: { exists, isTool, files: { [file]: text | null } } }
// "absent": none of its folders are here. "taken": a folder of that name is
// here but isn't a Herdr Tool. "current": every file matches the catalog.
// "changed": anything else (an older version, a hand edit, a missing file).
export function toolState(tool, local) {
  const here = tool.mods.filter((mod) => local[mod.name]?.exists);
  if (!here.length) return "absent";
  if (here.some((mod) => !local[mod.name].isTool)) return "taken";
  const matches = (mod) => Object.entries(mod.files).every(([file, print]) => {
    const text = local[mod.name]?.files?.[file];
    return typeof text === "string" && fingerprint(file, text) === print;
  });
  return tool.mods.every(matches) ? "current" : "changed";
}

// ==================== Keys: a tool's shortcuts in the person's keys.json ====================

const sameAction = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Adds the tool's shortcuts to `userKeys` (changed in place). A key the
// person already uses for something else is left alone. Returns the keys
// added and the keys that were taken.
export function bindKeys(userKeys, toolKeys) {
  const added = [];
  const taken = [];
  for (const [section, bindings] of Object.entries(toolKeys ?? {})) {
    for (const [combo, action] of Object.entries(bindings)) {
      const current = userKeys[section]?.[combo];
      if (current === undefined) {
        userKeys[section] = { ...userKeys[section], [combo]: action };
        added.push(combo);
      } else if (!sameAction(current, action)) taken.push(combo);
    }
  }
  return { added, taken };
}

// Takes the tool's shortcuts back out, only where they still run the tool.
// Returns the keys removed.
export function unbindKeys(userKeys, toolKeys) {
  const removed = [];
  for (const [section, bindings] of Object.entries(toolKeys ?? {})) {
    for (const [combo, action] of Object.entries(bindings)) {
      if (userKeys[section] && sameAction(userKeys[section][combo], action)) {
        delete userKeys[section][combo];
        removed.push(combo);
      }
    }
  }
  return removed;
}

// "alt-a" reads "Alt+A".
export const keyLabel = (combo) => combo.split("-").map((part) => (part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1))).join("+");

// ==================== Layouts: where a layout places a mod ====================

// Since Herdr 0.1.19 the main layout does not name these shipped mods: its
// "sheet" mods draw them. The Agents list is sheet-side with part "agents",
// a pane's header is sheet-pane. A layout copied from that main places a tool
// where the sheet form is, and gets the sheet form back when the tool goes.
const SHEET_FORMS = {
  agents: { mod: "sheet-side", props: { part: "agents" } },
  pane: { mod: "sheet-pane" },
};

const sheetFormOf = (mod) => (Object.prototype.hasOwnProperty.call(SHEET_FORMS, mod) ? SHEET_FORMS[mod] : null);

// True when this one placement is the sheet form of the shipped mod.
function isSheetForm(node, mod) {
  const form = sheetFormOf(mod);
  if (!form || node.mod !== form.mod) return false;
  return Object.entries(form.props ?? {}).every(([name, value]) => node.props?.[name] === value);
}

// True when this one placement shows the mod: by its name, or by its sheet form.
const places = (node, mod) => node.mod === mod || isSheetForm(node, mod);

// True when any placement in the tree is a sheet mod: the layout is a copy of the sheet main.
function isSheetLayout(node) {
  if (!node || typeof node !== "object") return false;
  if (typeof node.mod === "string" && node.mod.startsWith("sheet-")) return true;
  return Object.values(node).some(isSheetLayout);
}

// True when the layout tree places this mod anywhere: a block, a pane header,
// a stack header, a floating block.
export function layoutUses(node, mod) {
  if (!node || typeof node !== "object") return false;
  if (places(node, mod)) return true;
  return Object.values(node).some((child) => layoutUses(child, mod));
}

// Puts one mod in a placement. Props that belonged to a sheet form go with it,
// and come back with it; any other props stay as the person has them.
function placeMod(node, from, to, sheet) {
  const leaving = isSheetForm(node, from) ? sheetFormOf(from) : null;
  const arriving = sheet ? sheetFormOf(to) : null;
  if (leaving?.props) delete node.props;
  node.mod = arriving ? arriving.mod : to;
  if (arriving?.props) node.props = { ...arriving.props };
}

function swapPlacements(node, from, to, sheet) {
  if (!node || typeof node !== "object") return 0;
  let swapped = 0;
  if (places(node, from)) {
    placeMod(node, from, to, sheet);
    swapped++;
  }
  for (const child of Object.values(node)) swapped += swapPlacements(child, from, to, sheet);
  return swapped;
}

// Changes every placement of one mod to another in a layout tree. Returns how many.
export function swapMod(tree, from, to) {
  return swapPlacements(tree, from, to, isSheetLayout(tree));
}

// ==================== Catalog: is this the shape the installer can use? ====================

function isTool(tool) {
  return isSafeName(tool?.id) && typeof tool.name === "string" && Array.isArray(tool.mods) && tool.mods.length > 0
    && tool.mods.every((mod) => isSafeName(mod?.name) && mod.files && typeof mod.files === "object"
      && Object.keys(mod.files).length > 0 && Object.keys(mod.files).every(isSafeName));
}

// The tools of a downloaded catalog, or an error naming what is wrong with it.
export function readCatalog(json) {
  if (!Array.isArray(json?.tools)) throw new Error("the tool list isn't in the expected form");
  const broken = json.tools.find((tool) => !isTool(tool));
  if (broken) throw new Error(`the tool list has an entry it can't use (${broken?.id ?? "no id"})`);
  return json.tools;
}
