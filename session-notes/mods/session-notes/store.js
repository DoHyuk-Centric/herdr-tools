// The note files of Session Notes: one JSON file per terminal (its pane) in
// the app folder's `session-notes/`, as
// { pane, space, tab, title, updated, text }. Nothing here leaves
// this computer.

import { readdir, unlink } from "fs/promises";
import { appHome, readTextFile, writeTextFile } from "herdr";

// ==================== Store: the note files in the app folder ====================

// With the separator the app folder's own path uses, so it reads right on screen.
const separator = () => (appHome().includes("\\") ? "\\" : "/");
export const notesFolder = () => `${appHome()}${separator()}session-notes`;
// A pane's name among the note files. A remote pane's id has a "machine/"
// prefix: keep the file name to safe characters.
export const noteKey = (pane) => pane.replace(/[^A-Za-z0-9._-]/g, "_");
const notePath = (pane) => `${notesFolder()}${separator()}${noteKey(pane)}.json`;

// A note file's content, or null when there is no file or it isn't a note.
function parseNote(raw) {
  try {
    const note = JSON.parse(raw);
    return typeof note?.pane === "string" && typeof note?.text === "string" ? note : null;
  } catch {
    return null;
  }
}

// The pane's note file as it is now: its text (null when absent) and the note in it.
export async function readNote(pane) {
  const raw = await readTextFile(notePath(pane));
  return { raw, note: parseNote(raw) };
}

// Writes the note and returns the file's new text. The write is refused when
// the file changed since `expected` was read: then it is read again and
// written once more, so the latest edit wins.
async function writeNote(note, expected) {
  const raw = JSON.stringify(note, null, 2) + "\n";
  try {
    await writeTextFile(notePath(note.pane), raw, expected);
  } catch {
    await writeTextFile(notePath(note.pane), raw, await readTextFile(notePath(note.pane)));
  }
  return raw;
}

export async function deleteNote(pane) {
  if ((await readTextFile(notePath(pane))) !== null) await unlink(notePath(pane));
}

// A note with nothing in it is no note: its file goes. Returns the file's new
// text, null when it is gone.
export async function storeNote(note, expected) {
  if (note.text.trim()) return writeNote(note, expected);
  await deleteNote(note.pane);
  return null;
}

// The note files' names. No folder yet means no notes.
async function listNoteFiles() {
  try {
    return (await readdir(notesFolder())).filter((name) => name.endsWith(".json"));
  } catch {
    return [];
  }
}

// The keys (noteKey) of the panes that have a note, from the file names alone, sorted.
export async function listNoteKeys() {
  return (await listNoteFiles()).map((name) => name.slice(0, -".json".length)).sort();
}

// Every saved note, the one changed last first.
export async function listNotes() {
  const raws = await Promise.all((await listNoteFiles()).map((name) => readTextFile(`${notesFolder()}${separator()}${name}`)));
  return raws.map(parseNote).filter(Boolean).sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0));
}
