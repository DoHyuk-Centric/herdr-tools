// The small parts the checks, the release and the end-to-end run stand on.

import assert from "node:assert/strict";
import { test } from "node:test";
import { writeZip, readZip } from "../lib/zip.mjs";
import { countMergeConflicts } from "../lib/merge.mjs";
import { compareVersions } from "../lib/herdr.mjs";
import { normalizeKey } from "../static/keys.mjs";
import { replaceLayoutMods } from "../e2e/harness.mjs";

// ==================== zip ====================

const entries = [
  { name: "tool/README.md", bytes: Buffer.from("# Tool\n".repeat(50)) },
  { name: "tool/mods/tool/한글.svg", bytes: Buffer.from("<svg/>") },
  { name: "tool/empty.json", bytes: Buffer.alloc(0) },
];

test("zip: what is written comes back out", () => {
  const read = readZip(writeZip(entries));
  assert.deepEqual(read.map((entry) => entry.name), entries.map((entry) => entry.name));
  for (const [index, entry] of read.entries()) assert.ok(entry.bytes.equals(entries[index].bytes));
});

test("zip: the same files give the same bytes", () => {
  assert.ok(writeZip(entries).equals(writeZip(entries)));
});

test("zip: a path that would leave the folder it is unpacked in is refused", () => {
  for (const name of ["../outside.txt", "/absolute.txt", "tool/../../outside.txt", "tool\\file.txt"]) {
    assert.throws(() => writeZip([{ name, bytes: Buffer.from("x") }]), /not a path for an archive/);
  }
});

test("zip: a damaged archive is not read as a good one", () => {
  const archive = writeZip(entries);
  archive[30 + Buffer.byteLength(entries[0].name) + 3] ^= 0xff;
  assert.throws(() => readZip(archive));
});

// ==================== merge ====================

const lines = (...text) => text.join("\n") + "\n";

test("merge: changes in different places merge cleanly", () => {
  const base = lines("one", "two", "three", "four", "five", "six", "seven");
  const ours = lines("ONE", "two", "three", "four", "five", "six", "seven");
  const theirs = lines("one", "two", "three", "four", "five", "six", "SEVEN");
  assert.equal(countMergeConflicts(ours, base, theirs), 0);
});

test("merge: changes to the same line collide", () => {
  const base = lines("one", "two", "three");
  assert.equal(countMergeConflicts(lines("one", "OURS", "three"), base, lines("one", "THEIRS", "three")), 1);
});

test("merge: line endings alone are not a change", () => {
  const base = lines("one", "two", "three");
  assert.equal(countMergeConflicts(base.replace(/\n/g, "\r\n"), base, lines("one", "two", "THREE")), 0);
});

// ==================== keys and versions ====================

test("keys: the same key reads the same however it is written", () => {
  assert.equal(normalizeKey("Shift-Alt-N"), "alt-shift-n");
  assert.equal(normalizeKey("ctrl-shift-alt-f2"), "ctrl-alt-shift-f2");
  assert.equal(normalizeKey("ctrl--"), "ctrl--");
  assert.equal(normalizeKey("f2"), "f2");
});

test("versions: compared as numbers, not as text", () => {
  assert.ok(compareVersions("0.1.9", "0.1.10") < 0);
  assert.ok(compareVersions("0.2.0", "0.1.20") > 0);
  assert.equal(compareVersions("0.1.20", "0.1.20"), 0);
});

// ==================== layout ====================

test("layout: the tools' blocks replace the shipped ones in old and new main layouts", () => {
  const before019 = { children: [{ id: "agents", content: { mod: "agents" } }, { content: { tab: "active", pane: { header: { content: { mod: "pane" }, height: 30 } } } }] };
  const since019 = { children: [{ id: "spaces", content: { mod: "sheet-side", props: { part: "spaces" } } }, { id: "agents", content: { mod: "sheet-side", props: { part: "agents" } } }, { content: { pane: { header: { content: { mod: "sheet-pane" } } } } }] };
  for (const layout of [before019, since019]) {
    assert.deepEqual(replaceLayoutMods(layout), { "agents-scope": 1, "session-notes-pane": 1 });
    assert.match(JSON.stringify(layout), /"mod":"agents-scope"/);
    assert.match(JSON.stringify(layout), /"mod":"session-notes-pane"/);
  }
  assert.equal(since019.children[0].content.mod, "sheet-side");
});
