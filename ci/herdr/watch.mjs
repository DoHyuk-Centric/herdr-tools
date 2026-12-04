// Is there a Herdr app or core newer than the ones the tools are verified
// against? Prints the answer and hands it to the workflow
// (newer, version, core, locked, locked_core).
//   node ci/herdr/watch.mjs [--version 0.1.21]   (an app version to treat as the latest)

import { appendFileSync } from "node:fs";
import { readLock, fetchManifest, compareVersions } from "../lib/herdr.mjs";

async function main() {
  const lock = readLock();
  const latest = { app: await latestAppVersion(), core: plainVersion((await fetchManifest("core")).version) };
  const newerApp = compareVersions(latest.app, lock.app.version) > 0;
  const newerCore = compareVersions(latest.core, lock.core.version) > 0;
  console.log(`Herdr app: latest ${latest.app}, verified against ${lock.app.version}${newerApp ? " (newer)" : ""}`);
  console.log(`herdr-core: latest ${latest.core}, verified against ${lock.core.version}${newerCore ? " (newer)" : ""}`);
  tellWorkflow({ newer: newerApp || newerCore, version: latest.app, core: latest.core, locked: lock.app.version, locked_core: lock.core.version });
}

// ==================== Read: the latest versions ====================

// A version comes from outside and ends up in titles and commands: only a plain version is taken.
function plainVersion(version) {
  if (!/^\d+\.\d+\.\d+$/.test(String(version))) throw new Error(`not a version: ${JSON.stringify(version)}`);
  return version;
}

async function latestAppVersion() {
  const at = process.argv.indexOf("--version");
  const asked = at < 0 ? "" : (process.argv[at + 1] ?? "");
  return plainVersion(asked || (await fetchManifest("app")).version);
}

// ==================== Tell: the workflow's later steps ====================

function tellWorkflow(outputs) {
  if (!process.env.GITHUB_OUTPUT) return;
  appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(outputs).map(([name, value]) => `${name}=${value}`).join("\n") + "\n");
}

main().catch((error) => {
  console.error(`watch: ${error.message}`);
  process.exit(1);
});
