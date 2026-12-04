// Writes what trying a new Herdr app showed into an issue: one issue per app
// version, opened the first time and brought up to date after that. Run by
// herdr-watch.yml with the results in the environment and `gh` signed in.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LABEL = "herdr-upgrade";
// An issue's text has a size limit; the whole report stays in the run.
const REPORT_LIMIT = 40_000;

function main() {
  const results = readResults();
  const body = writeBody(results);
  const title = `Herdr app ${results.version}, core ${results.core}: do the tools still work?`;
  ensureLabel();
  const existing = findIssue(title);
  if (!existing) openIssue(title, body);
  else if (existing.state === "OPEN") updateIssue(existing.number, body);
  // Closed by a person: this version has been dealt with, and is not brought up again.
  else console.log(`issue #${existing.number} for this version is closed: left as it is`);
}

// ==================== Read: the results of the run ====================

// Only a plain version and plain outcomes are taken from the environment: they end up in a title.
function readResults() {
  const version = process.env.VERSION ?? "";
  const locked = process.env.LOCKED ?? "";
  const core = process.env.CORE ?? "";
  const lockedCore = process.env.LOCKED_CORE ?? "";
  if (![version, locked, core, lockedCore].every((value) => /^\d+\.\d+\.\d+$/.test(value))) throw new Error("VERSION, LOCKED, CORE and LOCKED_CORE must be versions");
  const outcome = (name) => (["success", "failure", "skipped", "cancelled"].includes(process.env[name]) ? process.env[name] : "not run");
  return {
    version,
    locked,
    core,
    lockedCore,
    compat: process.env.COMPAT === "clean" ? "success" : process.env.COMPAT === "findings" ? "failure" : "not run",
    install: outcome("INSTALL"),
    check: outcome("CHECK"),
    typecheck: outcome("TYPECHECK"),
    e2e: outcome("E2E"),
    runUrl: /^https:\/\/[A-Za-z0-9./_-]+$/.test(process.env.RUN_URL ?? "") ? process.env.RUN_URL : "",
    report: existsSync("compat.md") ? readFileSync("compat.md", "utf8").slice(0, REPORT_LIMIT) : "The comparison with the app's source did not produce a report.",
  };
}

// ==================== Write: the issue's text ====================

const MARK = { success: "passed", failure: "FAILED", skipped: "skipped", cancelled: "cancelled", "not run": "not run" };

function writeBody(results) {
  const steps = [
    ["Changes in the app's source (copied mods, API, keys, install steps)", results.compat],
    ["Installing the app", results.install],
    ["`herdr-app check`, every mod", results.check],
    ["The tools' code against the app's types", results.typecheck],
    ["User scenarios in a real window", results.e2e],
  ];
  const allPassed = steps.every(([, outcome]) => outcome === "success");
  return [
    `Herdr app **${results.version}** with herdr-core **${results.core}** is the latest. The tools are verified against app ${results.locked} and core ${results.lockedCore}.`,
    "",
    "| Step | Result |",
    "|---|---|",
    ...steps.map(([step, outcome]) => `| ${step} | ${MARK[outcome]} |`),
    "",
    allPassed
      ? `Everything passed. To move the tools to this version: \`node ci/herdr/lock.mjs --version ${results.version}\`, commit \`ci/herdr.lock.json\`, and open a pull request.`
      : "Something needs a look before the tools can be said to work on this version. The findings are below; the pictures and logs are in the run.",
    "",
    results.runUrl ? `Run: ${results.runUrl}` : "",
    "",
    results.report,
    "",
    "_Written by the Herdr watch workflow. It is brought up to date on every run until it is closed._",
  ].join("\n");
}

// ==================== Publish: the label, and the issue ====================

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8" }).trim();

function ensureLabel() {
  try {
    gh("label", "create", LABEL, "--description", "A new Herdr app version to check the tools against", "--color", "0e8a16", "--force");
  } catch (error) {
    console.log(`the label could not be made (${error.message.split("\n")[0]}); going on without it`);
  }
}

// The issue with exactly this title, open or closed ({ number, state }), or null.
function findIssue(title) {
  const issues = JSON.parse(gh("issue", "list", "--state", "all", "--search", `in:title "${title}"`, "--json", "number,title,state", "--limit", "50"));
  const matching = issues.filter((issue) => issue.title === title);
  return matching.find((issue) => issue.state === "OPEN") ?? matching[0] ?? null;
}

function bodyFile(body) {
  // A folder of this run's own: a file with a name others can guess in the shared temp folder is not safe.
  const path = join(mkdtempSync(join(tmpdir(), "herdr-issue-")), "body.md");
  writeFileSync(path, body);
  return path;
}

function openIssue(title, body) {
  const args = ["issue", "create", "--title", title, "--body-file", bodyFile(body)];
  try {
    console.log(gh(...args, "--label", LABEL));
  } catch {
    console.log(gh(...args));
  }
}

function updateIssue(number, body) {
  gh("issue", "edit", String(number), "--body-file", bodyFile(body));
  console.log(`issue #${number} brought up to date`);
}

main();
