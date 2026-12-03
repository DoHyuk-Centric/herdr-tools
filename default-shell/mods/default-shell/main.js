// Default shell: pick the shell new terminals start in, from the shells this
// computer has. Opened as a dialog (`mod.open default-shell`, or the palette's
// "Default shell: choose"). The choice is herdr-core's own setting: the
// top-level `shell = [...]` line of its config.toml, which the core reads again
// for every new terminal. Picking "Herdr default" removes that line. Every
// other line of the file is kept as it is.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, home, readTextFile, writeTextFile, theme, props, closeOverlay, checking } from "herdr";

const CHECK_ICON = "mods/workspace-chrome/check.svg";
const SPINNER_ICON = "mods/workspace-chrome/spinner.svg";
const SHELL_ICON = "icons/shell.svg";
const DETECT_TIMEOUT = 15000;

const onWindows = () => /^[a-z]:[\\/]/i.test(home());
const baseName = (path) => path.split(/[\\/]/).pop();
const sameArgv = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ==================== Detect: the shells this computer has ====================

// One PowerShell run that answers everything Windows-specific: where the core's
// config file is, and which of the shells people use are installed. Single
// quotes only, so it survives being passed as one argument. wsl.exe exists
// on Windows without any Linux installed, so WSL counts only with a distro.
const WINDOWS_DETECT_SCRIPT = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
$git = Get-Command git.exe
$bashPlaces = @()
if ($git) { $bashPlaces += Join-Path (Split-Path (Split-Path $git.Source)) 'bin\\bash.exe' }
$bashPlaces += Join-Path $env:ProgramFiles 'Git\\bin\\bash.exe'
$bashPlaces += Join-Path $env:LOCALAPPDATA 'Programs\\Git\\bin\\bash.exe'
$bash = $bashPlaces | Where-Object { Test-Path $_ } | Select-Object -First 1
$wsl = $false
if (Get-Command wsl.exe) {
  $distros = ((wsl.exe -l -q | Out-String) -replace '[\\x00\\s]', '')
  $wsl = ($LASTEXITCODE -eq 0) -and ($distros.Length -gt 0)
}
@{
  config = Join-Path $env:APPDATA 'herdr-core\\config.toml'
  pwsh = [bool](Get-Command pwsh.exe)
  bash = $bash
  wsl = $wsl
  nu = [bool](Get-Command nu.exe)
} | ConvertTo-Json -Compress
`;

// Line 1: the config file. Line 2: the login shell. Then every shell that
// /etc/shells lists and that exists, and nu and fish when they are on PATH.
const UNIX_DETECT_SCRIPT = `
printf '%s\\n' "\${XDG_CONFIG_HOME:-$HOME/.config}/herdr-core/config.toml" "\${SHELL:-}"
if [ -r /etc/shells ]; then while read -r s; do case "$s" in /*) [ -x "$s" ] && printf '%s\\n' "$s";; esac; done < /etc/shells; fi
for s in fish nu; do command -v "$s"; done
true
`;

async function detectWindowsShells() {
  const result = await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", WINDOWS_DETECT_SCRIPT], { timeout: DETECT_TIMEOUT });
  const found = JSON.parse(result.stdout.trim());
  // Herdr's own choice is PowerShell 7 when it is installed, else Windows
  // PowerShell. That one is the "Herdr default" row, so only the other is listed.
  const shells = [];
  if (found.pwsh) shells.push({ id: "powershell", name: "Windows PowerShell", detail: "powershell.exe", argv: ["powershell.exe"] });
  shells.push({ id: "cmd", name: "Command Prompt", detail: "cmd.exe", argv: ["cmd.exe"] });
  if (found.bash) shells.push({ id: "git-bash", name: "Git Bash", detail: found.bash, argv: [found.bash, "--login", "-i"] });
  if (found.wsl) shells.push({ id: "wsl", name: "WSL", detail: "wsl.exe", argv: ["wsl.exe"] });
  if (found.nu) shells.push({ id: "nu", name: "Nushell", detail: "nu.exe", argv: ["nu.exe"] });
  return { configPath: found.config, defaultDetail: found.pwsh ? "PowerShell 7" : "Windows PowerShell", shells };
}

async function detectUnixShells() {
  const result = await exec("sh", ["-c", UNIX_DETECT_SCRIPT], { timeout: DETECT_TIMEOUT });
  const [configPath, loginShell, ...paths] = result.stdout.split("\n").map((line) => line.trim()).filter((line, i) => i < 2 || line);
  // /etc/shells often lists one shell twice (/bin/zsh and /usr/bin/zsh): keep the first.
  const shells = [];
  for (const path of paths) {
    const name = baseName(path);
    if (shells.some((s) => s.name === name)) continue;
    shells.push({ id: name, name, detail: path, argv: [path] });
  }
  return { configPath, defaultDetail: loginShell ? `Your login shell (${baseName(loginShell)})` : "Your login shell", shells };
}

// ==================== Config: the `shell` line in herdr-core's config.toml ====================

// The lines of the top-level `shell = [...]` assignment (it must come before
// the first [table]), as { start, end, value }, or null when there is none.
function findShellSetting(lines) {
  const firstTable = lines.findIndex((line) => /^\s*\[/.test(line));
  const top = firstTable < 0 ? lines.length : firstTable;
  const start = lines.findIndex((line, i) => i < top && /^\s*shell\s*=/.test(line));
  if (start < 0) return null;
  // An array may run over several lines: take lines until it closes.
  let end = start + 1;
  while (!lines.slice(start, end).join("\n").includes("]") && end < lines.length) end++;
  const value = lines.slice(start, end).join("\n").replace(/^\s*shell\s*=\s*/, "");
  return { start, end, value };
}

// The argv the file sets, null when it sets none, or { unreadable } when the
// line is there in a form this mod doesn't read (single-quoted strings, comments).
function readShellSetting(text) {
  const setting = findShellSetting((text ?? "").split(/\r?\n/));
  if (!setting) return null;
  try {
    const argv = JSON.parse(setting.value);
    if (Array.isArray(argv) && argv.every((part) => typeof part === "string")) return argv;
  } catch {}
  return { unreadable: setting.value.trim() };
}

// The file's text with its `shell` line set to argv, or removed for null.
function withShellSetting(text, argv) {
  const lines = (text ?? "").split(/\r?\n/);
  const setting = findShellSetting(lines);
  // JSON strings are valid TOML basic strings, backslashes included.
  const line = argv ? [`shell = ${JSON.stringify(argv)}`] : [];
  if (setting) lines.splice(setting.start, setting.end - setting.start, ...line);
  else lines.unshift(...line);
  const body = lines.join("\n").replace(/\n+$/, "");
  return body ? body + "\n" : "";
}

// ==================== View: the dialog ====================

export default class DefaultShell extends View {
  init(_props, cx) {
    this.prepareState(cx);
    if (checking()) return;
    this.loadShells(cx);
  }

  // ---------- Prepare: empty state and the keyboard ----------

  prepareState(cx) {
    this.options = null; // null while detecting; then [{ id, name, detail, argv }]
    this.configPath = null;
    this.current = "default"; // id of the option the config file sets now
    this.cursor = 0;
    this.saving = null; // id being written
    this.message = null; // { text, error }
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  // ---------- Load: detected shells and what the config file sets now ----------

  loadShells(cx) {
    cx.spawn(async (cx) => {
      try {
        const detected = await (onWindows() ? detectWindowsShells() : detectUnixShells());
        this.configPath = detected.configPath;
        const setting = readShellSetting(await readTextFile(this.configPath));
        this.options = this.listOptions(detected, setting);
        this.current = this.optionFor(setting);
        this.cursor = Math.max(0, this.options.findIndex((o) => o.id === this.current));
      } catch (e) {
        this.options = [];
        this.message = { text: `Couldn't look for shells: ${e?.message ?? e}`, error: true };
      }
      cx.notify();
    });
  }

  // "Herdr default" first, then the detected shells, then the file's own
  // setting when it names something that wasn't detected.
  listOptions(detected, setting) {
    const options = [{ id: "default", name: "Herdr default", detail: detected.defaultDetail, argv: null }, ...detected.shells];
    if (Array.isArray(setting) && !options.some((o) => o.argv && sameArgv(o.argv, setting)))
      options.push({ id: "custom", name: "Custom", detail: setting.join(" "), argv: setting });
    else if (setting?.unreadable) options.push({ id: "custom", name: "Custom", detail: setting.unreadable, argv: null, fixed: true });
    return options;
  }

  optionFor(setting) {
    if (!setting) return "default";
    if (setting.unreadable) return "custom";
    return this.options.find((o) => o.argv && sameArgv(o.argv, setting))?.id ?? "custom";
  }

  // ---------- Save: write the chosen shell to the config file ----------

  choose(option, cx) {
    if (!option || this.saving || option.fixed || option.id === this.current) return;
    this.saving = option.id;
    this.message = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        // Read again right before writing: the write is refused if the file
        // changed in between, so someone else's edit is never overwritten.
        const before = await readTextFile(this.configPath);
        await writeTextFile(this.configPath, withShellSetting(before, option.argv), before);
        this.current = option.id;
        this.message = { text: `Saved. New terminals start in ${option.id === "default" ? "Herdr's default shell" : option.name}.`, error: false };
      } catch (e) {
        this.message = { text: `Couldn't save: ${e?.message ?? e}`, error: true };
      }
      this.saving = null;
      cx.notify();
    });
  }

  // ---------- Keys: arrows move, Enter picks, Esc closes ----------

  close() {
    closeOverlay(props()?.overlay);
  }

  key(e, cx) {
    const count = this.options?.length ?? 0;
    if (e.key === "escape") this.close();
    else if (e.key === "down" && count) this.cursor = (this.cursor + 1) % count;
    else if (e.key === "up" && count) this.cursor = (this.cursor - 1 + count) % count;
    else if (e.key === "enter" && count) this.choose(this.options[this.cursor], cx);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  // ---------- Draw: header, one row per shell, the status line ----------

  header(t) {
    return h_flex().items_center()
      .child(div().flex_1().text_size(15).font_semibold().child("Default shell"))
      .child(div().id("ds-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => this.close()).child("Esc"));
  }

  row(t, option, index) {
    const isCurrent = option.id === this.current;
    const mark = this.saving === option.id
      ? svg(SPINNER_ICON).size(13).text_color(t.working).spin(900)
      : isCurrent ? svg(CHECK_ICON).size(14).text_color(t.accent) : div().w(14);
    return h_flex().id(`ds-row-${option.id}`).h(44).px(10).gap(10).items_center().rounded(8)
      .when(index === this.cursor, (el) => el.bg(t.hover))
      .hover((s) => s.bg(t.hover))
      .when(!option.fixed, (el) => el.cursor_pointer())
      .on_click((_e, cx) => { this.cursor = index; this.choose(option, cx); cx.notify(); })
      .child(svg(SHELL_ICON).size(15).text_color(isCurrent ? t.foreground : t.muted))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(div().text_size(13).text_color(t.foreground).child(option.name))
        .child(div().truncate().text_size(11.5).text_color(t.dim).child(option.detail)))
      .child(mark);
  }

  status(t) {
    const text = this.message?.text ?? (this.configPath ? `Saved in ${this.configPath}` : "");
    return div().pt(12).px(10).text_size(11.5).line_height("17px").text_color(this.message?.error ? t.blocked : t.dim).child(text);
  }

  render() {
    const t = theme();
    const rows = this.options === null
      ? [div().px(10).py(8).text_size(12.5).text_color(t.dim).child("Looking for shells…")]
      : this.options.map((option, index) => this.row(t, option, index));
    return v_flex().id("default-shell").track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .w_full().min_h(0).p(18).bg(t.popover).text_color(t.foreground)
      .child(this.header(t))
      .child(div().pt(6).pb(12).text_size(12.8).line_height("19px").text_color(t.muted)
        .child("New terminals on this computer start in the shell you pick. Terminals that are already open keep theirs."))
      .child(v_flex().id("ds-list").max_h(360).min_h(0).flex_shrink(1).overflow_y_scroll().children(rows))
      .child(this.status(t));
  }
}
