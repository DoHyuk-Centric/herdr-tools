# Herdr Tools

**English** | [한국어](README.ko.md)

Small add-ons for the [Herdr](https://herdr.dev) desktop app. Each tool is a separate mod in its own folder: install only the ones you want. None of them replaces or edits a shipped mod, so removing a tool is deleting its files.

## Tools

| Tool | What it does | Shortcut |
|---|---|---|
| [**Agents Scope**](agents-scope/) | The Agents list filtered to the space you're in, with a switch to all spaces, a bar for news from other spaces, and the task name first. | `Alt+A` |
| [**Default Shell**](default-shell/) | Pick the shell new terminals start in, from a list of the shells your computer has. Herdr's settings have no option for it. | none (command palette) |
| [**Session Notes**](session-notes/) | A private note for each terminal, opened from a small button on the terminal's header. It saves as you type and is there again when you come back. Kept as files on this computer only. | `Alt+N` |
| [**Tool List**](tool-list/) | One dialog listing the tools installed here, with a switch to turn each on or off, what it does and its shortcut. Opens dialog tools. | none (command palette) |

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

Each mod's `mod.json` carries a `tool` entry (name, one-line description, kind, and for a layout tool the mod it replaces), which is what Tool List reads.

There are two ways to install one.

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
