// Loads every mod once in the installed Herdr app (`herdr-app check`), in a
// home of its own, and checks the app commands the tools name exist in it.
//   node ci/herdr/check.mjs                 the app must be the locked version
//   node ci/herdr/check.mjs --any-version   whatever app is installed (a newer one, to try it)
// A check runs the mod's own start-up code. On CI that is why this job runs
// after the static checks and holds no secrets.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Report } from "../lib/report.mjs";
import { findTools, readJson } from "../lib/repo.mjs";
import { readLock, isolatedEnv, runApp, installedVersion } from "../lib/herdr.mjs";
import { collectBindings } from "../static/keys.mjs";

function main() {
  const report = new Report();
  const tools = findTools();
  checkAppVersion(report.for("herdr-version"));
  report.ran("herdr-version");
  checkModsLoad(tools, report.for("herdr-check"));
  report.ran("herdr-check");
  checkCommandsExist(tools, report.for("herdr-commands"));
  report.ran("herdr-commands");
  report.print();
  process.exit(report.failed() ? 1 : 0);
}

// ==================== Version: the app under test ====================

function checkAppVersion(report) {
  const installed = installedVersion();
  if (!installed) return report.error("herdr-app", "is not installed or not on PATH (set HERDR_APP_BIN to its path)");
  const locked = readLock().app.version;
  console.log(`herdr-app ${installed} (locked: ${locked})`);
  if (installed !== locked && !process.argv.includes("--any-version")) {
    report.error("ci/herdr.lock.json", `the installed app is ${installed}, the tools are verified against ${locked}: install that one, or pass --any-version`);
  }
}

// ==================== Load: each mod once, in an empty home ====================

// The type files the app wrote on an earlier check belong to that app version: they are written anew.
function removeAppWrittenFiles(mod) {
  for (const file of ["gpui-kit.d.ts", "jsconfig.json"]) rmSync(join(mod.folder, file), { force: true });
}

function checkModsLoad(tools, report) {
  const scratch = mkdtempSync(join(tmpdir(), "herdr-check-"));
  const env = isolatedEnv(scratch, `herdr-tools-check-${process.pid}`);
  try {
    for (const mod of tools.flatMap((tool) => tool.mods)) checkModLoads(mod, env, report);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function checkModLoads(mod, env, report) {
  const where = `${mod.tool}/mods/${mod.name}`;
  removeAppWrittenFiles(mod);
  const result = runApp(["check", mod.folder], env, 120_000);
  const output = `${result.stdout}\n${result.stderr}`.trim();
  if (result.status !== 0) return report.error(where, `herdr-app check failed: ${output || `exit ${result.status}`}`);
  for (const line of output.split(/\r?\n/).filter((line) => /^\s*(WARN|ERROR)\b/.test(line))) report.warn(where, line.trim());
  console.log(`check passed: ${where}`);
}

// ==================== Commands: the app still has every command the tools name ====================

// The names of the commands this app has.
function appCommands(report) {
  const result = runApp(["commands"]);
  try {
    return new Set(JSON.parse(result.stdout).map((command) => command.name));
  } catch {
    report.error("herdr-app", `\`herdr-app commands\` did not list the commands: ${result.stderr.trim() || result.stdout.slice(0, 200)}`);
    return null;
  }
}

// A command of a tool's own mod (`<mod>.<name>`) is the mod's, not the app's.
const isModCommand = (command, tools) => tools.some((tool) => tool.mods.some((mod) => command.startsWith(`${mod.name}.`)));

function checkCommandsExist(tools, report) {
  const commands = appCommands(report);
  if (!commands) return;
  const policy = readJson(join(import.meta.dirname, "..", "capabilities.json")).value?.mods ?? {};
  const named = [
    ...Object.entries(policy).flatMap(([mod, entry]) => (entry.commands ?? []).map((command) => ({ where: `ci/capabilities.json (${mod})`, command }))),
    ...collectBindings(tools).map((binding) => ({ where: `${binding.tool}/keys.json`, command: String(binding.command).split(":")[0] })),
    ...tools.flatMap((tool) => tool.mods.flatMap((mod) => (readJson(join(mod.folder, "mod.json")).value?.palette ?? []).map((entry) => ({ where: `${tool.name}/mods/${mod.name}/mod.json`, command: entry.command })))),
  ];
  for (const { where, command } of named) {
    if (!commands.has(command) && !isModCommand(command, tools)) report.error(where, `names the app command ${command}, which this Herdr app does not have`);
  }
}

main();
