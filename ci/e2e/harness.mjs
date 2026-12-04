// A Herdr window for the end-to-end run: started with a home and a core of
// its own (nothing of the person's own Herdr is read or changed), driven
// through the app's command line, and stopped with its terminals when the run
// ends.

import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { herdrApp, herdrCore, isolatedEnv, runApp } from "../lib/herdr.mjs";
import { ROOT, filesUnder, findTools, isAppWritten, readJson } from "../lib/repo.mjs";

const START_TIMEOUT = 90_000;
const STEP_TIMEOUT = 15_000;
const POLL = 200;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export class Herdr {
  constructor(folder, out) {
    this.folder = folder;
    this.out = out;
    this.env = isolatedEnv(folder, `herdr-tools-e2e-${process.pid}`);
    this.home = this.env.HERDR_APP_HOME;
    this.process = null;
  }

  // ==================== Start: the window, and the tools installed in it ====================

  async start() {
    mkdirSync(this.out, { recursive: true });
    this.skipWelcome();
    await this.openWindow();
    await this.closeOverlays();
  }

  // A new home opens on the welcome dialog, which is in the way of everything else.
  // The app remembers in shared state that it was skipped.
  skipWelcome() {
    const path = join(this.home, "shared.json");
    try {
      // "wx": only if the file is not there yet (after a restart it holds the run's state).
      writeFileSync(path, JSON.stringify({ "frame.welcomed": "skipped" }) + "\n", { flag: "wx" });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }

  async openWindow() {
    const log = openSync(join(this.out, "herdr-app.log"), "a");
    this.startError = null;
    this.process = spawn(herdrApp(), [], { env: this.env, stdio: ["ignore", log, log], windowsHide: false });
    this.process.on("error", (error) => (this.startError = error));
    await this.waitFor(() => this.startError || this.process.exitCode !== null || this.tryStatus(), "the Herdr window to answer", START_TIMEOUT);
    if (this.startError) throw new Error(`herdr-app did not start: ${this.startError.message}`);
    if (this.process.exitCode !== null) throw new Error(`herdr-app exited at once with code ${this.process.exitCode}: see herdr-app.log`);
  }

  async closeWindow() {
    if (!this.process || this.process.exitCode !== null) return;
    this.process.kill();
    await Promise.race([new Promise((done) => this.process.once("exit", done)), sleep(5000)]);
  }

  // Closes the window and opens it again on the same home. The core keeps the terminals meanwhile.
  async restart() {
    await this.closeWindow();
    await this.openWindow();
    await this.closeOverlays();
  }

  // Copies every tool's mods into the home and merges its keys, as a tool's README has a person do.
  installTools() {
    for (const tool of findTools()) {
      for (const mod of tool.mods) cpSync(mod.folder, join(this.home, "mods", mod.name), { recursive: true });
      if (tool.keysPath) this.mergeKeys(readJson(tool.keysPath).value);
    }
  }

  mergeKeys(keys) {
    const path = join(this.home, "keys.json");
    const mine = JSON.parse(readFileSync(path, "utf8"));
    for (const [section, bindings] of Object.entries(keys)) mine[section] = { ...mine[section], ...bindings };
    writeFileSync(path, JSON.stringify(mine, null, 2) + "\n");
  }

  // A copy of the main layout with the tools' block mods where the shipped ones were:
  // the Agents list becomes agents-scope, the pane header becomes session-notes-pane.
  async useToolsLayout(name = "e2e") {
    this.do("layout.clone", { name: "main", as: name });
    const path = join(this.home, "layouts", `${name}.json`);
    await this.waitFor(() => existsSync(path), "the copied layout", STEP_TIMEOUT);
    const layout = JSON.parse(readFileSync(path, "utf8"));
    const replaced = replaceLayoutMods(layout);
    writeFileSync(path, JSON.stringify(layout, null, 2) + "\n");
    await this.waitFor(() => this.status().layout === name, "the copied layout to show", STEP_TIMEOUT);
    return replaced;
  }

  // ==================== Drive: commands, and what the window reports ====================

  // Runs an app command. Returns what it printed, parsed; throws on an error.
  do(command, args = {}) {
    const result = runApp(["do", command, JSON.stringify(args)], this.env);
    const text = result.stdout.trim();
    let value = null;
    try {
      value = text ? JSON.parse(text) : null;
    } catch {
      value = text;
    }
    if (result.status !== 0 || value?.error) throw new Error(`herdr-app do ${command} ${JSON.stringify(args)} failed: ${text || result.stderr.trim()}`);
    return value;
  }

  json(args) {
    const result = runApp(args, this.env);
    if (result.status !== 0) throw new Error(`herdr-app ${args.join(" ")} failed: ${result.stderr.trim() || result.stdout.trim()}`);
    return JSON.parse(result.stdout);
  }

  status() {
    return this.json(["status"]);
  }

  tryStatus() {
    const result = runApp(["status"], this.env);
    return result.status === 0;
  }

  ls() {
    return this.json(["ls"]);
  }

  // Shared state as the app last saved it (it saves in the background).
  shared() {
    const path = join(this.home, "shared.json");
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return {};
    }
  }

  // The `<name>.error` files the app writes beside a file it could not apply.
  errorFiles() {
    const found = [];
    for (const folder of [this.home, join(this.home, "layouts")]) {
      if (!existsSync(folder)) continue;
      for (const name of readdirSync(folder).filter((name) => name.endsWith(".error"))) found.push(`${name}: ${readFileSync(join(folder, name), "utf8").trim()}`);
    }
    return found;
  }

  // Saves the window as a picture in the output folder; a failed shot is not a failed scenario.
  shot(name) {
    const path = join(this.out, `${name}.png`);
    const result = runApp(["shot", path], this.env);
    return result.status === 0 ? path : null;
  }

  // What the app has printed so far.
  readLog() {
    const path = join(this.out, "herdr-app.log");
    return existsSync(path) ? readFileSync(path, "utf8") : "";
  }

  async closeOverlays() {
    for (let i = 0; i < 5 && this.status().overlays.length; i++) {
      const top = this.status().overlays.at(-1);
      this.do("overlay.close", { id: top });
      await sleep(POLL);
    }
  }

  // ==================== Wait: for the window to get somewhere ====================

  // Polls until `probe` returns something truthy, and returns it. A probe that throws is "not yet".
  async waitFor(probe, what, timeout = STEP_TIMEOUT) {
    const deadline = Date.now() + timeout;
    let lastError = null;
    while (Date.now() < deadline) {
      try {
        const value = await probe();
        if (value) return value;
      } catch (error) {
        lastError = error;
      }
      await sleep(POLL);
    }
    throw new Error(`timed out after ${timeout / 1000}s waiting for ${what}${lastError ? ` (${lastError.message})` : ""}`);
  }

  sleep(ms) {
    return sleep(ms);
  }

  // ==================== Stop: the window, its terminals, its files ====================

  async stop({ keepFiles = false } = {}) {
    await this.closeWindow();
    // The core of this run only: HC_SESSION in the environment names it.
    spawnSync(herdrCore(), ["server", "stop"], { env: this.env, encoding: "utf8", timeout: 30_000 });
    if (!keepFiles) rmSync(this.folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

// ==================== Layout: the tools' block mods in place of the shipped ones ====================

// Which shipped block each tool mod stands in for, in the layouts of every app version so far.
const isAgentsBlock = (content) => content?.mod === "agents" || (content?.mod === "sheet-side" && content?.props?.part === "agents");
const isPaneHeader = (content) => content?.mod === "pane" || content?.mod === "sheet-pane";

// Walks a layout and swaps the blocks in place. Returns what it swapped, by tool mod.
export function replaceLayoutMods(node, replaced = { "agents-scope": 0, "session-notes-pane": 0 }) {
  if (!node || typeof node !== "object") return replaced;
  if (isAgentsBlock(node.content)) {
    node.content = { mod: "agents-scope" };
    replaced["agents-scope"]++;
  }
  if (isPaneHeader(node.header?.content)) {
    node.header.content = { mod: "session-notes-pane" };
    replaced["session-notes-pane"]++;
  }
  for (const value of Object.values(node)) replaceLayoutMods(value, replaced);
  return replaced;
}

// ==================== Repository: this checkout, served as Tool List's download source ====================

// Tool List downloads tools.json and the tools' files from a web address. For
// the scenarios that address is this computer, serving the checkout that is
// under test: what gets installed is the code of this pull request, and the
// run does not depend on what is published. Resolves { url, close }.

// Only the pages Tool List asks for are served, read before the server starts:
// the tool list, and each file of each tool's mods. Nothing a request says names a file.
function repositoryPages() {
  const pages = new Map([["/tools.json", readFileSync(join(ROOT, "tools.json"))]]);
  for (const tool of findTools()) {
    for (const mod of tool.mods) {
      for (const path of filesUnder(mod.folder)) {
        const name = path.slice(mod.folder.length + 1).split("\\").join("/");
        if (!isAppWritten(name.split("/").pop())) pages.set(`/${tool.name}/mods/${mod.name}/${name}`, readFileSync(path));
      }
    }
  }
  return pages;
}

export function serveRepository() {
  const pages = repositoryPages();
  const server = createServer((request, response) => {
    const text = request.method === "GET" ? pages.get(request.url) : undefined;
    if (text === undefined) return response.writeHead(404).end();
    response.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end(text);
  });
  return new Promise((done, failed) => {
    server.once("error", failed);
    server.listen(0, "127.0.0.1", () => done({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }));
  });
}
