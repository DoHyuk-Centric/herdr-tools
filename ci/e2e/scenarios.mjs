// What a person does with the tools, step by step, in a real Herdr window.
// Each scenario is the "Done when" of a tool's RECIPE.md, as far as a script
// can see it: what the window reports, what is in the files, a picture of
// the result. They run in order and share the window: a later scenario starts
// where the one before left off.
//
// A scenario gets `t`: `t.app` (the window), `t.keys` (the keyboard),
// `t.expect(condition, what)`, and `t.state` for what later scenarios need.

import { createHash } from "node:crypto";
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { findTools } from "../lib/repo.mjs";
import { runApp } from "../lib/herdr.mjs";

const FIRST_NOTE = "Deploy waits on the migration - ask before merging [e2e-first-note]";
const SECOND_NOTE = "Second pane has its own note [e2e-second-note]";
const NOTED = "session-notes.noted";
// How long Tool List holds its lock after a switch (its SETTLE_MS, and some).
const SWITCH_SETTLES = 1500;

// ==================== Helpers: the note files and the home's contents ====================

const notesFolder = (app) => join(app.home, "session-notes");
const noteFiles = (app) => (existsSync(notesFolder(app)) ? readdirSync(notesFolder(app)).filter((name) => name.endsWith(".json")).sort() : []);
const readNote = (app, pane) => JSON.parse(readFileSync(join(notesFolder(app), `${pane}.json`), "utf8"));
const noteOf = (app, pane) => (noteFiles(app).includes(`${pane}.json`) ? readNote(app, pane) : null);

// Every file under a folder, except the folders named.
function filesUnder(folder, except = []) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (except.includes(path)) return [];
    return entry.isDirectory() ? filesUnder(path, except) : [path];
  });
}

// Whether a file holds the text. A socket or a file in use cannot be read, and cannot hold a note either.
function holdsText(path, text) {
  let file;
  try {
    // Opened once, then asked about: the file that is measured is the file that is read.
    file = openSync(path, "r");
    const about = fstatSync(file);
    return about.isFile() && about.size < 5_000_000 && readFileSync(file).includes(text);
  } catch {
    return false;
  } finally {
    if (file !== undefined) closeSync(file);
  }
}

// A folder's files and what each hashes to, to see whether anything in it changed.
function fingerprint(folder) {
  return JSON.stringify(filesUnder(folder).sort().map((path) => [path, createHash("sha256").update(readFileSync(path)).digest("hex")]));
}

const panesOf = (app) => app.ls().spaces.flatMap((space) => space.tabs.flatMap((tab) => tab.terminals.map((terminal) => terminal.pane)));
const hasOverlay = (app, name) => app.status().overlays.includes(name);

// Opens a mod's dialog the way its palette entry does. `mod.open` is a toggle, and after a
// layout was rewritten under an open dialog the app can take the first call for a close: a
// dialog that has not shown after a moment is asked for once more.
async function openDialog(app, name) {
  for (let attempt = 0; attempt < 2 && !hasOverlay(app, name); attempt++) {
    app.do("mod.open", { name });
    await app.waitFor(() => hasOverlay(app, name), `the ${name} dialog to open`, 4000).catch(() => null);
  }
  if (!hasOverlay(app, name)) throw new Error(`the ${name} dialog did not open`);
  // Its first screen loads from files: let it settle before the next step.
  await app.sleep(600);
}

async function closeDialog(app, name) {
  if (hasOverlay(app, name)) app.do("mod.open", { name });
  await app.waitFor(() => !hasOverlay(app, name), `the ${name} dialog to close`);
}

async function openNoteWithKeyboard(t) {
  t.keys.press("%n");
  await t.app.waitFor(() => hasOverlay(t.app, "session-notes"), "Alt+N to open the note dialog");
}

async function closeNoteWithKeyboard(t) {
  t.keys.press("{ESC}");
  await t.app.waitFor(() => !hasOverlay(t.app, "session-notes"), "Esc to close the note dialog");
}

// ==================== Install: every tool, the way its README says ====================

export const scenarios = [];
const scenario = (title, options, run) => scenarios.push({ title, needsKeyboard: false, ...options, run });

scenario("Installing every tool leaves the window without errors", { setup: true }, async (t) => {
  t.app.installTools();
  const replaced = await t.app.useToolsLayout();
  t.expect(replaced["agents-scope"] === 1, `the Agents block of the main layout was replaced once (was: ${replaced["agents-scope"]})`);
  t.expect(replaced["session-notes-pane"] >= 1, "the pane header of the main layout was replaced");
  await t.app.sleep(1500);
  t.expect(t.app.status().errors.length === 0, `the window reports no errors (${JSON.stringify(t.app.status().errors)})`);
  t.expect(t.app.errorFiles().length === 0, `no .error file was written (${t.app.errorFiles().join("; ")})`);
  for (const mod of findTools().flatMap((tool) => tool.mods)) {
    const result = runApp(["check", join(t.app.home, "mods", mod.name)], t.app.env, 120_000);
    t.expect(result.status === 0, `herdr-app check passes for the installed ${mod.name} (${(result.stdout + result.stderr).trim().split("\n").pop()})`);
  }
});

scenario("A space with a terminal opens under the tools' layout", { setup: true }, async (t) => {
  t.app.do("space.new", { name: "e2e", folder: t.app.folder });
  t.state.firstPane = await t.app.waitFor(() => t.app.status().focused_pane, "the new terminal to take the keyboard");
  t.expect(t.app.status().layout === "e2e", "the tools' layout is the one shown");
  t.expect(t.app.status().errors.length === 0, `the window reports no errors (${JSON.stringify(t.app.status().errors)})`);
});

// ==================== Session Notes: a note per terminal ====================

scenario("Session Notes: the palette command opens an empty note and writes nothing", {}, async (t) => {
  await openDialog(t.app, "session-notes");
  await t.app.sleep(1200);
  t.expect(noteFiles(t.app).length === 0, "opening a note without typing creates no file");
  await closeDialog(t.app, "session-notes");
});

scenario("Session Notes: Alt+N opens the focused terminal's note, and typing saves it", { needsKeyboard: true }, async (t) => {
  await openNoteWithKeyboard(t);
  t.keys.type(FIRST_NOTE);
  const note = await t.app.waitFor(() => noteOf(t.app, t.state.firstPane), "the note file of the focused terminal");
  await t.app.waitFor(() => readNote(t.app, t.state.firstPane).text === FIRST_NOTE, "the whole text to be saved");
  t.expect(note.pane === t.state.firstPane, "the note names its terminal's pane");
  t.expect(readNote(t.app, t.state.firstPane).space === "e2e", "the note keeps the space's name");
  await t.app.waitFor(() => (t.app.shared()[NOTED] ?? []).includes(t.state.firstPane), "the header button to learn the terminal has a note");
  await closeNoteWithKeyboard(t);
});

scenario("Session Notes: the note's text stays in its own file", { needsKeyboard: true }, async (t) => {
  // Shared state is saved in the background: give it time to reach the disk.
  await t.app.sleep(1500);
  const elsewhere = filesUnder(t.app.folder, [notesFolder(t.app)]).filter((path) => holdsText(path, "[e2e-first-note]"));
  t.expect(elsewhere.length === 0, `the note's text is in no file outside session-notes/ (found in: ${elsewhere.join(", ")})`);
  t.expect(!JSON.stringify(t.app.shared()).includes("e2e-first-note"), "shared state carries pane ids only, never a note's text");
});

scenario("Session Notes: each pane of a split has its own note", { needsKeyboard: true }, async (t) => {
  t.app.do("pane.split", { direction: "right" });
  t.state.secondPane = await t.app.waitFor(() => panesOf(t.app).find((pane) => pane !== t.state.firstPane), "the second pane");
  t.app.do("pane.focus", { pane: t.state.secondPane });
  await t.app.waitFor(() => t.app.status().focused_pane === t.state.secondPane, "the second pane to take the keyboard");
  await openNoteWithKeyboard(t);
  t.keys.type(SECOND_NOTE);
  await t.app.waitFor(() => noteOf(t.app, t.state.secondPane)?.text === SECOND_NOTE, "the second pane's note");
  t.expect(readNote(t.app, t.state.firstPane).text === FIRST_NOTE, "the first pane's note is unchanged");
  await t.app.waitFor(() => [t.state.firstPane, t.state.secondPane].every((pane) => (t.app.shared()[NOTED] ?? []).includes(pane)), "both header buttons to be lit");
  await closeNoteWithKeyboard(t);
});

scenario("Session Notes: closing a terminal keeps its note", { needsKeyboard: true }, async (t) => {
  t.app.do("pane.close", { pane: t.state.secondPane });
  await t.app.waitFor(() => !panesOf(t.app).includes(t.state.secondPane), "the second pane to close");
  await t.app.sleep(800);
  t.expect(noteOf(t.app, t.state.secondPane)?.text === SECOND_NOTE, "the closed terminal's note is still on disk, for All notes");
});

scenario("Session Notes: notes are there again after the app restarts", { needsKeyboard: true }, async (t) => {
  await t.app.restart();
  await t.app.waitFor(() => panesOf(t.app).includes(t.state.firstPane), "the terminal to be back after the restart");
  t.keys = t.newKeyboard();
  t.expect(readNote(t.app, t.state.firstPane).text === FIRST_NOTE, "the note file survived the restart");
  t.app.do("pane.focus", { pane: t.state.firstPane });
  await t.app.waitFor(() => t.app.status().focused_pane === t.state.firstPane, "the terminal to take the keyboard");
  await openNoteWithKeyboard(t);
  await t.app.sleep(1200);
  t.expect(readNote(t.app, t.state.firstPane).text === FIRST_NOTE, "opening the note again does not change it");
  await closeNoteWithKeyboard(t);
});

scenario("Session Notes: emptying a note removes its file and dims its button", { needsKeyboard: true }, async (t) => {
  await openNoteWithKeyboard(t);
  t.keys.press("^a{DEL}");
  await t.app.waitFor(() => !noteOf(t.app, t.state.firstPane), "the emptied note's file to be removed");
  await t.app.waitFor(() => !(t.app.shared()[NOTED] ?? []).includes(t.state.firstPane), "the header button to be dimmed");
  await closeNoteWithKeyboard(t);
});

// ==================== Agents Scope: this space or all spaces ====================

scenario("Agents Scope: the command switches between this space and all spaces", {}, async (t) => {
  const before = t.app.shared()["agents-scope.scope"] ?? "space";
  const other = before === "space" ? "all" : "space";
  t.app.do("agents-scope.toggle-scope");
  await t.app.waitFor(() => t.app.shared()["agents-scope.scope"] === other, `the scope to become "${other}"`);
  t.app.do("agents-scope.toggle-scope");
  await t.app.waitFor(() => (t.app.shared()["agents-scope.scope"] ?? "space") === before, `the scope to go back to "${before}"`);
});

scenario("Agents Scope: Alt+A switches the scope", { needsKeyboard: true }, async (t) => {
  const before = t.app.shared()["agents-scope.scope"] ?? "space";
  t.keys.press("%a");
  await t.app.waitFor(() => (t.app.shared()["agents-scope.scope"] ?? "space") !== before, "Alt+A to switch the scope");
  t.keys.press("%a");
  await t.app.waitFor(() => (t.app.shared()["agents-scope.scope"] ?? "space") === before, "Alt+A to switch it back");
});

// ==================== Tool List and Default Shell: dialogs that open and change nothing ====================

scenario("Tool List: the dialog opens and closes", {}, async (t) => {
  await openDialog(t.app, "tool-list");
  await t.app.sleep(1200);
  t.expect(t.app.status().errors.length === 0, `the window reports no errors (${JSON.stringify(t.app.status().errors)})`);
  t.shot("tool-list");
  await closeDialog(t.app, "tool-list");
});

scenario("Tool List: a block tool's switch gives the layout its shipped block back, and takes it again", {}, async (t) => {
  const layoutText = () => readFileSync(join(t.app.home, "layouts", "e2e.json"), "utf8");
  const uses = (mod) => new RegExp(`"mod":\\s*"${mod}"`).test(layoutText());
  t.expect(uses("agents-scope"), "the layout starts with Agents Scope on");
  await openDialog(t.app, "tool-list");
  await t.app.sleep(800);
  t.app.do("tool-list.toggle-agents-scope");
  await t.app.waitFor(() => !uses("agents-scope") && uses("agents"), "the switch to put the shipped Agents block back");
  await t.app.sleep(1200);
  t.expect(t.app.status().errors.length === 0, `the window reports no errors with the tool off (${JSON.stringify(t.app.status().errors)})`);
  t.app.do("tool-list.toggle-agents-scope");
  await t.app.waitFor(() => uses("agents-scope"), "the switch to put Agents Scope back");
  await t.app.sleep(1200);
  t.expect(t.app.status().errors.length === 0, `the window reports no errors with the tool on again (${JSON.stringify(t.app.status().errors)})`);
  await closeDialog(t.app, "tool-list");
});

scenario("Tool List: a dialog tool's switch takes its palette entry away, and gives it back", {}, async (t) => {
  const manifest = () => JSON.parse(readFileSync(join(t.app.home, "mods", "session-notes", "mod.json"), "utf8"));
  await openDialog(t.app, "tool-list");
  await t.app.sleep(800);
  t.app.do("tool-list.toggle-session-notes");
  await t.app.waitFor(() => manifest().tool.off === true && !manifest().palette, "the switch to turn Session Notes off");
  // A press while the switch before it is still landing is dropped, by design: wait it out.
  await t.app.sleep(SWITCH_SETTLES);
  t.app.do("tool-list.toggle-session-notes");
  await t.app.waitFor(() => !manifest().tool.off && manifest().palette?.length === 1, "the switch to turn Session Notes on again");
  await closeDialog(t.app, "tool-list");
  t.expect(t.app.status().errors.length === 0, `the window reports no errors (${JSON.stringify(t.app.status().errors)})`);
});

scenario("Default Shell: opening the dialog changes no setting", {}, async (t) => {
  const before = fingerprint(t.app.env.XDG_CONFIG_HOME);
  await openDialog(t.app, "default-shell");
  // It looks for the computer's shells by running a program: give that time to finish.
  await t.app.sleep(4000);
  t.expect(t.app.status().errors.length === 0, `the window reports no errors (${JSON.stringify(t.app.status().errors)})`);
  t.shot("default-shell");
  await closeDialog(t.app, "default-shell");
  t.expect(fingerprint(t.app.env.XDG_CONFIG_HOME) === before, "herdr-core's settings are as they were: nothing is written until a shell is picked");
});

// ==================== Remove: the tools gone, the window as it was ====================

scenario("Removing every tool leaves a working window", {}, async (t) => {
  // As the READMEs say: back to a layout without the tools, then delete their folders.
  await t.app.closeOverlays();
  t.app.do("layout.switch", { name: "main" });
  await t.app.waitFor(() => t.app.status().layout === "main", "the main layout to show");
  for (const mod of findTools().flatMap((tool) => tool.mods)) rmSync(join(t.app.home, "mods", mod.name), { recursive: true, force: true });
  rmSync(join(t.app.home, "layouts", "e2e.json"), { force: true });
  await t.app.sleep(1500);
  t.expect(t.app.status().errors.length === 0, `the window reports no errors (${JSON.stringify(t.app.status().errors)})`);
  t.expect(t.app.errorFiles().length === 0, `no .error file was written (${t.app.errorFiles().join("; ")})`);
  t.expect(panesOf(t.app).includes(t.state.firstPane), "the terminal is still there");
});
