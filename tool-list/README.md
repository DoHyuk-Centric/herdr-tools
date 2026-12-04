# Tool List

**English** | [한국어](README.ko.md)

Part of [Herdr Tools](../README.md).

One dialog for the Herdr Tools: the ones installed on your computer, each with a switch to turn it on or off, what it does and its shortcut; and the ones this repository offers, each with a button to install, update or remove it.

![Tool List](preview.png)

## What it adds

**Installed**

- **A row per installed tool**, with its name, a one-line description and its shortcut if it has one.
- **A switch at the end of each row.**
  - A tool that is part of a layout (Agents Scope) is switched for the layout on screen: on puts it in place of Herdr's own panel, off puts Herdr's back.
  - A tool that opens as a dialog (Default Shell) works in any layout: off takes it out of the command palette, on brings it back. What it already changed stays (your shell choice is kept).
- **Presses can't pile up.** While a switch is being applied, every other press is ignored, on any row, and the switch shows a spinner. It is redrawn from the files, so it always shows what is really set.
- **Where it works.** Each row says "Any layout", "On in this layout" or "Off in this layout". The bottom line names the layout on screen.
- **Open from here.** Click a dialog tool (or press Enter on it) to open it. Up and Down move, Space presses the switch, Esc closes.

**Get tools**

- **Every tool in this repository**, with its name, what it does and, where it applies, what it reaches outside the app (programs it runs, files it writes elsewhere).
- **Install** downloads the tool's files from GitHub into `mods/`, adds its shortcut to `keys.json` and, in a layout of your own, switches a layout tool on. A key you already use for something else is left as it is, and the bottom line says so.
- **Update** shows when the files here differ from the repository's. It replaces them, so edits you made to the tool's own files are lost. A tool you switched off stays off.
- **Remove** (the x, then "Remove?") puts Herdr's own panels back in every layout of yours, takes the tool's shortcut out of `keys.json` and deletes its folders. What the tool saved (your notes, your shell choice) stays.
- **A layout of your own.** On one of Herdr's layouts the bottom line offers "Make my own copy" (`main` becomes `main-custom`), since layout tools can't be placed in Herdr's own.
- Nothing is downloaded until you open this view. The Installed view never goes online.

Tab (or Left and Right) switches between the two views. In Get tools, Enter installs or updates the row.

Open it from the command palette (`Ctrl+Shift+P`): **Tools: list**.

## Install

Requires the Herdr desktop app (built on app 0.1.18, the Get tools view on 0.1.20). The app folder is `~/.config/herdr-app` (on Windows `C:\Users\<you>\.config\herdr-app`).

One command makes the folder and downloads the mod's four files.

Windows (PowerShell):

```powershell
$d = "$HOME\.config\herdr-app\mods\tool-list"; New-Item -ItemType Directory -Force $d | Out-Null
try { "main.js","catalog.js","installer.js","mod.json" | ForEach-Object { Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/DoHyuk-Centric/herdr-tools/main/tool-list/mods/tool-list/$_" -OutFile "$d\$_" -ErrorAction Stop }; "Tool List installed. In Herdr, press Ctrl+Shift+P and run Tools: list." } catch { "Tool List was not installed: $_" }
```

macOS and Linux:

```sh
d=~/.config/herdr-app/mods/tool-list; mkdir -p "$d"; ok=1
for f in main.js catalog.js installer.js mod.json; do curl -fsSL "https://raw.githubusercontent.com/DoHyuk-Centric/herdr-tools/main/tool-list/mods/tool-list/$f" -o "$d/$f" || ok=0; done
[ "$ok" = 1 ] && echo "Tool List installed. In Herdr, open the command palette and run Tools: list." || echo "Tool List was not installed."
```

Or copy this folder's `mods/tool-list/` into `~/.config/herdr-app/mods/` by hand. Either way, check it: `herdr-app check ~/.config/herdr-app/mods/tool-list`

No layout change and no shortcut. To remove it, delete the folder.

Layout tools can only be switched in a layout of your own. Herdr replaces its own layouts (`main`, `terminals`, `win98`) on every start, so there the switch is disabled and the row says "Herdr's own layout". Make your own copy once, with the button on the bottom line or `herdr-app do layout.clone '{"name":"main","as":"main-custom"}'`.

## Notes

- A mod shows up in the list when its `mod.json` has a `tool` entry: `"tool": { "name": "...", "about": "...", "kind": "dialog" }`, or for a tool that a layout places, `"kind": "block", "replaces": "<the mod it stands in for>"`. Every tool in this repository has one; add one to your own mod to list it.
- Tools installed before this entry existed need their `mod.json` copied again from this repository.
- It runs no programs. The Installed view reads the `mod.json` of each folder in `mods/`. A switch writes one file: the layout on screen (`layouts/<name>.json`) for a layout tool, or the tool's own `mod.json` for a dialog tool.
- A layout tool with no `replaces`, or a layout without the panel it replaces, has a disabled switch ("Not available in this layout").
- Get tools downloads [`tools.json`](../tools.json) from `raw.githubusercontent.com` and, when you press Install or Update, the tool's files. Each file is checked against the fingerprint in `tools.json` before anything is written. Installing writes `mods/<tool>/`, `keys.json` and the layout on screen; removing writes every layout that places the tool, `keys.json`, and deletes `mods/<tool>/`.
- Once `keys.json` is edited, Herdr treats the whole file as yours and stops adding new default shortcuts to it. Installing a tool that has a shortcut edits it.
- A folder in `mods/` with a tool's name that isn't a Herdr Tool shows as "Name taken" and is never overwritten.
- To install from a fork or a branch, set `"source"` in the `tool` entry of `mods/tool-list/mod.json` to the raw address of its root, such as `https://raw.githubusercontent.com/<you>/herdr-tools/<branch>`.
- With the list open, commands press its buttons: `tool-list.toggle-<mod>`, `tool-list.get`, `tool-list.installed`, `tool-list.install-<tool>`, `tool-list.remove-<tool>` (`herdr-app do tool-list.install-default-shell`). A remove by command does not ask first.
- The shortcut shown is the first key in `keys.json` that opens the tool or runs one of its own commands.

## License

Apache-2.0, like the Herdr app.
