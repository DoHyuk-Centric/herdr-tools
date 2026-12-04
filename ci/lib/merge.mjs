// A three-way merge with git, away from the repository: do the changes an
// original gained since a copy was made fit into the copy?

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const unixLines = (text) => text.replace(/\r\n/g, "\n");

// Merges base -> theirs into ours. Returns the number of places where both changed
// the same lines (0: it merges cleanly), or -1 when git could not try.
export function countMergeConflicts(ours, base, theirs) {
  const scratch = mkdtempSync(join(tmpdir(), "herdr-merge-"));
  try {
    for (const [name, text] of Object.entries({ ours, base, theirs })) writeFileSync(join(scratch, name), unixLines(text));
    const result = spawnSync("git", ["merge-file", "-p", "ours", "base", "theirs"], { cwd: scratch, encoding: "utf8" });
    return result.error || result.status === null || result.status > 127 ? -1 : result.status;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
