// Writes ci/herdr.lock.json: the Herdr app and core versions the repository is
// verified against, where their release files are and what they hash to, and
// the source commit of every app version the tools refer to.
//   node ci/herdr/lock.mjs                  lock the latest app and core
//   node ci/herdr/lock.mjs --version 0.1.20 lock that app version
// Run it after the tools are known to work on the new version, and commit the file.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { findMods, readJson, repoPath } from "../lib/repo.mjs";
import { LOCK_PATH, fetchManifest, resolveCommit } from "../lib/herdr.mjs";

async function main() {
  const app = await fetchManifest("app", argument("--version"));
  const core = await fetchManifest("core", argument("--core-version"));
  const sources = await resolveSources([app.version, ...clonedVersions()]);
  writeLock({ app: describeRelease(app), core: describeRelease(core), sources });
}

// ==================== Read: the command line and the tools' own versions ====================

function argument(flag) {
  const at = process.argv.indexOf(flag);
  return at < 0 ? undefined : process.argv[at + 1];
}

// The app versions the tools' mods were copied from.
function clonedVersions() {
  return findMods().map((mod) => readJson(join(mod.folder, "mod.json")).value?.cloned_from?.version).filter(Boolean);
}

// ==================== Resolve: releases and source commits ====================

function describeRelease(manifest) {
  return { version: manifest.version, targets: manifest.targets };
}

// version -> the commit its tag points at now, for each version once.
async function resolveSources(versions) {
  const sources = {};
  for (const version of [...new Set(versions)].sort()) sources[version] = await resolveCommit(version);
  return sources;
}

// ==================== Write: the lock file ====================

function writeLock(lock) {
  const about = [
    "The Herdr app and core the tools are verified against. CI installs exactly these files",
    "(checked against sha256). `sources` pins each app version the tools refer to to a commit of",
    "github.com/herdrdev/herdr-app. Rewrite with `node ci/herdr/lock.mjs`.",
  ];
  writeFileSync(LOCK_PATH, JSON.stringify({ "//": about, ...lock }, null, 2) + "\n");
  console.log(`wrote ${repoPath(LOCK_PATH)}: app ${lock.app.version}, core ${lock.core.version}`);
}

main().catch((error) => {
  console.error(`lock: ${error.message}`);
  process.exit(1);
});
