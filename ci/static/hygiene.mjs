// What a reviewer cannot see by reading a diff: characters that hide or
// reorder code, pictures that carry scripts, files of a kind a mod has no use
// for, text too long to read, and secrets left in a file.

import { execFileSync } from "node:child_process";
import { statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { ROOT, findTools, filesUnder, isSymlink, isAppWritten, readText, repoPath } from "../lib/repo.mjs";

export const name = "hygiene";

// What a mod folder holds: scripts, its manifest, icons and pictures.
const MOD_FILE_KINDS = new Set([".js", ".json", ".svg", ".png", ".jpg", ".jpeg", ".webp"]);
// What a tool folder holds besides its mods.
const TOOL_FILE_KINDS = new Set([...MOD_FILE_KINDS, ".md"]);
const TEXT_KINDS = new Set([".js", ".mjs", ".json", ".svg", ".md", ".yml", ".yaml", ".txt", ".ps1", ".sh", ""]);
const SIZE_LIMITS = { ".js": 200_000, ".json": 100_000, ".svg": 50_000, ".md": 200_000 };
const PICTURE_LIMIT = 2_000_000;
const LONGEST_LINE = 1000;
const LONGEST_OPAQUE_TEXT = 200;

// Characters that change what the eye reads, as code point ranges: direction
// overrides and isolates, marks with no width, the soft hyphen, a byte order
// mark in the middle of a file. (Numbers, so this file holds none of them.)
const HIDDEN_RANGES = [[0x202a, 0x202e], [0x2066, 0x2069], [0x200b, 0x200f], [0x2060, 0x2060], [0xfeff, 0xfeff], [0x00ad, 0x00ad]];
// Control characters other than tab, line feed and carriage return.
const CONTROL_RANGES = [[0x00, 0x08], [0x0b, 0x0c], [0x0e, 0x1f], [0x7f, 0x7f]];
const inRanges = (ranges) => (text) => [...text].some((character) => ranges.some(([from, to]) => character.codePointAt(0) >= from && character.codePointAt(0) <= to));
const hasHiddenCharacter = inRanges(HIDDEN_RANGES);
const hasControlCharacter = inRanges(CONTROL_RANGES);
const BYTE_ORDER_MARK = String.fromCodePoint(0xfeff);
// What makes an SVG more than a picture.
const SVG_DANGERS = [
  [/<script/i, "a <script>"],
  [/<foreignObject/i, "a <foreignObject>"],
  [/<!ENTITY/i, "an entity declaration"],
  [/\son[a-z]+\s*=/i, "an event handler attribute"],
  [/(href|src)\s*=\s*["']\s*(?!#)[^"']/i, "a link to something outside the file"],
  [/javascript:/i, "a javascript: address"],
];
const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/\bgh[pousr]_[A-Za-z0-9]{36,}\b/, "a GitHub token"],
  [/\bgithub_pat_[A-Za-z0-9_]{60,}\b/, "a GitHub token"],
  [/\bAKIA[0-9A-Z]{16}\b/, "an AWS access key"],
  [/\bsk-[A-Za-z0-9_-]{32,}\b/, "an API key"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, "a Slack token"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, "a Google API key"],
];
const OPAQUE_TEXT = new RegExp(`["'\`][A-Za-z0-9+/=_-]{${LONGEST_OPAQUE_TEXT},}["'\`]`);

export function check(report) {
  for (const tool of findTools()) {
    for (const path of filesUnder(tool.folder)) checkToolFile(tool, path, report);
  }
  for (const path of trackedFiles()) checkTextFile(path, report);
}

// ==================== Tool files: their kind, their size, their pictures ====================

function checkToolFile(tool, path, report) {
  const where = repoPath(path);
  if (isAppWritten(path.split(/[\\/]/).pop())) return;
  if (isSymlink(path)) return report.error(where, "is a symbolic link: a tool folder holds real files only");
  const kind = extname(path).toLowerCase();
  const inMod = where.startsWith(`${tool.name}/mods/`);
  if (!(inMod ? MOD_FILE_KINDS : TOOL_FILE_KINDS).has(kind)) return report.error(where, `is a ${kind || "file with no extension"}: not a kind of file a ${inMod ? "mod" : "tool"} folder holds`);
  const limit = SIZE_LIMITS[kind] ?? PICTURE_LIMIT;
  if (statSync(path).size > limit) report.error(where, `is larger than ${limit} bytes`);
  if (kind === ".svg") checkSvg(path, where, report);
  if (kind === ".js") checkScriptIsReadable(path, where, report);
}

function checkSvg(path, where, report) {
  const text = readText(path);
  for (const [pattern, what] of SVG_DANGERS) {
    if (pattern.test(text)) report.error(where, `has ${what}: an icon is shapes only`);
  }
}

// A script a person can review: no line and no piece of text too long to read.
function checkScriptIsReadable(path, where, report) {
  readText(path).split(/\r?\n/).forEach((line, index) => {
    if (line.length > LONGEST_LINE) report.error(`${where}:${index + 1}`, `the line is ${line.length} characters long: minified or generated code cannot be reviewed`);
    if (OPAQUE_TEXT.test(line)) report.error(`${where}:${index + 1}`, "holds a long run of encoded text: a mod's code is readable as it stands");
  });
}

// ==================== Text files: hidden characters and secrets ====================

// The files git tracks or would add, so a file left out by .gitignore is not read.
function trackedFiles() {
  try {
    const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: ROOT, encoding: "utf8" });
    return listed.split("\0").filter(Boolean).map((file) => join(ROOT, file)).filter((path) => existsSync(path));
  } catch {
    return findTools().flatMap((tool) => filesUnder(tool.folder));
  }
}

const withoutByteOrderMark = (text) => (text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text);

function checkTextFile(path, report) {
  const where = repoPath(path);
  if (!TEXT_KINDS.has(extname(path).toLowerCase()) || isSymlink(path) || where.startsWith("ci/node_modules/")) return;
  // A byte order mark at the very start is an encoding mark, not a hidden character.
  withoutByteOrderMark(readText(path)).split(/\r?\n/).forEach((line, index) => {
    const at = `${where}:${index + 1}`;
    if (hasHiddenCharacter(line)) report.error(at, "holds an invisible or direction-changing character");
    if (hasControlCharacter(line)) report.error(at, "holds a control character");
    for (const [pattern, what] of SECRETS) {
      if (pattern.test(line)) report.error(at, `looks like it holds ${what}`);
    }
  });
}
