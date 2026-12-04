// Packs every tool for a release: one zip per tool (its folder as it is in
// the repository, so the README's install steps apply unchanged), a list of
// checksums, and a manifest saying what the release was verified against.
//   node ci/release/package.mjs [--out dist] [--commit <sha>]
// The same commit always gives the same files, byte for byte.

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, findTools, filesUnder, isAppWritten, isSymlink, readBytes, repoPath } from "../lib/repo.mjs";
import { readLock, sha256 } from "../lib/herdr.mjs";
import { writeZip, readZip } from "../lib/zip.mjs";

function main() {
  const out = join(ROOT, argument("--out") ?? "dist");
  const packed = findTools().map(packTool);
  writeRelease(out, packed);
  console.log(`packed ${packed.length} tool(s) into ${repoPath(out)}/`);
}

function argument(flag) {
  const at = process.argv.indexOf(flag);
  return at < 0 ? undefined : process.argv[at + 1];
}

// ==================== Pack: one tool's folder into one archive ====================

// A text file with the line endings git stores (a Windows checkout may have CRLF on disk).
const TEXT = /\.(js|json|md|svg)$/;
const normalize = (path, bytes) => (TEXT.test(path) ? Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n")) : bytes);

// The paths git tracks, or null where there is no git to ask.
let trackedCache;
function trackedFiles() {
  if (trackedCache !== undefined) return trackedCache;
  try {
    const listed = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    trackedCache = new Set(listed.split("\0").filter(Boolean));
  } catch {
    trackedCache = null;
  }
  return trackedCache;
}

// The files of a tool that are its own: what git tracks, without what the app writes into mod folders.
function toolFiles(tool) {
  const tracked = trackedFiles();
  return filesUnder(tool.folder)
    .filter((path) => !isAppWritten(path.split(/[\\/]/).pop()) && !isSymlink(path))
    // A file left lying in the folder that git does not know is not part of the tool.
    .filter((path) => !tracked || tracked.has(repoPath(path)))
    .map((path) => ({ name: repoPath(path), bytes: normalize(path, readBytes(path)) }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

function packTool(tool) {
  const entries = toolFiles(tool);
  const archive = writeZip(entries);
  checkArchive(archive, entries);
  return {
    name: tool.name,
    file: `${tool.name}.zip`,
    archive,
    sha256: sha256(archive),
    mods: tool.mods.map((mod) => mod.name),
    files: Object.fromEntries(entries.map((entry) => [entry.name, sha256(entry.bytes)])),
  };
}

// Reads the archive back: what was written is what comes out.
function checkArchive(archive, entries) {
  const read = readZip(archive);
  const same = read.length === entries.length && read.every((entry, index) => entry.name === entries[index].name && entry.bytes.equals(entries[index].bytes));
  if (!same) throw new Error("the archive does not hold the files it was made from");
}

// ==================== Write: the archives, their checksums, the manifest ====================

function currentCommit() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

function writeRelease(out, packed) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const tool of packed) writeFileSync(join(out, tool.file), tool.archive);
  const lock = readLock();
  const manifest = {
    commit: argument("--commit") ?? currentCommit(),
    verified_against: { "herdr-app": lock.app.version, "herdr-core": lock.core.version },
    tools: packed.map(({ archive, ...tool }) => tool),
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(join(out, "release.json"), manifestBytes);
  const sums = [...packed.map((tool) => `${tool.sha256}  ${tool.file}`), `${sha256(manifestBytes)}  release.json`];
  writeFileSync(join(out, "SHA256SUMS"), sums.join("\n") + "\n");
}

main();
