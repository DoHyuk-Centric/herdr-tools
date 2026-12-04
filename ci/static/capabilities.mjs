// What each mod can reach, read from its code: programs it runs, the network,
// files, app commands. The list is compared with ci/capabilities.json, so a
// pull request that gives a mod a new reach has to say so in a file the
// reviewer sees. Ways of hiding a reach (eval, dynamic import, passing `exec`
// around) are refused outright.
//
//   node ci/verify.mjs --write-capabilities   rewrite ci/capabilities.json from the code

import { existsSync, writeFileSync } from "node:fs";
import { join, dirname, resolve, relative, isAbsolute, sep } from "node:path";
import ts from "typescript";
import { ROOT, findMods, readText, readJson, repoPath } from "../lib/repo.mjs";

export const name = "capabilities";

const POLICY_PATH = join(ROOT, "ci", "capabilities.json");

// ==================== Rules: which name gives which reach ====================

// Names of the `herdr` module that reach outside the window.
const HERDR_REACH = {
  exec: "exec",
  hc: "hc",
  knownAgents: "system-info",
  readTextFile: "fs-read",
  watchFolder: "fs-read",
  pickFolder: "fs-read",
  pickFiles: "fs-read",
  writeTextFile: "fs-write",
  sendFeedback: "feedback",
  feedbackAttachImages: "feedback",
  feedbackPasteImage: "feedback",
  feedbackPickImages: "feedback",
};
const FS_READS = new Set(["readFile", "readdir", "exists", "stat", "lstat", "access", "realpath", "readlink"]);
// The runtime's `process` module runs programs and ends the app, besides naming the platform.
const PROCESS_REACH = { run: "exec", exit: "app-exit" };
// Modules of the runtime and the reach importing anything from them gives (null: none;
// "by-name": it depends on the name imported).
const MODULE_REACH = {
  "gpui-kit": null, "gpui-base": null, "gpui": null, "gpui-component": null, "gpui-shell": null, "gpui-fps": null,
  "buffer": null, "path": null, "url": null, "crypto": null, "zlib": null, "console": null,
  "herdr": "by-name", "fs/promises": "by-name", "process": "by-name",
  "os": "system-info",
  "net": "network", "websocket": "network",
};
// A table's own entry: a name such as "constructor" is in every object, and is not an entry.
const lookup = (table, name) => (Object.hasOwn(table, name) ? table[name] : undefined);

// The reach one imported name gives.
function reachOf(module, name) {
  if (module === "herdr") return lookup(HERDR_REACH, name) ?? null;
  if (module === "fs/promises") return FS_READS.has(name) ? "fs-read" : "fs-write";
  if (module === "process") return lookup(PROCESS_REACH, name) ?? "system-info";
  return null;
}
// Methods of the view's context (`cx`) that reach outside the window, whatever they are called on.
const METHOD_REACH = { open_url: "open-url", read_from_clipboard: "clipboard-read", write_to_clipboard: "clipboard-write" };
// Imported names that must be called where they are imported, never stored or handed on.
const CALLED_DIRECTLY = new Set(["exec", "hc", "run", "readTextFile", "writeTextFile", "sendFeedback"]);
const CALLED_DIRECTLY_FROM = new Set(["herdr", "fs/promises", "process"]);
// Globals that run text as code or reach the runtime behind the imports. (`process` and
// `window` exist as globals too: a mod imports what it needs from them by name instead.)
const FORBIDDEN_GLOBALS = new Set(["eval", "Function", "require", "globalThis", "process", "window", "self"]);
const NETWORK_GLOBALS = new Set(["fetch", "WebSocket"]);
// An app command by its look: one of Herdr's command families, a dot, a name.
const COMMAND_LIKE = /^(space|tab|pane|terminal|agent|layout|mod|overlay|app|window)\.[a-z_]+$/;
// The same look, on a file's name ("mod.json", "layout.error").
const FILE_LIKE = /\.(json|js|svg|png|md|toml|error|sock|txt)$/;
const URL_IN_TEXT = /https?:\/\/([A-Za-z0-9.-]+)/g;

// ==================== Scan: one mod's scripts ====================

const lineOf = (source, node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
const isStringLike = (node) => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);

// What a mod reaches, and what in its code hides a reach or is not valid JavaScript.
export function scanMod(mod) {
  const found = { capabilities: new Set(), commands: new Set(), hosts: new Set(), dynamicCommands: false, problems: [] };
  for (const path of mod.scripts) scanScript(mod, path, found);
  readManifest(mod, found);
  return found;
}

// What mod.json itself asks the app for: a mod with link rules is handed every matching link clicked in a terminal.
function readManifest(mod, found) {
  const manifest = readJson(join(mod.folder, "mod.json")).value;
  if (Array.isArray(manifest?.link_handlers) && manifest.link_handlers.length) found.capabilities.add("link-handler");
}

function scanScript(mod, path, found) {
  const source = ts.createSourceFile(path, readText(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const problem = (node, message) => found.problems.push({ where: `${repoPath(path)}:${node ? lineOf(source, node) : 1}`, message });
  for (const diagnostic of source.parseDiagnostics) {
    const line = source.getLineAndCharacterOfPosition(diagnostic.start).line + 1;
    found.problems.push({ where: `${repoPath(path)}:${line}`, message: `syntax error: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, " ")}` });
  }
  const imported = readImports(mod, path, source, found, problem);
  const declared = readDeclaredNames(source);
  const visit = (node) => {
    readCall(node, imported, found, problem);
    readIdentifier(node, imported, declared, found, problem);
    readMethod(node, found);
    readStrings(node, found);
    ts.forEachChild(node, visit);
  };
  visit(source);
}

// The names a script imports from the runtime: local name -> { module, name }.
function readImports(mod, path, source, found, problem) {
  const imported = new Map();
  for (const statement of source.statements) {
    if (ts.isExportDeclaration(statement) && statement.moduleSpecifier) readModule(mod, path, statement, statement.moduleSpecifier.text, found, problem, true);
    if (!ts.isImportDeclaration(statement)) continue;
    const module = statement.moduleSpecifier.text;
    if (readModule(mod, path, statement, module, found, problem, false)) continue;
    readImportedNames(statement, module, imported, found, problem);
  }
  return imported;
}

// A relative import stays in the mod's folder; any other is a module of the runtime.
// Returns true when the import is relative (its names are the mod's own).
function readModule(mod, path, statement, module, found, problem, reexport) {
  if (module.startsWith(".")) {
    const target = resolve(dirname(path), module);
    const inside = relative(mod.folder, target);
    if (inside.startsWith("..") || isAbsolute(inside)) problem(statement, `imports ${module}, outside the mod's own folder`);
    else if (!existsSync(target)) problem(statement, `imports ${module}, which does not exist`);
    return true;
  }
  const moduleReach = lookup(MODULE_REACH, module);
  if (moduleReach === undefined) problem(statement, `imports "${module}", which is not a module of the Herdr runtime this check knows`);
  else if (reexport) problem(statement, `re-exports from "${module}": import the names where they are used`);
  else if (moduleReach && moduleReach !== "by-name") found.capabilities.add(moduleReach);
  return false;
}

function readImportedNames(statement, module, imported, found, problem) {
  const clause = statement.importClause;
  if (!clause || clause.name || !clause.namedBindings || ts.isNamespaceImport(clause.namedBindings)) {
    return problem(statement, `import the names you use from "${module}" one by one, so each can be reviewed`);
  }
  for (const element of clause.namedBindings.elements) {
    const original = (element.propertyName ?? element.name).text;
    imported.set(element.name.text, { module, name: original, node: element });
    const reach = reachOf(module, original);
    if (reach) found.capabilities.add(reach);
  }
}

// Calls: code from text, the network, and app commands by name.
function readCall(node, imported, found, problem) {
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) problem(node, "dynamic import() hides what a mod loads");
  if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return;
  if (imported.get(node.expression.text)?.module !== "herdr" || imported.get(node.expression.text).name !== "run") return;
  const command = node.arguments[0];
  if (command && isStringLike(command)) found.commands.add(command.text);
  else found.dynamicCommands = true;
}

// A name used as a value (not a property's name, and not where it is imported).
function isValueUse(node) {
  const parent = node.parent;
  if (ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent)) return false;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
  if ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent)) && parent.name === node) return false;
  return true;
}

// The names a script declares itself: a variable or parameter called `window` is not the global.
function readDeclaredNames(source) {
  const declared = new Set();
  const visit = (node) => {
    const isDeclaration = ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isBindingElement(node);
    if (isDeclaration && node.name && ts.isIdentifier(node.name)) declared.add(node.name.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return declared;
}

function readIdentifier(node, imported, declared, found, problem) {
  if (!ts.isIdentifier(node) || !isValueUse(node)) return;
  const isGlobal = !imported.has(node.text) && !declared.has(node.text);
  if (FORBIDDEN_GLOBALS.has(node.text) && isGlobal) problem(node, `${node.text} can run or reach anything unseen: it is not used in a mod`);
  if (NETWORK_GLOBALS.has(node.text) && isGlobal) found.capabilities.add("network");
  const origin = imported.get(node.text);
  if (!origin || !CALLED_DIRECTLY.has(origin.name) || !CALLED_DIRECTLY_FROM.has(origin.module)) return;
  const called = ts.isCallExpression(node.parent) && node.parent.expression === node;
  if (!called) problem(node, `${node.text} is called where it is imported, not stored or passed on`);
}

// A method that reaches outside, by its name: `cx.open_url(...)`, or the name as text (`cx["open_url"]`).
function readMethod(node, found) {
  const named = ts.isPropertyAccessExpression(node) ? node.name.text : isStringLike(node) ? node.text : null;
  if (named !== null && lookup(METHOD_REACH, named)) found.capabilities.add(lookup(METHOD_REACH, named));
}

// Text in the code: the hosts of its URLs, and app commands named anywhere.
function readStrings(node, found) {
  if (!isStringLike(node) && !ts.isTemplateHead(node) && !ts.isTemplateMiddle(node) && !ts.isTemplateTail(node)) return;
  for (const [, host] of node.text.matchAll(URL_IN_TEXT)) found.hosts.add(host.toLowerCase());
  if (COMMAND_LIKE.test(node.text) && !FILE_LIKE.test(node.text)) found.commands.add(node.text);
}

// ==================== Policy: the reach each mod is allowed ====================

const sorted = (set) => [...set].sort();

// The policy entry a scan amounts to.
function toEntry(found) {
  const entry = { capabilities: sorted(found.capabilities), commands: sorted(found.commands), hosts: sorted(found.hosts) };
  if (found.dynamicCommands) entry.dynamicCommands = true;
  return entry;
}

export function buildPolicy(mods = findMods()) {
  return {
    "//": [
      "What each mod reaches, kept in step with its code by ci/static/capabilities.mjs.",
      "capabilities: exec (runs programs), hc (drives herdr-core), network, fs-read, fs-write,",
      "system-info, feedback, open-url, clipboard-read, clipboard-write, link-handler, app-exit.",
      "commands: the app commands it names. hosts: the hosts of the URLs in its code.",
      "dynamicCommands: it runs a command whose name is not written at the call.",
      "A change here is a change to what a tool can do on someone's computer: review it as one.",
    ],
    mods: Object.fromEntries(mods.map((mod) => [mod.name, toEntry(scanMod(mod))])),
  };
}

export function writePolicy() {
  writeFileSync(POLICY_PATH, JSON.stringify(buildPolicy(), null, 2) + "\n");
  console.log(`wrote ${repoPath(POLICY_PATH)}`);
}

// What a list has that the allowed one does not, and the other way round.
function compareLists(label, actual, allowed, where, report) {
  for (const item of actual.filter((item) => !allowed.includes(item))) {
    report.error(where, `new ${label} "${item}" is not in ci/capabilities.json: add it there if the mod needs it, and say so in the pull request`);
  }
  for (const item of allowed.filter((item) => !actual.includes(item))) {
    report.error(where, `ci/capabilities.json allows ${label} "${item}", which the mod no longer uses: remove it`);
  }
}

export function check(report) {
  const { value: policy, error } = readJson(POLICY_PATH);
  if (error) return report.error("ci/capabilities.json", `cannot be read: ${error}`);
  const mods = findMods();
  for (const mod of mods) checkModAgainstPolicy(mod, policy.mods?.[mod.name], report);
  for (const listed of Object.keys(policy.mods ?? {})) {
    if (!mods.some((mod) => mod.name === listed)) report.error("ci/capabilities.json", `lists ${listed}, which is not a mod here: remove it`);
  }
}

function checkModAgainstPolicy(mod, allowed, report) {
  const where = `${mod.tool}/mods/${mod.name}`;
  const found = scanMod(mod);
  for (const problem of found.problems) report.error(problem.where, problem.message);
  if (!allowed) return report.error(where, "has no entry in ci/capabilities.json: run `node ci/verify.mjs --write-capabilities` and review what it lists");
  const actual = toEntry(found);
  compareLists("capability", actual.capabilities, allowed.capabilities ?? [], where, report);
  compareLists("command", actual.commands, allowed.commands ?? [], where, report);
  compareLists("host", actual.hosts, allowed.hosts ?? [], where, report);
  if (Boolean(actual.dynamicCommands) !== Boolean(allowed.dynamicCommands)) {
    report.error(where, actual.dynamicCommands ? "runs a command whose name is not written at the call; ci/capabilities.json does not allow that (dynamicCommands)" : "ci/capabilities.json allows dynamicCommands, which the mod no longer needs: remove it");
  }
}
