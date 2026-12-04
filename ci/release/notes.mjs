// Writes a release's notes from what was packed (dist/release.json) and from
// git: which tools changed since the release before, and how to check a
// download. Tells the workflow whether there is anything to release at all.
//   node ci/release/notes.mjs --out dist/NOTES.md

import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readJson } from "../lib/repo.mjs";

function main() {
  const { value: manifest, error } = readJson(join(ROOT, "dist", "release.json"));
  if (error) throw new Error(`dist/release.json cannot be read (run ci/release/package.mjs first): ${error}`);
  const previous = previousRelease();
  const tools = manifest.tools.map((tool) => ({ ...tool, changes: changesSince(previous, tool.name) }));
  const changed = !previous || tools.some((tool) => tool.changes.length);
  writeFileSync(outPath(), toMarkdown(manifest, tools, previous));
  tellWorkflow({ changed, previous: previous ?? "" });
  console.log(changed ? `tools changed since ${previous ?? "the beginning"}: a release is due` : `no tool changed since ${previous}: nothing to release`);
}

function outPath() {
  const at = process.argv.indexOf("--out");
  return join(ROOT, at < 0 ? "dist/NOTES.md" : process.argv[at + 1]);
}

// ==================== Read: the release before, and what changed since ====================

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

// The newest release tag reachable from this commit, or null for the first release.
function previousRelease() {
  try {
    return git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*", "HEAD");
  } catch {
    return null;
  }
}

// The subjects of the commits that touched a tool's folder since the release before.
function changesSince(previous, tool) {
  const range = previous ? [`${previous}..HEAD`] : ["HEAD"];
  return git("log", "--no-merges", "--format=%s", ...range, "--", `${tool}/`).split("\n").filter(Boolean);
}

// ==================== Write: the notes, and the answer for the workflow ====================

// A commit subject is someone's text: shown as text, never as Markdown or a mention.
const plain = (text) => text.replace(/[`<>@|]/g, " ").slice(0, 120);

function toMarkdown(manifest, tools, previous) {
  const verified = manifest.verified_against;
  const rows = tools.map((tool) => `| ${tool.name} | \`${tool.file}\` | ${tool.changes.length ? "changed" : "unchanged"} | \`${tool.sha256}\` |`);
  const changes = tools.filter((tool) => tool.changes.length).flatMap((tool) => [`### ${tool.name}`, "", ...tool.changes.map((subject) => `- ${plain(subject)}`), ""]);
  return [
    `Verified against Herdr app ${verified["herdr-app"]} and herdr-core ${verified["herdr-core"]}: static checks, \`herdr-app check\`, the app's types and the user scenarios.`,
    "",
    "| Tool | File | Since " + (previous ?? "the start") + " | sha256 |",
    "|---|---|---|---|",
    ...rows,
    "",
    ...changes,
    "### Install",
    "",
    "Download a tool's zip, unpack it and follow the README in it. Each zip holds the tool's folder exactly as it is in the repository at this commit.",
    "",
    "### Check a download",
    "",
    "```sh",
    "sha256sum -c SHA256SUMS --ignore-missing",
    `gh attestation verify <tool>.zip --repo ${process.env.GITHUB_REPOSITORY ?? "<owner>/<repo>"}`,
    "```",
    "",
  ].join("\n");
}

function tellWorkflow(outputs) {
  if (!process.env.GITHUB_OUTPUT) return;
  appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(outputs).map(([name, value]) => `${name}=${value}`).join("\n") + "\n");
}

main();
