// Every check that needs nothing but the repository's own files:
//   node ci/verify.mjs                        run them all
//   node ci/verify.mjs --only structure,keys  run some
//   node ci/verify.mjs --write-capabilities   rewrite ci/capabilities.json from the code
// The checks that need the Herdr app are in ci/herdr/.

import { Report } from "./lib/report.mjs";
import * as structure from "./static/structure.mjs";
import * as keys from "./static/keys.mjs";
import * as capabilities from "./static/capabilities.mjs";
import * as hygiene from "./static/hygiene.mjs";

const CHECKS = [structure, keys, capabilities, hygiene];

function main() {
  if (process.argv.includes("--write-capabilities")) return capabilities.writePolicy();
  const report = runChecks(chosenChecks());
  report.print();
  process.exit(report.failed() ? 1 : 0);
}

// ==================== Choose: the checks named on the command line ====================

function chosenChecks() {
  const flag = process.argv.indexOf("--only");
  if (flag < 0) return CHECKS;
  const names = (process.argv[flag + 1] ?? "").split(",");
  const unknown = names.filter((name) => !CHECKS.some((check) => check.name === name));
  if (unknown.length) {
    console.error(`unknown check: ${unknown.join(", ")} (there are: ${CHECKS.map((check) => check.name).join(", ")})`);
    process.exit(2);
  }
  return CHECKS.filter((check) => names.includes(check.name));
}

// ==================== Run: each check into one report ====================

// A check that throws has not passed: its error is a finding like any other.
function runChecks(checks) {
  const report = new Report();
  for (const check of checks) {
    try {
      check.check(report.for(check.name));
    } catch (error) {
      report.for(check.name).error("ci", `the check itself failed: ${error.stack ?? error}`);
    }
    report.ran(check.name);
  }
  return report;
}

main();
