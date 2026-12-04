// Session Notes' file code (store.js), run under Node against a fake `herdr`
// module: what is written, what is deleted, and what happens when the file
// changed behind the dialog's back.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, afterEach, test } from "node:test";

register("./support/hooks.mjs", import.meta.url);
const store = await import("../../session-notes/mods/session-notes/store.js");

let home;
const notesDir = () => join(home, "session-notes");
const fileOf = (key) => join(notesDir(), `${key}.json`);
const note = (pane, text, updated = 1) => ({ pane, space: "space", tab: "tab", title: "shell", updated, text });

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "herdr-store-"));
  process.env.FAKE_HERDR_HOME = home;
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

test("a note is written as JSON in session-notes/<pane>.json", async () => {
  const raw = await store.storeNote(note("p1", "hello"), null);
  assert.equal(readFileSync(fileOf("p1"), "utf8"), raw);
  assert.deepEqual(JSON.parse(raw), note("p1", "hello"));
  assert.deepEqual((await store.readNote("p1")).note, note("p1", "hello"));
});

test("a pane id with characters a file name cannot hold is made safe", async () => {
  assert.equal(store.noteKey("vps/p1"), "vps_p1");
  assert.equal(store.noteKey("a b:c*d"), "a_b_c_d");
  await store.storeNote(note("vps/p1", "remote"), null);
  assert.deepEqual(readdirSync(notesDir()), ["vps_p1.json"]);
});

test("a pane id cannot name a file outside the notes folder", async () => {
  await store.storeNote(note("../../escape", "x"), null);
  assert.deepEqual(readdirSync(home), ["session-notes"]);
  assert.deepEqual(readdirSync(notesDir()), [".._.._escape.json"]);
});

test("a note with only whitespace has no file: saving it deletes the file", async () => {
  const raw = await store.storeNote(note("p1", "hello"), null);
  assert.equal(await store.storeNote(note("p1", "  \n\t "), raw), null);
  assert.equal(existsSync(fileOf("p1")), false);
});

test("emptying a note that was never saved is not an error", async () => {
  assert.equal(await store.storeNote(note("p1", ""), null), null);
});

test("a write refused because the file changed is tried once more, and the latest edit wins", async () => {
  await store.storeNote(note("p1", "first"), null);
  // The dialog still believes there is no file: its snapshot is stale.
  await store.storeNote(note("p1", "second"), null);
  assert.equal((await store.readNote("p1")).note.text, "second");
});

test("a file that is not a note reads as no note, and its text is still the snapshot", async () => {
  mkdirSync(notesDir(), { recursive: true });
  writeFileSync(fileOf("p1"), "not json");
  writeFileSync(fileOf("p2"), JSON.stringify({ pane: "p2" }));
  assert.deepEqual(await store.readNote("p1"), { raw: "not json", note: null });
  assert.equal((await store.readNote("p2")).note, null);
  assert.deepEqual(await store.readNote("p3"), { raw: null, note: null });
});

test("no folder yet means no notes", async () => {
  assert.deepEqual(await store.listNotes(), []);
  assert.deepEqual(await store.listNoteKeys(), []);
});

test("notes are listed newest first, and files that are not notes are left out", async () => {
  await store.storeNote(note("old", "a", 100), null);
  await store.storeNote(note("new", "b", 300), null);
  await store.storeNote(note("mid", "c", 200), null);
  writeFileSync(fileOf("broken"), "{");
  writeFileSync(join(notesDir(), "readme.txt"), "not a note");
  assert.deepEqual((await store.listNotes()).map((entry) => entry.pane), ["new", "mid", "old"]);
  assert.deepEqual(await store.listNoteKeys(), ["broken", "mid", "new", "old"]);
});

test("deleting a note removes its file, and deleting one that is gone is not an error", async () => {
  await store.storeNote(note("p1", "hello"), null);
  await store.deleteNote("p1");
  await store.deleteNote("p1");
  assert.equal(existsSync(fileOf("p1")), false);
});
