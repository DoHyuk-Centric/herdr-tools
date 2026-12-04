// What a Herdr app version means for the tools, read from the app's source
// on GitHub (no app needs to be installed):
//   - a shipped mod a tool copied has changed since the copy was made, and
//     whether those changes merge into the copy or collide with it;
//   - a `herdr` function a tool imports is gone;
//   - a shipped icon a tool shows is gone;
//   - a tool's mod name, or a key it binds, is now Herdr's own;
//   - the mod a tool replaces is no longer in the default layout, so the
//     README's install step does not fit a new install.
//
//   node ci/herdr/compat.mjs                    against the locked version
//   node ci/herdr/compat.mjs --latest           against the latest release
//   node ci/herdr/compat.mjs --version 0.1.21   against that version
//   ... --report compat.md                      also write the findings as Markdown
//   ... --strict                                warnings fail too

import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { Report } from "../lib/report.mjs";
import { findTools, readText, readJson, repoPath } from "../lib/repo.mjs";
import { readLock, fetchManifest, resolveCommit, shippedFile, shippedPaths, compareVersions } from "../lib/herdr.mjs";
import { collectBindings, normalizeKey } from "../static/keys.mjs";
import { countMergeConflicts } from "../lib/merge.mjs";

async function main() {
  const target = await chooseTarget();
  const shipped = await readShipped(target);
  const tools = findTools();
  const report = new Report();
  await checkCopiedMods(tools, target, report.for("upstream-changes"));
  checkImportedFunctions(tools, shipped, report.for("herdr-api"));
  checkShippedAssets(tools, shipped, report.for("shipped-assets"));
  checkNames(tools, shipped, report.for("names"));
  checkDefaultKeys(tools, shipped, report.for("default-keys"));
  checkInstallSteps(tools, shipped, report.for("install-steps"));
  for (const check of ["upstream-changes", "herdr-api", "shipped-assets", "names", "default-keys", "install-steps"]) report.ran(check);
  finish(report, target);
}

// ==================== Target: the app version to compare with ====================

const hasFlag = (flag) => process.argv.includes(flag);

function argument(flag) {
  const at = process.argv.indexOf(flag);
  return at < 0 ? undefined : process.argv[at + 1];
}

// { version, commit, locked }: the version asked for and the source commit of its tag.
async function chooseTarget() {
  const lock = readLock();
  const version = hasFlag("--latest") ? (await fetchManifest("app")).version : (argument("--version") ?? lock.app.version);
  const commit = lock.sources[version] ?? (await resolveCommit(version));
  console.log(`Herdr app ${version} (${commit.slice(0, 7)}); the tools are verified against ${lock.app.version}`);
  return { version, commit, locked: lock.app.version, sources: lock.sources };
}

// What the app ships at the target: its paths, its `herdr` functions, its default keys and layouts.
async function readShipped(target) {
  const paths = await shippedPaths(target.commit);
  const types = (await shippedFile(target.commit, "herdr.d.ts")) ?? "";
  const keyFiles = await Promise.all(["keys.json", "keys.macos.json"].map((file) => shippedFile(target.commit, file)));
  const layouts = await Promise.all(paths.filter((path) => /^layouts\/[^/]+\.json$/.test(path)).map(async (path) => ({ path, text: await shippedFile(target.commit, path) })));
  return {
    paths: new Set(paths),
    mods: new Set(paths.filter((path) => path.startsWith("mods/")).map((path) => path.split("/")[1])),
    functions: new Set([...types.matchAll(/^\s*export (?:declare )?(?:function|const) (\w+)/gm)].map((match) => match[1])),
    keys: keyFiles.filter(Boolean).map((text) => JSON.parse(text)),
    layouts,
  };
}

// ==================== Copied mods: what the original has gained since the copy ====================

const sameText = (a, b) => a.replace(/\r\n/g, "\n") === b.replace(/\r\n/g, "\n");
const countLines = (text) => text.split("\n").length;

async function checkCopiedMods(tools, target, report) {
  for (const mod of tools.flatMap((tool) => tool.mods)) {
    const origin = readJson(join(mod.folder, "mod.json")).value?.cloned_from;
    if (origin) await checkCopiedMod(mod, origin, target, report);
  }
}

async function checkCopiedMod(mod, origin, target, report) {
  const where = `${mod.tool}/mods/${mod.name}`;
  if (compareVersions(origin.version, target.version) > 0) return;
  const baseCommit = target.sources[origin.version] ?? (await resolveCommit(origin.version).catch(() => null));
  if (!baseCommit) return report.error(`${where}/mod.json`, `was copied from ${origin.name} ${origin.version}, a version whose source cannot be found`);
  if (!target.sources[origin.version]) report.warn(`${where}/mod.json`, `${origin.version} is not pinned in ci/herdr.lock.json: run \`node ci/herdr/lock.mjs\``);
  for (const path of mod.files) await checkCopiedFile(mod, origin, path, baseCommit, target, report);
}

// One file of a copy against the original it came from and the original as it is now.
async function checkCopiedFile(mod, origin, path, baseCommit, target, report) {
  const file = repoPath(path).split("/").slice(3).join("/");
  if (file === "mod.json") return;
  const shippedPath = `mods/${origin.name}/${file}`;
  const [base, theirs] = await Promise.all([shippedFile(baseCommit, shippedPath), shippedFile(target.commit, shippedPath)]);
  // A file the original never had is the tool's own.
  if (base === null) return;
  const where = repoPath(path);
  const since = `${origin.name} ${origin.version} -> ${target.version}`;
  if (theirs === null) return report.warn(where, `the shipped ${origin.name} mod no longer has ${file} (${since})`);
  if (sameText(base, theirs)) return;
  if (!file.endsWith(".js")) return report.warn(where, `the shipped file changed (${since}): take the new one if the copy did not change it`);
  const conflicts = countMergeConflicts(readText(path), base, theirs);
  const size = `${countLines(base)} -> ${countLines(theirs)} lines`;
  if (conflicts === 0) report.warn(where, `the shipped ${file} changed (${since}, ${size}) and its changes merge into the copy cleanly: port them, then set cloned_from.version to ${target.version}`);
  else if (conflicts > 0) report.warn(where, `the shipped ${file} changed (${since}, ${size}) and ${conflicts} of its changes collide with the copy's own: port them by hand, then set cloned_from.version to ${target.version}`);
  else report.warn(where, `the shipped ${file} changed (${since}, ${size}); the merge could not be tried (git merge-file failed)`);
}

// ==================== API: the `herdr` functions the tools import ====================

// The names a script imports from "herdr", with the line of each.
function herdrImports(path) {
  const source = ts.createSourceFile(path, readText(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  return source.statements
    .filter((statement) => ts.isImportDeclaration(statement) && statement.moduleSpecifier.text === "herdr" && statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings))
    .flatMap((statement) => statement.importClause.namedBindings.elements.map((element) => ({
      name: (element.propertyName ?? element.name).text,
      line: source.getLineAndCharacterOfPosition(element.getStart(source)).line + 1,
    })));
}

function checkImportedFunctions(tools, shipped, report) {
  if (!shipped.functions.size) return report.error("defaults/herdr.d.ts", "lists no functions at this version: the check cannot tell what the app offers");
  for (const mod of tools.flatMap((tool) => tool.mods)) {
    for (const path of mod.scripts) {
      for (const { name, line } of herdrImports(path)) {
        if (!shipped.functions.has(name)) report.error(`${repoPath(path)}:${line}`, `imports ${name} from "herdr", which this app version does not have`);
      }
    }
  }
}

// ==================== Assets: the shipped icons and pictures the tools show ====================

function checkShippedAssets(tools, shipped, report) {
  const ownMods = new Set(tools.flatMap((tool) => tool.mods.map((mod) => mod.name)));
  for (const mod of tools.flatMap((tool) => tool.mods)) {
    for (const path of mod.scripts) {
      readText(path).split(/\r?\n/).forEach((line, index) => {
        for (const [asset, owner] of line.matchAll(/["'`](mods\/([a-z0-9-]+)\/[A-Za-z0-9._/-]+\.(?:svg|png|jpg|jpeg|webp))["'`]/g)) {
          if (!ownMods.has(owner) && !shipped.paths.has(asset.slice(1, -1))) report.error(`${repoPath(path)}:${index + 1}`, `shows ${asset.slice(1, -1)}, which this app version does not ship`);
        }
      });
    }
  }
}

// ==================== Names: mods and keys that are now Herdr's own ====================

function checkNames(tools, shipped, report) {
  for (const mod of tools.flatMap((tool) => tool.mods)) {
    const where = `${mod.tool}/mods/${mod.name}`;
    if (shipped.mods.has(mod.name)) report.error(where, `Herdr ships a mod of the same name: installing the tool would replace it`);
    const manifest = readJson(join(mod.folder, "mod.json")).value ?? {};
    for (const [field, name] of [["tool.replaces", manifest.tool?.replaces], ["cloned_from.name", manifest.cloned_from?.name]]) {
      if (name && !shipped.mods.has(name)) report.error(`${where}/mod.json`, `${field} is ${name}, a mod this app version does not ship`);
    }
  }
}

function checkDefaultKeys(tools, shipped, report) {
  const defaults = new Map();
  for (const keys of shipped.keys) {
    for (const bindings of Object.values(keys)) {
      for (const [key, command] of Object.entries(bindings ?? {})) defaults.set(normalizeKey(key), command);
    }
  }
  for (const binding of collectBindings(tools)) {
    if (defaults.has(binding.key)) report.error(`${binding.tool}/keys.json`, `${binding.key} is a Herdr default (${defaults.get(binding.key)}): the tool would take it away`);
  }
}

// ==================== Install steps: what the README tells a person to change ====================

// The mods a tool's README tells the reader to find in a layout (`"mod": "<name>"`), other than the tool's own.
function modsNamedInReadme(tool) {
  const path = join(tool.folder, "README.md");
  if (!existsSync(path)) return [];
  const own = new Set(tool.mods.map((mod) => mod.name));
  return [...new Set([...readText(path).matchAll(/"mod":\s*"([a-z0-9-]+)"/g)].map((match) => match[1]))].filter((name) => !own.has(name));
}

function checkInstallSteps(tools, shipped, report) {
  const main = shipped.layouts.find((layout) => layout.path === "layouts/main.json");
  if (!main) return report.error("defaults/layouts/main.json", "is not shipped at this version: the install steps cannot be checked");
  for (const tool of tools) {
    for (const name of modsNamedInReadme(tool)) {
      if (!new RegExp(`"mod":\\s*"${name}"`).test(main.text)) {
        report.warn(`${tool.name}/README.md`, `tells the reader to change "mod": "${name}" in a copy of the main layout, but this app version's main layout has no such block: the install step does not fit a new install`);
      }
    }
  }
}

// ==================== Finish: print, write the report, set the exit code ====================

function finish(report, target) {
  report.print();
  const reportPath = argument("--report");
  if (reportPath) {
    const heading = `## Herdr app ${target.version}\n\nThe tools are verified against ${target.locked}. Source: herdrdev/herdr-app@${target.commit.slice(0, 7)}.\n\n`;
    writeFileSync(reportPath, heading + report.toMarkdown());
  }
  const failed = report.failed() || (hasFlag("--strict") && report.count("warn") > 0);
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(`compat: ${error.stack ?? error}`);
  process.exit(2);
});
