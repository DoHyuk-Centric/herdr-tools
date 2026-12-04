// Shortcuts across tools: two tools installed together must not want the same
// key. (A key Herdr itself binds by default is found by herdr/compat.mjs,
// which knows the app version.)

import { findTools, readJson } from "../lib/repo.mjs";

export const name = "keys";

const MODIFIERS = ["ctrl", "alt", "shift", "cmd", "super", "fn"];

// "shift-alt-n" and "alt-shift-n" are the same key: modifiers in one order, lowercase.
export function normalizeKey(key) {
  const parts = key.toLowerCase().split("-");
  // A trailing "-" is the minus key itself ("ctrl--").
  const last = key.endsWith("-") ? "-" : parts.pop();
  const modifiers = parts.filter(Boolean).sort((a, b) => MODIFIERS.indexOf(a) - MODIFIERS.indexOf(b));
  return [...modifiers, last].join("-");
}

// Every binding of every tool: { tool, section, key, command }.
export function collectBindings(tools = findTools()) {
  return tools.flatMap((tool) => {
    const keys = tool.keysPath ? readJson(tool.keysPath).value : null;
    return Object.entries(keys ?? {}).flatMap(([section, bindings]) =>
      Object.entries(bindings && typeof bindings === "object" ? bindings : {}).map(([key, command]) => ({ tool: tool.name, section, key: normalizeKey(key), command })));
  });
}

export function check(report) {
  const taken = new Map();
  for (const binding of collectBindings()) {
    // Whatever the section: a global key is heard everywhere, so the same key in two tools clashes.
    const other = taken.get(binding.key);
    if (other && other.tool !== binding.tool) report.error(`${binding.tool}/keys.json`, `${binding.key} is also bound by ${other.tool} (${other.command})`);
    taken.set(binding.key, binding);
  }
}
