// The part of the `herdr` module the tools' file code uses, on a folder of
// the test's own (FAKE_HERDR_HOME), with the real module's rule for writes:
// a write is refused when the file is not what the caller last saw.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";

export const appHome = () => process.env.FAKE_HERDR_HOME;

export async function readTextFile(path) {
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

export async function writeTextFile(path, text, expected) {
  const current = await readTextFile(path);
  if (current !== expected) throw new Error("the file changed since it was read");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return null;
}
