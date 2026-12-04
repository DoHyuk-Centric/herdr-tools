// Keys typed into the Herdr window, as a person would press them. The app's
// command line can run commands but cannot type into a mod, so the scenarios
// that need typing go through the system's keyboard. That exists on Windows
// only here.
//
// Typed keys go to whatever window is in front. The window is brought to the
// front and checked before every send, but a person who clicks elsewhere in
// that instant would get the keys (one of them is "select all, delete"). So on
// a person's computer typing is off unless asked for:
//
//   E2E_KEYBOARD=on         type; a scenario whose window cannot take the front is skipped
//   E2E_KEYBOARD=required   type; a scenario that cannot type fails the run (CI)
//   E2E_KEYBOARD=off        never type (the default outside CI)

import { spawnSync } from "node:child_process";
import { join } from "node:path";

const SCRIPT = join(import.meta.dirname, "keyboard.ps1");
const MODE = process.env.E2E_KEYBOARD || (process.env.CI === "true" ? "on" : "off");

export class NoKeyboard extends Error {}

// Characters SendKeys reads as commands, to type them as themselves.
const escapeText = (text) => text.replace(/[+^%~(){}[\]]/g, (character) => `{${character}}`);

export class Keyboard {
  constructor(processId) {
    this.processId = processId;
  }

  available() {
    return process.platform === "win32" && MODE !== "off";
  }

  whyNot() {
    if (process.platform !== "win32") return `typing is not available on ${process.platform}`;
    return "typing is off: set E2E_KEYBOARD=on and leave the keyboard and mouse alone during the run";
  }

  // Sends keys in SendKeys syntax ("%n" is Alt+N, "{ESC}", "^a"). Throws NoKeyboard when it cannot.
  press(keys) {
    if (!this.available()) throw new NoKeyboard(this.whyNot());
    const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", SCRIPT, "-ProcessId", String(this.processId), "-Keys", keys], { encoding: "utf8", timeout: 30_000 });
    if (result.status === 0) return;
    if (result.status === 3) throw new NoKeyboard("the Herdr window could not be brought to the front");
    if (result.status === 4) throw new NoKeyboard("the Herdr window was not found");
    throw new Error(`keyboard.ps1 failed (${result.status}): ${result.stderr || result.stdout}`);
  }

  type(text) {
    this.press(escapeText(text));
  }
}

// Whether a step that could not type fails the run.
export const keyboardRequired = () => MODE === "required";
