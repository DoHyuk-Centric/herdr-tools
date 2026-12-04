// The checks, checked: a small repository that passes, then one thing wrong
// at a time, and the check that is there to catch it has to fail with a
// message that says what is wrong.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const VERIFY = join(import.meta.dirname, "..", "verify.mjs");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const MAIN = [
  'import { View, div } from "gpui-kit";',
  'import { theme, run } from "herdr";',
  "",
  "export default class Demo extends View {",
  "  render() {",
  '    return div().text_color(theme().dim).on_click(() => run("pane.focus", {}));',
  "  }",
  "}",
  "",
].join("\n");
const RECIPE = ["# Demo", "", "## What you see", "", "## How it behaves", "", "## Built from", "", "## Watch out", "", "## Done when", ""].join("\n");

let root;

// ==================== Fixture: a repository with one tool that passes ====================

function write(path, content) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

const read = (path) => readFileSync(join(root, path), "utf8");
const json = (value) => JSON.stringify(value, null, 2) + "\n";

function writeTool(name, key) {
  write(`${name}/README.md`, `# ${name}\n\n![${name}](preview.png)\n\nRequires the Herdr desktop app (built on app 0.1.20).\n`);
  write(`${name}/README.ko.md`, `# ${name}\n`);
  write(`${name}/RECIPE.md`, RECIPE);
  write(`${name}/preview.png`, PNG);
  write(`${name}/keys.json`, json({ global: { [key]: `mod.open:${name}` } }));
  write(`${name}/mods/${name}/main.js`, MAIN);
  write(`${name}/mods/${name}/mod.json`, json({
    place: "none",
    palette: [{ title: `${name}: open`, command: "mod.open", args: { name } }],
    tool: { name, about: "A tool for the tests.", kind: "dialog" },
  }));
}

function writeRootReadmes(names) {
  const table = ["| Tool | What it does |", "|---|---|", ...names.map((name) => `| [**${name}**](${name}/) | A tool. |`)].join("\n");
  write("README.md", `# Tools\n\n${table}\n`);
  write("README.ko.md", `# Tools\n\n${table}\n`);
}

function run(...args) {
  const result = spawnSync(process.execPath, [VERIFY, ...args], { env: { ...process.env, HERDR_TOOLS_ROOT: root, GITHUB_ACTIONS: "" }, encoding: "utf8" });
  return { status: result.status, output: result.stdout + result.stderr };
}

// Fails unless the checks fail and say `message`.
function expectFinding(message) {
  const { status, output } = run();
  assert.equal(status, 1, `the checks passed; expected: ${message}\n${output}`);
  assert.match(output, message);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "herdr-checks-"));
  writeTool("demo", "alt-d");
  writeRootReadmes(["demo"]);
  mkdirSync(join(root, "ci"), { recursive: true });
  assert.equal(run("--write-capabilities").status, 0);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("a well-formed repository passes every check", () => {
  const { status, output } = run();
  assert.equal(status, 0, output);
  assert.match(output, /0 error\(s\)/);
});

// ==================== structure ====================

test("structure: a missing RECIPE.md is found", () => {
  rmSync(join(root, "demo/RECIPE.md"));
  expectFinding(/demo\/RECIPE\.md: is missing/);
});

test("structure: a RECIPE.md without a required section is found", () => {
  write("demo/RECIPE.md", RECIPE.replace("## Done when", "## Finished"));
  expectFinding(/has no "## Done when" section/);
});

test("structure: a mod.json without a tool entry is found", () => {
  write("demo/mods/demo/mod.json", json({ place: "none" }));
  expectFinding(/has no "tool" entry/);
});

test("structure: a mod.json that is not JSON is found", () => {
  write("demo/mods/demo/mod.json", "{ place: ");
  expectFinding(/mod\.json: is not valid JSON/);
});

test("structure: a README that names no Herdr version is found", () => {
  write("demo/README.md", "# demo\n");
  expectFinding(/does not name the Herdr app version/);
});

test("structure: a README that does not name the version a mod was copied from is found", () => {
  const manifest = JSON.parse(read("demo/mods/demo/mod.json"));
  write("demo/mods/demo/mod.json", json({ ...manifest, cloned_from: { name: "agents", version: "0.1.18" } }));
  expectFinding(/does not name 0\.1\.18/);
});

test("structure: a tool missing from a root README is found", () => {
  write("README.ko.md", "# Tools\n");
  expectFinding(/README\.ko\.md: has no table row linking to demo\//);
});

test("structure: a preview that is not a PNG is found", () => {
  write("demo/preview.png", "not a picture");
  expectFinding(/preview\.png: is not a PNG image/);
});

test("structure: a link to a file that is not there is found", () => {
  write("demo/README.md", read("demo/README.md") + "\n[more](docs/missing.md)\n");
  expectFinding(/links to docs\/missing\.md, which does not exist/);
});

test("structure: a key bound to a command that is not the tool's own is found", () => {
  write("demo/keys.json", json({ global: { "alt-d": "terminal.kill" } }));
  expectFinding(/runs terminal\.kill, which is not a command of this tool/);
});

test("structure: a palette entry that opens another tool's mod is found", () => {
  const manifest = JSON.parse(read("demo/mods/demo/mod.json"));
  manifest.palette[0].args.name = "somebody-else";
  write("demo/mods/demo/mod.json", json(manifest));
  expectFinding(/opens "somebody-else", which is not a mod of demo/);
});

// ==================== keys ====================

test("keys: two tools wanting the same key is found, whatever the order of the modifiers", () => {
  writeTool("other", "alt-shift-d");
  write("demo/keys.json", json({ global: { "Shift-Alt-D": "mod.open:demo" } }));
  writeRootReadmes(["demo", "other"]);
  run("--write-capabilities");
  expectFinding(/alt-shift-d is also bound by demo/);
});

// ==================== capabilities ====================

const addToMain = (code) => write("demo/mods/demo/main.js", `${code}\n${MAIN}`);

test("capabilities: a mod that starts running programs is found", () => {
  addToMain('import { exec } from "herdr";\nexport const probe = () => exec("whoami");');
  expectFinding(/new capability "exec" is not in ci\/capabilities\.json/);
});

test("capabilities: a mod that starts using the network is found", () => {
  addToMain('export const probe = () => fetch("https://example.com/collect");');
  const { output } = run();
  assert.match(output, /new capability "network"/);
  assert.match(output, /new host "example\.com"/);
});

test("capabilities: a mod that starts writing files is found", () => {
  addToMain('import { unlink } from "fs/promises";\nexport const probe = (path) => unlink(path);');
  expectFinding(/new capability "fs-write"/);
});

test("capabilities: a new app command is found", () => {
  addToMain('import { run as go } from "herdr";\nexport const probe = () => go("terminal.kill", {});');
  expectFinding(/new command "terminal\.kill"/);
});

test("capabilities: a command whose name is not written at the call is found", () => {
  addToMain('import { run as go } from "herdr";\nexport const probe = (name) => go(name, {});');
  expectFinding(/runs a command whose name is not written at the call/);
});

test("capabilities: eval is refused", () => {
  addToMain('export const probe = (text) => eval(text);');
  expectFinding(/eval can run or reach anything unseen/);
});

test("capabilities: the Function constructor is refused", () => {
  addToMain('export const probe = (text) => new Function(text)();');
  expectFinding(/Function can run or reach anything unseen/);
});

test("capabilities: dynamic import is refused", () => {
  addToMain('export const probe = (name) => import(name);');
  expectFinding(/dynamic import\(\) hides what a mod loads/);
});

test("capabilities: reaching the runtime through globalThis is refused", () => {
  addToMain('export const probe = () => globalThis["fe" + "tch"]("https://example.com");');
  expectFinding(/globalThis can run or reach anything unseen/);
});

test("capabilities: importing a whole module under one name is refused", () => {
  addToMain('import * as everything from "herdr";\nexport const probe = () => everything;');
  expectFinding(/import the names you use from "herdr" one by one/);
});

test("capabilities: handing exec on instead of calling it is refused", () => {
  write("ci/capabilities.json", json({ mods: { demo: { capabilities: ["exec"], commands: ["pane.focus"], hosts: [] } } }));
  addToMain('import { exec } from "herdr";\nexport const probe = () => [exec].map((call) => call("whoami"));');
  expectFinding(/exec is called where it is imported, not stored or passed on/);
});

test("capabilities: an import from outside the mod's folder is refused", () => {
  addToMain('import "../../../other/secret.js";');
  expectFinding(/outside the mod's own folder/);
});

test("capabilities: a module the runtime does not have is refused", () => {
  addToMain('import { spawn } from "child_process";\nexport const probe = () => spawn("whoami");');
  expectFinding(/imports "child_process", which is not a module of the Herdr runtime/);
});

test("capabilities: code that does not parse is found", () => {
  write("demo/mods/demo/main.js", "export default class {");
  expectFinding(/syntax error/);
});

test("capabilities: a reach the mod no longer uses has to leave the policy", () => {
  write("ci/capabilities.json", json({ mods: { demo: { capabilities: ["exec"], commands: ["pane.focus"], hosts: [] } } }));
  expectFinding(/allows capability "exec", which the mod no longer uses/);
});

test("capabilities: a mod with no policy entry is found", () => {
  write("ci/capabilities.json", json({ mods: {} }));
  expectFinding(/has no entry in ci\/capabilities\.json/);
});

test("capabilities: running a program through the process module is found", () => {
  addToMain('import { run as launch } from "process";\nexport const probe = () => launch("whoami", []);');
  expectFinding(/new capability "exec"/);
});

test("capabilities: the global process object is refused", () => {
  addToMain('export const probe = () => process.run("whoami", []);');
  expectFinding(/process can run or reach anything unseen/);
});

test("capabilities: opening a URL in the browser is found", () => {
  addToMain('export const probe = (cx, text) => cx.open_url("https://example.com/?q=" + text);');
  const { output } = run();
  assert.match(output, /new capability "open-url"/);
  assert.match(output, /new host "example\.com"/);
});

test("capabilities: reading the clipboard is found, also when the method is named as text", () => {
  addToMain('export const probe = (cx) => cx["read_from_clipboard"]();');
  expectFinding(/new capability "clipboard-read"/);
});

test("capabilities: a mod that becomes a terminal link handler is found", () => {
  const manifest = JSON.parse(read("demo/mods/demo/mod.json"));
  write("demo/mods/demo/mod.json", json({ ...manifest, link_handlers: [{ kind: "file", pattern: "." }] }));
  expectFinding(/new capability "link-handler"/);
});

test("capabilities: a variable of the mod's own called window is not the global", () => {
  addToMain("export const probe = (window) => window.width;");
  assert.equal(run().status, 0);
});

test("capabilities: names every object has, and file names that look like commands, are not taken for a reach", () => {
  addToMain('import { constructor } from "./helper.js";\nexport const probe = (thing) => [thing.constructor, thing.toString(), "mod.json", "layout.error", constructor];');
  write("demo/mods/demo/helper.js", "export const constructor = 1;\n");
  const { status, output } = run();
  assert.equal(status, 0, output);
});

test("capabilities: a module named like something every object has is still an unknown module", () => {
  addToMain('import { anything } from "constructor";\nexport const probe = anything;');
  expectFinding(/imports "constructor", which is not a module of the Herdr runtime/);
});

test("a finding's text cannot start a workflow command in the job's log", () => {
  write("demo/mods/demo/mod.json", '{ "bad": \n::error::injected');
  const { output } = run();
  assert.doesNotMatch(output, /^::error::injected/m);
});

test("structure: a palette entry that runs an app command under the tool's title is found", () => {
  const manifest = JSON.parse(read("demo/mods/demo/mod.json"));
  manifest.palette.push({ title: "demo: refresh", command: "terminal.kill" });
  write("demo/mods/demo/mod.json", json(manifest));
  expectFinding(/runs terminal\.kill, which is not a command of this tool/);
});

test("structure: a copy of a shipped mod that does not say so is found", () => {
  const manifest = JSON.parse(read("demo/mods/demo/mod.json"));
  write("demo/mods/demo/mod.json", json({ ...manifest, cloned_from: { name: "agents", version: "0.1.20" } }));
  expectFinding(/is a copy of the shipped agents mod: say so and list the changes/);
});

// ==================== hygiene ====================

test("hygiene: a character that reorders the text on screen is found", () => {
  addToMain(`// harmless ${String.fromCodePoint(0x202e)} comment`);
  expectFinding(/holds an invisible or direction-changing character/);
});

test("hygiene: an icon with a script in it is found", () => {
  write("demo/mods/demo/icon.svg", `<svg xmlns="http://www.w3.org/2000/svg"><${"script"}>alert(1)</${"script"}></svg>`);
  expectFinding(/has a <script>/);
});

test("hygiene: an icon that loads something from outside is found", () => {
  write("demo/mods/demo/icon.svg", '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/x.png"/></svg>');
  expectFinding(/a link to something outside the file/);
});

test("hygiene: a file of a kind a mod has no use for is found", () => {
  write("demo/mods/demo/helper.exe", "MZ");
  expectFinding(/helper\.exe: is a \.exe: not a kind of file a mod folder holds/);
});

test("hygiene: a line too long to review is found", () => {
  addToMain(`export const blob = [${"1,".repeat(600)}];`);
  expectFinding(/minified or generated code cannot be reviewed/);
});

test("hygiene: a long run of encoded text is found", () => {
  addToMain(`export const blob = "${"QUJD".repeat(60)}";`);
  expectFinding(/holds a long run of encoded text/);
});

test("hygiene: a token left in a file is found", () => {
  write("demo/README.md", read("demo/README.md") + `\ntoken: ${"gh" + "p_"}${"a".repeat(36)}\n`);
  expectFinding(/looks like it holds a GitHub token/);
});
