// The catalog rules Tool List installs by: node --test scripts/catalog.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import { fingerprint, toolState, turnOff, bindKeys, unbindKeys, swapMod, layoutUses, isSafeName, readCatalog } from "../tool-list/mods/tool-list/catalog.js";

const MOD_JSON = JSON.stringify({ place: "none", palette: [{ title: "Open" }], tool: { name: "Demo", kind: "dialog" } }, null, 2);
const tool = { id: "demo", name: "Demo", mods: [{ name: "demo", kind: "dialog", files: { "main.js": fingerprint("main.js", "a\nb\n"), "mod.json": fingerprint("mod.json", MOD_JSON) } }] };
const local = (files, isTool = true) => ({ demo: { exists: true, isTool, files } });

test("a file's fingerprint ignores Windows line endings", () => {
  assert.equal(fingerprint("main.js", "a\r\nb\r\n"), fingerprint("main.js", "a\nb\n"));
  assert.notEqual(fingerprint("main.js", "a\nc\n"), fingerprint("main.js", "a\nb\n"));
});

test("a switched-off mod.json is still the same version", () => {
  const off = JSON.stringify(turnOff(JSON.parse(MOD_JSON)));
  assert.equal(fingerprint("mod.json", off), fingerprint("mod.json", MOD_JSON));
});

test("a tool's state follows the files on this computer", () => {
  assert.equal(toolState(tool, { demo: { exists: false, isTool: false, files: {} } }), "absent");
  assert.equal(toolState(tool, local({ "main.js": "a\r\nb\r\n", "mod.json": MOD_JSON })), "current");
  assert.equal(toolState(tool, local({ "main.js": "edited", "mod.json": MOD_JSON })), "changed");
  assert.equal(toolState(tool, local({ "main.js": null, "mod.json": MOD_JSON })), "changed");
  assert.equal(toolState(tool, local({ "main.js": "x", "mod.json": "{}" }, false)), "taken");
});

test("shortcuts are added only where the key is free, and taken back only where they still run the tool", () => {
  const user = { global: { "alt-a": "space.new" } };
  const keys = { global: { "alt-a": "demo.go", "alt-n": "mod.open:demo" } };
  assert.deepEqual(bindKeys(user, keys), { added: ["alt-n"], taken: ["alt-a"] });
  assert.deepEqual(bindKeys(user, keys), { added: [], taken: ["alt-a"] });
  assert.deepEqual(unbindKeys(user, keys), ["alt-n"]);
  assert.deepEqual(user, { global: { "alt-a": "space.new" } });
});

test("a layout tool swaps in for the mod it replaces, and back", () => {
  const tree = { type: "row", children: [{ content: { mod: "agents" } }, { header: { mod: "pane" } }] };
  assert.equal(swapMod(tree, "agents", "agents-scope"), 1);
  assert.ok(layoutUses(tree, "agents-scope") && !layoutUses(tree, "agents"));
  assert.equal(swapMod(tree, "agents-scope", "agents"), 1);
  assert.equal(swapMod(tree, "missing", "x"), 0);
});

test("a catalog can't name files outside a mod folder", () => {
  assert.ok(isSafeName("split-right.svg") && !isSafeName("../keys.json") && !isSafeName(".hidden") && !isSafeName("a/b"));
  assert.throws(() => readCatalog({ tools: [{ id: "demo", name: "Demo", mods: [{ name: "demo", files: { "../x": "0" } }] }] }));
  assert.equal(readCatalog({ tools: [tool] }).length, 1);
});
