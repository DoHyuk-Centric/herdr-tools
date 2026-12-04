// The Herdr app as the checks use it: the version the repository is verified
// against (ci/herdr.lock.json), its release files, its source on GitHub, and a
// way to run it apart from the app of whoever runs the checks.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { ROOT, readJson } from "./repo.mjs";

export const LOCK_PATH = join(ROOT, "ci", "herdr.lock.json");
const CACHE = join(ROOT, "ci", ".cache");
const RELEASES = "https://releases.herdr.dev";
const SOURCE_REPO = "herdrdev/herdr-app";
const ATTEMPTS = 3;

// ==================== Lock: the Herdr version the tools are verified against ====================

export function readLock() {
  const { value, error } = readJson(LOCK_PATH);
  if (error) throw new Error(`ci/herdr.lock.json cannot be read: ${error}`);
  return value;
}

// The release target of this machine, as the manifests name it.
export function releaseTarget() {
  const os = { win32: "windows", linux: "linux", darwin: "macos" }[process.platform];
  const cpu = { x64: "x86_64", arm64: "aarch64" }[process.arch];
  if (!os || !cpu) throw new Error(`Herdr has no release for ${process.platform} ${process.arch}`);
  return `${os}-${cpu}`;
}

// Versions as numbers, to tell which of two is newer: negative, zero or positive.
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((version) => version.split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

// ==================== Download: with retries, and a checksum where one is known ====================

async function fetchOnce(url, headers) {
  const response = await fetch(url, { headers, redirect: "follow" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// The bytes at a URL, or null when there is nothing there. Other failures are tried again.
export async function fetchBytes(url, headers = {}) {
  let last;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      return await fetchOnce(url, headers);
    } catch (error) {
      last = error;
      await new Promise((done) => setTimeout(done, 1000 * attempt));
    }
  }
  throw last;
}

export async function fetchJson(url, headers) {
  const bytes = await fetchBytes(url, headers);
  if (!bytes) throw new Error(`${url} is not there`);
  return JSON.parse(bytes.toString("utf8"));
}

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

// A release manifest: of one version, or the latest.
export const fetchManifest = (product, version) => fetchJson(`${RELEASES}/${product}/${version ? `${version}/manifest.json` : "latest.json"}`);

// ==================== Source: the app's shipped files at one commit ====================

// GitHub allows few requests without a token; on Actions the job's own token is used.
const githubHeaders = () => (process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json" } : { accept: "application/vnd.github+json" });

// The commit a version's tag points at. A commit never changes; a tag can be moved.
export async function resolveCommit(version) {
  const commit = await fetchJson(`https://api.github.com/repos/${SOURCE_REPO}/commits/v${version}`, githubHeaders());
  return commit.sha;
}

function cached(path, load) {
  const file = join(CACHE, path);
  if (existsSync(file)) return Promise.resolve(readFileSync(file));
  return load().then((bytes) => {
    if (bytes) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    }
    return bytes;
  });
}

// A file of the app's `defaults/` folder (what it writes into a new home) at a commit, or null.
export async function shippedFile(commit, path) {
  const bytes = await cached(`source/${commit}/${path}`, () => fetchBytes(`https://raw.githubusercontent.com/${SOURCE_REPO}/${commit}/defaults/${path}`));
  return bytes ? bytes.toString("utf8") : null;
}

// Every path under `defaults/` at a commit.
export async function shippedPaths(commit) {
  const bytes = await cached(`source/${commit}.tree.json`, async () => {
    const tree = await fetchJson(`https://api.github.com/repos/${SOURCE_REPO}/git/trees/${commit}?recursive=1`, githubHeaders());
    if (tree.truncated) throw new Error("the source tree is too large to list in one request");
    return Buffer.from(JSON.stringify(tree.tree.filter((entry) => entry.type === "blob" && entry.path.startsWith("defaults/")).map((entry) => entry.path.slice("defaults/".length))));
  });
  return JSON.parse(bytes.toString("utf8"));
}

// ==================== Run: the app, apart from anyone's own ====================

export const herdrApp = () => process.env.HERDR_APP_BIN || "herdr-app";
export const herdrCore = () => process.env.HERDR_CORE_BIN || "hc";

// An environment in which the app and its core keep everything under one
// folder: their own home, their own core session, no usage reports. The app
// and terminals of the person running this are never touched.
export function isolatedEnv(folder, session) {
  for (const part of ["home", "config", "data", "state", "run"]) mkdirSync(join(folder, part), { recursive: true });
  return {
    ...process.env,
    HERDR_APP_HOME: join(folder, "home"),
    HC_SESSION: session,
    XDG_CONFIG_HOME: join(folder, "config"),
    XDG_DATA_HOME: join(folder, "data"),
    XDG_STATE_HOME: join(folder, "state"),
    XDG_RUNTIME_DIR: join(folder, "run"),
    HERDR_TELEMETRY: "0",
    DO_NOT_TRACK: "1",
  };
}

// Runs the app's command line once and returns { status, stdout, stderr }.
export function runApp(args, env = process.env, timeout = 60_000) {
  const result = spawnSync(herdrApp(), args, { env, encoding: "utf8", timeout, windowsHide: true });
  if (result.error) return { status: -1, stdout: "", stderr: String(result.error.message) };
  return { status: result.status ?? -1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

// The installed app's version, or null when there is no app.
export function installedVersion() {
  const result = runApp(["--version"]);
  return result.status === 0 ? result.stdout.trim().split(/\s+/).pop() : null;
}
