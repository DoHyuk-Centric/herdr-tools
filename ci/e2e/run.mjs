// Runs the user scenarios (ci/e2e/scenarios.mjs) in a real Herdr window that
// has a home and a core of its own:
//   node ci/e2e/run.mjs                  every scenario
//   node ci/e2e/run.mjs --only "Agents"  those whose title contains the text
//   node ci/e2e/run.mjs --keep           leave the run's folder for a look afterwards
// Pictures of the window, the app's log and a report go to ci/e2e/out/.
// The window opens on this screen. The scenarios that type are skipped on a
// person's computer unless E2E_KEYBOARD=on (see keyboard.mjs for why).

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Herdr } from "./harness.mjs";
import { Keyboard, NoKeyboard, keyboardRequired } from "./keyboard.mjs";
import { scenarios } from "./scenarios.mjs";
import { ROOT } from "../lib/repo.mjs";
import { installedVersion } from "../lib/herdr.mjs";
import { escapeCell, plain, writeSummary } from "../lib/report.mjs";

const OUT = join(ROOT, "ci", "e2e", "out");

async function main() {
  const chosen = chooseScenarios();
  const app = prepareWindow();
  let results = [];
  try {
    await app.start();
    results = await runScenarios(app, chosen);
  } catch (error) {
    results.push({ title: "Starting the Herdr window", status: "failed", notes: [String(error.stack ?? error)] });
  } finally {
    await app.stop({ keepFiles: process.argv.includes("--keep") });
  }
  report(results);
}

// ==================== Prepare: the scenarios to run, and the window ====================

function chooseScenarios() {
  const at = process.argv.indexOf("--only");
  const wanted = at < 0 ? null : (process.argv[at + 1] ?? "").toLowerCase();
  // The scenarios that set the window up run whatever was asked for: the others start from them.
  const chosen = wanted ? scenarios.filter((scenario) => scenario.setup || scenario.title.toLowerCase().includes(wanted)) : scenarios;
  if (!chosen.some((scenario) => !scenario.setup)) {
    console.error(`no scenario's title contains "${wanted}"`);
    process.exit(2);
  }
  return chosen;
}

function prepareWindow() {
  rmSync(OUT, { recursive: true, force: true });
  const folder = mkdtempSync(join(tmpdir(), "herdr-e2e-"));
  console.log(`herdr-app ${installedVersion() ?? "(not found)"}; run folder ${folder}`);
  return new Herdr(folder, OUT);
}

// ==================== Run: each scenario, with what it needs ====================

class Failed extends Error {}

// A scenario's title as a file name.
const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

// What a scenario works with. Expectations that do not hold are collected, so one run shows them all.
function makeContext(app, state, index) {
  const failures = [];
  const t = {
    app,
    state,
    failures,
    keys: new Keyboard(app.process.pid),
    newKeyboard: () => new Keyboard(app.process.pid),
    expect: (condition, what) => (condition ? null : failures.push(`expected: ${what}`)),
    shot: (name) => app.shot(`${String(index + 1).padStart(2, "0")}-${name}`),
  };
  return t;
}

// The window as the next scenario expects it: no dialog left open by a scenario that stopped half way.
async function tidyWindow(app) {
  try {
    await app.closeOverlays();
  } catch {
    // A window that no longer answers fails the next scenario by itself.
  }
}

async function runScenario(app, scenario, state, index) {
  const t = makeContext(app, state, index);
  const result = { title: scenario.title, status: "passed", notes: [] };
  if (scenario.needsKeyboard && !t.keys.available()) return skipped(result, t.keys.whyNot());
  try {
    await scenario.run(t);
    if (t.failures.length) throw new Failed(t.failures.join("\n"));
    t.shot(slug(scenario.title));
  } catch (error) {
    if (error instanceof NoKeyboard && !keyboardRequired()) return skipped(result, error.message);
    result.status = "failed";
    result.notes.push(...t.failures, ...(error instanceof Failed ? [] : [String(error.message ?? error)]));
    result.shot = t.shot("failed");
    await tidyWindow(app);
  }
  return result;
}

function skipped(result, why) {
  if (keyboardRequired()) return { ...result, status: "failed", notes: [`needs the keyboard, and ${why}`] };
  return { ...result, status: "skipped", notes: [why] };
}

async function runScenarios(app, chosen) {
  const state = {};
  const results = [];
  for (const [index, scenario] of chosen.entries()) {
    results.push(announce(await runScenario(app, scenario, state, index)));
  }
  results.push(announce(checkAppLog(app)));
  app.shot("final");
  return results;
}

// One line per scenario as it ends, with its notes under it; on GitHub a failure is also an annotation.
function announce(result) {
  console.log(`${result.status.toUpperCase().padEnd(7)} ${result.title}`);
  for (const note of result.notes) console.log(`        ${plain(note)}`);
  if (result.status === "failed" && process.env.GITHUB_ACTIONS === "true") console.log(`::error title=User scenario failed::${plain(result.title)}`);
  return result;
}

// A crash inside the app that no scenario happened to notice.
function checkAppLog(app) {
  const result = { title: "The app's log holds no crash", status: "passed", notes: [] };
  const lines = app.readLog().split(/\r?\n/).filter((line) => /panicked at|\bERROR\b|fatal/i.test(line));
  if (lines.length) Object.assign(result, { status: "failed", notes: lines.slice(0, 10) });
  return result;
}

// ==================== Report: what passed, what failed, what was skipped ====================

const MARK = { passed: "✅", failed: "❌", skipped: "⏭️" };

function toMarkdown(results) {
  const rows = results.map((result) => `| ${MARK[result.status]} ${result.status} | ${result.title} | ${result.notes.map((note) => escapeCell(plain(note))).join("<br>")} |`);
  return ["## User scenarios", "", "| Result | Scenario | Notes |", "|---|---|---|", ...rows, ""].join("\n");
}

function report(results) {
  const count = (status) => results.filter((result) => result.status === status).length;
  const markdown = toMarkdown(results);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.md"), markdown);
  writeSummary(markdown);
  console.log(`\n${count("passed")} passed, ${count("failed")} failed, ${count("skipped")} skipped. Pictures and log: ci/e2e/out/`);
  if (count("skipped")) console.log("Skipped scenarios were NOT verified. To run them here: E2E_KEYBOARD=on node ci/e2e/run.mjs");
  process.exit(count("failed") ? 1 : 0);
}

main();
