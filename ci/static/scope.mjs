// One tool, one pull request (CONTRIBUTING.md): a pull request into dev that
// changes more than one tool folder is asked to be split. A release pull
// request (dev into main) carries whatever dev has, and is let through.
//   BASE_SHA=<commit> BASE_REF=dev node ci/static/scope.mjs

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, findTools } from "../lib/repo.mjs";

function main() {
  const base = process.env.BASE_SHA;
  if (!base) return console.log("scope: no BASE_SHA, nothing to compare with");
  const files = changedFiles(base);
  const touched = touchedTools(files);
  console.log(`scope: this pull request changes ${touched.length ? touched.join(", ") : "no tool"}`);
  warnAboutGuardedFiles(files);
  if (touched.length <= 1) return;
  if (process.env.BASE_REF === "main") return console.log("scope: a release into main may carry several tools");
  console.log(`::error title=One tool per pull request::This pull request changes ${touched.length} tools (${touched.join(", ")}). Open one pull request for each.`);
  process.exit(1);
}

// ==================== Warn: a change to the checks themselves ====================

// A pull request runs the checks as it has them: one that edits a check can make it pass.
// That cannot be refused here (the edit could be to this file), so it is made loud for the reviewer.
const GUARDED = [
  [(file) => file === "ci/capabilities.json", "changes what a mod is allowed to reach (ci/capabilities.json)"],
  [(file) => file === "ci/herdr.lock.json", "changes the Herdr version the tools are verified against (ci/herdr.lock.json)"],
  [(file) => file.startsWith(".github/"), "changes the workflows or repository settings under .github/"],
  [(file) => file.startsWith("ci/") && !["ci/capabilities.json", "ci/herdr.lock.json"].includes(file), "changes the checks under ci/"],
];

function warnAboutGuardedFiles(files) {
  for (const [matches, what] of GUARDED) {
    if (files.some(matches)) console.log(`::warning title=Review with care::This pull request ${what}. Read that part of the diff before trusting a green run.`);
  }
}

// ==================== Read: what the pull request changes ====================

function changedFiles(base) {
  if (!/^[0-9a-f]{7,64}$/.test(base)) throw new Error("BASE_SHA is not a commit id");
  return execFileSync("git", ["diff", "--name-only", "-z", base, "HEAD"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
}

// The tool folders the changed files are in: tools that exist now, and ones the change removes.
function touchedTools(files) {
  const tools = new Set(findTools().map((tool) => tool.name));
  const folders = new Set(files.filter((file) => file.includes("/")).map((file) => file.split("/")[0]));
  const isTool = (folder) => tools.has(folder) || files.some((file) => file.startsWith(`${folder}/mods/`)) || existsSync(join(ROOT, folder, "mods"));
  return [...folders].filter(isTool).sort();
}

main();
