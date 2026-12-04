// Installs the Herdr app and core on a CI runner, the way Herdr's own
// installers lay them out, from the release files ci/herdr.lock.json names.
// Every download is checked against its sha256 before it is unpacked.
//   node ci/herdr/install.mjs            the locked versions
//   node ci/herdr/install.mjs --latest   the latest release (checked against its own manifest)
//   node ci/herdr/install.mjs --version 0.1.21   that app version, with the latest core
// It writes into the places a person's own Herdr lives in, so outside CI it
// refuses to run unless --dir names another folder.

import { spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { readLock, releaseTarget, fetchBytes, fetchManifest, sha256 } from "../lib/herdr.mjs";

const WINDOWS = process.platform === "win32";
const EXE = WINDOWS ? ".exe" : "";

async function main() {
  const places = choosePlaces();
  const releases = await chooseReleases();
  const scratch = mkdtempSync(join(tmpdir(), "herdr-install-"));
  try {
    installApp(await download(releases.app, scratch), scratch, places);
    installCore(await download(releases.core, scratch), scratch, places);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  announce(places, releases);
}

// ==================== Choose: where to install, and which releases ====================

const hasFlag = (flag) => process.argv.includes(flag);

function argument(flag) {
  const at = process.argv.indexOf(flag);
  return at < 0 ? undefined : process.argv[at + 1];
}

// Where Herdr's installers put the app and the core, or both under --dir.
function choosePlaces() {
  const dir = argument("--dir");
  if (dir) return { app: join(dir, "herdr-app"), core: join(dir, "herdr-core"), bin: [join(dir, "herdr-app"), join(dir, "herdr-core")] };
  if (process.env.CI !== "true") {
    console.error("install: this replaces the Herdr installed for this account. Outside CI, give --dir <folder>.");
    process.exit(2);
  }
  if (WINDOWS) {
    const programs = join(process.env.LOCALAPPDATA, "Programs");
    return { app: join(programs, "herdr-app"), core: join(programs, "herdr-core"), bin: [join(programs, "herdr-app"), join(programs, "herdr-core")] };
  }
  const bin = join(homedir(), ".local", "bin");
  return { app: join(homedir(), ".local", "share", "herdr-app"), core: bin, bin: [bin], link: join(bin, "herdr-app") };
}

// The release file of this machine for the app and the core: { version, url, sha256 }.
async function chooseReleases() {
  const target = releaseTarget();
  const version = argument("--version");
  if (version !== undefined && !/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a version: ${JSON.stringify(version)}`);
  // A version other than the locked one comes with the latest core, as a person updating would have.
  const lock = version || hasFlag("--latest") ? { app: await fetchManifest("app", version), core: await fetchManifest("core") } : readLock();
  const pick = (product) => {
    const file = lock[product].targets[target];
    if (!file) throw new Error(`${product} ${lock[product].version} has no release for ${target}`);
    return { product, version: lock[product].version, ...file };
  };
  return { app: pick("app"), core: pick("core") };
}

// ==================== Download: a release file, verified ====================

// Release files come from Herdr's release server and nowhere else, whatever a manifest says.
const RELEASE_URL = /^https:\/\/releases\.herdr\.dev\/(app|core)\/\d+\.\d+\.\d+\/[A-Za-z0-9._-]+\.(tar\.gz|zip)$/;

async function download(release, scratch) {
  if (!RELEASE_URL.test(release.url)) throw new Error(`not a Herdr release file: ${release.url}`);
  const bytes = await fetchBytes(release.url);
  if (!bytes) throw new Error(`${release.url} is not there`);
  const actual = sha256(bytes);
  if (actual !== release.sha256) throw new Error(`${release.url} hashes to ${actual}, not the expected ${release.sha256}`);
  const archive = join(scratch, release.url.split("/").pop());
  writeFileSync(archive, bytes);
  return archive;
}

// Unpacks a .tar.gz or .zip. On Windows the system's own tar reads both.
function unpack(archive, into) {
  mkdirSync(into, { recursive: true });
  const tar = WINDOWS ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
  const result = spawnSync(tar, ["-xf", archive, "-C", into], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`cannot unpack ${archive}: ${result.stderr || result.error?.message}`);
}

// ==================== Install: the app and the core, in their places ====================

function replaceFolder(from, to) {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

// The app archive holds one folder, herdr-app/, with the program in it.
function installApp(archive, scratch, places) {
  const unpacked = join(scratch, "app");
  unpack(archive, unpacked);
  replaceFolder(join(unpacked, "herdr-app"), places.app);
  if (!WINDOWS) chmodSync(join(places.app, "herdr-app"), 0o755);
  if (places.link) {
    mkdirSync(places.bin[0], { recursive: true });
    rmSync(places.link, { force: true });
    symlinkSync(join(places.app, "herdr-app"), places.link);
  }
}

// The core archive holds the program at its top (on Windows with conpty/ beside it). `hc` is the same program.
function installCore(archive, scratch, places) {
  const unpacked = join(scratch, "core");
  unpack(archive, unpacked);
  mkdirSync(places.core, { recursive: true });
  const core = join(places.core, `herdr-core${EXE}`);
  copyFileSync(join(unpacked, `herdr-core${EXE}`), core);
  if (existsSync(join(unpacked, "conpty"))) cpSync(join(unpacked, "conpty"), join(places.core, "conpty"), { recursive: true });
  const hc = join(places.core, `hc${EXE}`);
  rmSync(hc, { force: true });
  if (WINDOWS) copyFileSync(core, hc);
  else {
    chmodSync(core, 0o755);
    symlinkSync("herdr-core", hc);
  }
}

// ==================== Announce: what was installed, and the PATH for later steps ====================

function announce(places, releases) {
  if (process.env.GITHUB_PATH) appendFileSync(process.env.GITHUB_PATH, places.bin.join("\n") + "\n");
  console.log(`installed herdr-app ${releases.app.version} in ${places.app}`);
  console.log(`installed herdr-core ${releases.core.version} in ${places.core}`);
}

main().catch((error) => {
  console.error(`install: ${error.message}`);
  process.exit(1);
});
