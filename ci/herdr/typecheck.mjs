// Checks every mod's code against the installed Herdr app's own type files:
// a function the app no longer has, a renamed one, a call with the wrong
// number of arguments. Run ci/herdr/check.mjs first: `herdr-app check` writes
// the type files (gpui-kit.d.ts, jsconfig.json) into each mod folder.
//
// The mods are plain JavaScript without type notes, so the type checker also
// reports hundreds of "implicitly any" and colour-string findings that say
// nothing about whether a mod works. Only the kinds below fail the check.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { Report } from "../lib/report.mjs";
import { ROOT, findMods } from "../lib/repo.mjs";

// Findings that mean the code and the app's API disagree.
const CONTRACT = {
  TS2304: "a name that does not exist",
  TS2305: "an import the module does not export",
  TS2307: "a module that does not exist",
  TS2339: "a property that does not exist",
  TS2349: "a call of something that is not a function",
  TS2351: "`new` on something that cannot be constructed",
  TS2551: "a misspelt property",
  TS2552: "a misspelt name",
  TS2554: "a call with the wrong number of arguments",
  TS2555: "a call with too few arguments",
  TS2614: "an import the module does not export",
  TS2724: "an import under a name the module does not export",
};
// `catch (error) { error.message }`: the error's type is unknown to the checker, and fine at run time.
const HARMLESS = /on type 'unknown'\.$/;

const TSC = createRequire(import.meta.url).resolve("typescript/bin/tsc");

function main() {
  const report = new Report();
  const check = report.for("herdr-typecheck");
  for (const mod of findMods()) checkMod(mod, check);
  report.ran("herdr-typecheck");
  report.print();
  process.exit(report.failed() ? 1 : 0);
}

// ==================== Check: one mod against the app's type files ====================

// "path(line,col): error TS1234: message" -> { file, line, code, message }
function parseFinding(line) {
  const match = /^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/.exec(line);
  return match ? { file: match[1], line: match[2], code: match[3], message: match[4] } : null;
}

function checkMod(mod, report) {
  const where = `${mod.tool}/mods/${mod.name}`;
  const project = join(mod.folder, "jsconfig.json");
  if (!existsSync(project) || !existsSync(join(mod.folder, "gpui-kit.d.ts"))) {
    return report.error(where, "has no type files from the app: run `node ci/herdr/check.mjs` first");
  }
  const result = spawnSync(process.execPath, [TSC, "-p", project, "--pretty", "false"], { cwd: ROOT, encoding: "utf8" });
  if (result.error) return report.error(where, `the type checker did not run: ${result.error.message}`);
  const findings = result.stdout.split(/\r?\n/).map(parseFinding).filter(Boolean);
  // The checker ended badly and named no finding: it did not check anything.
  if (result.status !== 0 && !findings.length) return report.error(where, `the type checker failed: ${(result.stdout + result.stderr).trim().slice(0, 500)}`);
  // A problem with the project itself (no file and line) hides everything else.
  for (const line of result.stdout.split(/\r?\n/).filter((line) => /^error TS\d+/.test(line))) report.error(where, line);
  const broken = findings.filter((finding) => CONTRACT[finding.code] && !HARMLESS.test(finding.message));
  for (const finding of broken) reportFinding(finding, report);
  console.log(`${where}: ${broken.length} API finding(s), ${findings.length - broken.length} other type note(s) not counted`);
}

function reportFinding(finding, report) {
  const file = relative(ROOT, join(ROOT, finding.file)).split("\\").join("/");
  // The app's own type files are not ours to fix.
  if (file.endsWith(".d.ts")) return;
  report.error(`${file}:${finding.line}`, `${CONTRACT[finding.code]}: ${finding.message}`);
}

main();
