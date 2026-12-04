# Default Shell

**English** | [한국어](README.ko.md)

Part of [Herdr Tools](../README.md).

Pick the shell new Herdr terminals start in, from a list of the shells your computer has. Herdr's settings screen has no such option: the shell is a line in herdr-core's `config.toml`, and this tool writes that line for you.

![Default Shell](preview.png)

## What it adds

- **A dialog listing your shells.** "Herdr default" first, then whatever is installed:
  - Windows: Windows PowerShell (when PowerShell 7 is Herdr's default), Command Prompt, Git Bash, WSL (only with a distro installed), Nushell.
  - macOS and Linux: the shells in `/etc/shells`, plus fish and Nushell when they are on your PATH.
- **One click to switch.** The pick is saved at once and the next terminal you open uses it. No restart. Terminals that are already open keep their shell.
- **Herdr default** removes the setting, so Herdr chooses again (PowerShell 7 when installed, else Windows PowerShell; your login shell elsewhere).
- **Keyboard:** Up and Down move, Enter picks, Esc closes.

Open it from the command palette (`Ctrl+Shift+P`): **Default shell: choose**.

## Install

Requires the Herdr desktop app (built on app 0.1.18 with herdr-core 0.1.22). The app folder is `~/.config/herdr-app` (on Windows `C:\Users\<you>\.config\herdr-app`).

**Easiest:** with [Tool List](../tool-list/) installed, open **Tools: list**, go to **Get tools** and press **Install**. It does the steps below for you. To do them by hand:

1. Copy this folder's `mods/default-shell/` into `~/.config/herdr-app/mods/`.
2. Check it: `herdr-app check ~/.config/herdr-app/mods/default-shell`

There is no layout to change and no shortcut to add. To bind a key anyway, add this to the `"global"` section of `~/.config/herdr-app/keys.json`, with a key of your choice:

```json
"f6": { "command": "mod.open", "args": { "name": "default-shell" } }
```

To remove the tool, delete the folder. Your shell choice stays in `config.toml`; pick "Herdr default" first if you want it gone too.

## Notes

- The setting is the top-level `shell = [...]` line of herdr-core's config file: `%APPDATA%\herdr-core\config.toml` on Windows, `~/.config/herdr-core/config.toml` elsewhere. Only that line is added, replaced or removed; the rest of the file is kept.
- It applies to this computer only, not to spaces on other machines.
- It runs programs to look for shells (`powershell.exe` on Windows, `sh` elsewhere) and writes one file outside the app folder (the config file above).
- A shell set by hand that the list doesn't know shows as "Custom".
- Built and tested on Windows 11. The macOS and Linux path is written from Herdr's documentation and has not been run.
- On Windows, agents started from Herdr's menus still start through PowerShell, whatever you pick here: the pick is for plain terminals. Checked with Git Bash on app 0.1.18.
- New tabs and splits still open in the folder you `cd`'d to (checked with Git Bash).

## License

Apache-2.0, like the Herdr app.
