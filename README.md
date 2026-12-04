# Herdr Tools

**English** | [한국어](README.ko.md)

Small add-ons for the [Herdr](https://herdr.dev) desktop app. Each tool is a separate mod in its own folder: install only the ones you want. None of them replaces or edits a shipped mod, so removing a tool is deleting its files.

## Tools

| Tool | What it does | Shortcut |
|---|---|---|
| [**Agents Scope**](agents-scope/) | The Agents list filtered to the space you're in, with a switch to all spaces, a bar for news from other spaces, and the task name first. | `Alt+A` |
| [**Default Shell**](default-shell/) | Pick the shell new terminals start in, from a list of the shells your computer has. Herdr's settings have no option for it. | none (command palette) |
| [**Session Notes**](session-notes/) | A private note for each terminal, opened from a small button on the terminal's header. It saves as you type and is there again when you come back. Kept as files on this computer only. | `Alt+N` |
| [**Tool List**](tool-list/) | One dialog listing the tools installed here, with a switch to turn each on or off, what it does and its shortcut. Installs, updates and removes the tools of this repository. | none (command palette) |

More tools are on the way. Each one gets its own row here and its own folder.

## Install a tool

Pick a tool from the table and open its folder. Every tool folder is laid out the same way:

```
<tool>/
  README.md        what it does and how to install it
  RECIPE.md        the brief an agent can rebuild it from
  preview.png      what it looks like
  keys.json        the shortcuts it expects (optional)
  mods/<tool>/     the mod itself
```

Each mod's `mod.json` carries a `tool` entry (name, one-line description, kind, and for a layout tool the mod it replaces), which is what Tool List reads. [`tools.json`](tools.json) at the root lists every tool and its files for Tool List's Get tools view; it is built from the tool folders.

There are three ways to install one.

**From inside Herdr (easiest).** Install [Tool List](tool-list/) once, with one command. It is two small steps: make the folder, download four files.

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

Then open the command palette (`Ctrl+Shift+P`), run **Tools: list** and go to **Get tools**. Every tool in this repository is listed there with an **Install** button: it downloads the tool's files, adds its shortcut to `keys.json` (never over a key you already use) and, in a layout of your own, switches it on. The same view updates and removes tools.

**Ask an agent in Herdr.** Give it the tool's folder and it copies the mod, merges the shortcuts and checks the result:

```
Add this Herdr mod: https://github.com/DoHyuk-Centric/herdr-tools/tree/main/agents-scope
```

**By hand.** Copy the tool's `mods/<tool>/` folder into `~/.config/herdr-app/mods/` (on Windows `C:\Users\<you>\.config\herdr-app\mods\`), then follow the remaining steps in the tool's own README. Finish with:

```sh
herdr-app check ~/.config/herdr-app/mods/<tool>
```

## Compatibility

Each tool's README names the Herdr app version it was built on. Tools that copy a shipped mod don't pick up later changes to that mod automatically.

## License

Apache-2.0, like the Herdr app. Tools derived from a shipped mod list their changes at the top of their `main.js`.
