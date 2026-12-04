// What the checks found: one list of findings, printed for a person and, on
// GitHub Actions, as annotations on the files and a job summary.

import { appendFileSync } from "node:fs";

const ON_GITHUB = process.env.GITHUB_ACTIONS === "true";

export class Report {
  constructor() {
    this.findings = [];
    this.passed = [];
  }

  // ==================== Collect: findings of one check ====================

  // The functions a check reports through, bound to the check's name.
  for(check) {
    const add = (level) => (where, message) => this.findings.push({ level, check, where, message });
    return { error: add("error"), warn: add("warn") };
  }

  ran(check) {
    this.passed.push(check);
  }

  count(level) {
    return this.findings.filter((finding) => finding.level === level).length;
  }

  failed() {
    return this.count("error") > 0;
  }

  // ==================== Print: for the terminal and for GitHub ====================

  print() {
    for (const finding of this.findings) printFinding(finding);
    const failedChecks = new Set(this.findings.filter((finding) => finding.level === "error").map((finding) => finding.check));
    for (const check of this.passed) console.log(`${failedChecks.has(check) ? "FAIL" : "ok  "}  ${check}`);
    console.log(`\n${this.count("error")} error(s), ${this.count("warn")} warning(s)`);
    if (ON_GITHUB) writeSummary(this.toMarkdown());
  }

  toMarkdown() {
    if (!this.findings.length) return "All checks passed.\n";
    const rows = this.findings.map((finding) => `| ${finding.level} | ${finding.check} | \`${finding.where}\` | ${escapeCell(finding.message)} |`);
    return ["| Level | Check | Where | What |", "|---|---|---|---|", ...rows, ""].join("\n");
  }
}

// Text for one cell of a Markdown table: a backslash or a bar would end or bend the cell.
export const escapeCell = (text) => text.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\n/g, " ");
// An annotation's text is one line: GitHub reads %0A as a line break.
const escapeAnnotation = (text) => text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
// A property (the file name comes from the pull request): a comma or colon would start another one.
const escapeProperty = (text) => escapeAnnotation(text).replace(/:/g, "%3A").replace(/,/g, "%2C");

// Text that came from the repository or from a program's output, safe to print in a job's log:
// one line, and with nothing GitHub would read as a workflow command ("::error ...", "::add-mask::").
export const plain = (text) => String(text).replace(/\r?\n/g, " / ").replace(/::/g, ": :").replace(/##\[/g, "# #[");

function printFinding({ level, check, where, message }) {
  console.log(`${level.toUpperCase().padEnd(5)} [${check}] ${plain(where)}: ${plain(message)}`);
  if (!ON_GITHUB) return;
  const [file, line] = where.split(":");
  const at = /^\d+$/.test(line ?? "") ? `file=${escapeProperty(file)},line=${line}` : `file=${escapeProperty(file)}`;
  console.log(`::${level === "error" ? "error" : "warning"} ${at},title=${check}::${escapeAnnotation(message)}`);
}

export function writeSummary(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + "\n");
}
