# Default Shell

A dialog that lists the shells installed on this computer and makes the one you click the shell new Herdr terminals start in. Herdr's settings have no such option; the dialog writes herdr-core's own setting for it.

![Default Shell](preview.png)

## What you see

- **Dialog**, 460px wide, as tall as its content, 18px padding, on `popover`.
- **Header**: "Default shell" in 15px semibold on the left, an "Esc" chip (11px `dim`, radius 5) on the right.
- **Intro** (12.8px `muted`, 19px line height): "New terminals on this computer start in the shell you pick. Terminals that are already open keep theirs."
- **List**, at most 360px tall, scrolling past that. One row per shell, 44px tall, 10px side padding, radius 8:
  - the shipped shell icon (`icons/shell.svg`, 15px, `muted`; `foreground` on the current shell),
  - the name in 13px `foreground` over a 11.5px `dim` detail line that truncates (the program or its path),
  - on the right a 14px check in `accent` on the current shell, or a 13px spinner in `working` while saving.
  - The row under the pointer and the keyboard row sit on `hover`.
- **Rows**: "Herdr default" first (detail: what Herdr picks: "PowerShell 7", "Windows PowerShell", or "Your login shell (zsh)"), then the detected shells, then "Custom" when the config file names a shell the list doesn't have.
- **Status line** (11.5px `dim`): "Saved in <config path>"; after a pick "Saved. New terminals start in <name>."; errors in `blocked`.
- While detecting: one line, "Looking for shells…".

## How it behaves

- Clicking a row, or Enter on the keyboard row, saves that shell at once. The dialog stays open and the check moves.
- "Herdr default" removes the setting.
- Up and Down move the keyboard row and wrap. Esc, or the Esc chip, closes.
- Clicking the current shell does nothing. A "Custom" row whose line can't be read (single-quoted TOML strings, a trailing comment) can't be clicked.
- The core reads its config for every new terminal: no restart, and open terminals keep their shell.
- Nothing here depends on agent status.

## Built from

- One mod, `default-shell`, `"place": "none"`, opened as a dialog: `"overlay": { "kind": "dialog", "width": 460 }`. A `palette` entry "Default shell: choose" runs `mod.open {name: "default-shell"}`.
- The setting: the top-level `shell = ["program", "arg", ...]` line in herdr-core's `config.toml`. Windows: `%APPDATA%\herdr-core\config.toml`. Elsewhere: `${XDG_CONFIG_HOME:-~/.config}/herdr-core/config.toml`.
- `herdr` functions: `exec`, `home`, `readTextFile`, `writeTextFile`, `theme`, `props`, `closeOverlay`, `checking`.
- Detection is one `exec` per open:
  - Windows (`home()` starts with a drive letter): `powershell.exe -NoProfile -NonInteractive -Command <script>` printing JSON `{config, pwsh, bash, wsl, nu}`. Git Bash is `bin\bash.exe` beside the folder of `git.exe`, else under `%ProgramFiles%\Git` or `%LOCALAPPDATA%\Programs\Git`.
  - Elsewhere: `sh -c <script>` printing the config path, `$SHELL`, the executable entries of `/etc/shells`, and `command -v fish nu`.
- What each row writes: Windows PowerShell `["powershell.exe"]` (listed only when `pwsh` exists, since otherwise it is the default), Command Prompt `["cmd.exe"]`, Git Bash `[<path>, "--login", "-i"]`, WSL `["wsl.exe"]`, Nushell `["nu.exe"]`; on Unix `[<path>]`, one row per shell name.
- Saving: read the file, replace or insert the `shell` line (or drop it), `writeTextFile(path, text, <what was just read>)`. The array is written with `JSON.stringify`, which is valid TOML.
- Icons: `icons/shell.svg` (shipped program icon), `mods/workspace-chrome/check.svg` and `spinner.svg`.

## Watch out

- On Windows the config is under `%APPDATA%`, not `~/.config`: a file in `~/.config/herdr-core` is ignored there.
- `wsl.exe` exists without any Linux installed, and `wsl.exe -l -q` exits 0 with no output then. Count WSL only when it prints a distro; its output is UTF-16, so strip NULs before testing for text.
- `bash` on a Windows PATH is usually WSL's launcher in System32, so Git Bash must be written as a full path.
- Set `[Console]::OutputEncoding` to UTF-8 in the PowerShell script, or a non-ASCII user folder comes back garbled.
- `shell` must stay above the first `[table]` header; a `shell` key inside a table is a different key and is left alone.
- `writeTextFile` creates the folder and the file (`expected: null`) and refuses a stale write, so always pass what was read a moment before.
- On Windows, `tab.new {argv}` (an agent) still starts through `powershell.exe -NoExit -Command`, whatever `shell` says; only terminals without `argv` use it.
- `init()` runs during `herdr-app check`: skip detection when `checking()`.
- This computer only: spaces on other machines use their own core's config.
- The Unix path follows Herdr's documentation and was not run.

## Done when

- `herdr-app check mods/default-shell` passes.
- Opening it from the palette lists "Herdr default" with a check when no shell is set, and only shells that are installed.
- Clicking Git Bash writes `shell = ["...\\bash.exe","--login","-i"]` to the config, and the next new terminal is bash.
- Clicking "Herdr default" removes the line, other lines of the file are unchanged, and the next new terminal is PowerShell again.
- Reopening the dialog shows the check on the shell that was picked.
