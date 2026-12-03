# Tool List

**English** | [한국어](README.ko.md)

Part of [Herdr Tools](../README.md).

One dialog that lists the Herdr Tools installed on your computer, with a switch to turn each one on or off, what it does and its shortcut.

![Tool List](preview.png)

## What it adds

- **A row per installed tool**, with its name, a one-line description and its shortcut if it has one.
- **A switch at the end of each row.**
  - A tool that is part of a layout (Agents Scope) is switched for the layout on screen: on puts it in place of Herdr's own panel, off puts Herdr's back.
  - A tool that opens as a dialog (Default Shell) works in any layout: off takes it out of the command palette, on brings it back. What it already changed stays (your shell choice is kept).
- **Presses can't pile up.** While a switch is being applied, every other press is ignored, on any row, and the switch shows a spinner. It is redrawn from the files, so it always shows what is really set.
- **Where it works.** Each row says "Any layout", "On in this layout" or "Off in this layout". The bottom line names the layout on screen.
- **Open from here.** Click a dialog tool (or press Enter on it) to open it. Up and Down move, Space presses the switch, Esc closes.

Open it from the command palette (`Ctrl+Shift+P`): **Tools: list**.

It does not install or remove tools.

## Install

Requires the Herdr desktop app (built on app 0.1.18). The app folder is `~/.config/herdr-app` (on Windows `C:\Users\<you>\.config\herdr-app`).

1. Copy this folder's `mods/tool-list/` into `~/.config/herdr-app/mods/`.
2. Check it: `herdr-app check ~/.config/herdr-app/mods/tool-list`

No layout change and no shortcut. To remove it, delete the folder.

Layout tools can only be switched in a layout of your own. Herdr replaces its own layouts (`main`, `terminals`, `win98`) on every start, so there the switch is disabled and the row says "Herdr's own layout". Make your own copy once: `herdr-app do layout.clone '{"name":"main","as":"main-custom"}'`.

## Notes

- A mod shows up in the list when its `mod.json` has a `tool` entry: `"tool": { "name": "...", "about": "...", "kind": "dialog" }`, or for a tool that a layout places, `"kind": "block", "replaces": "<the mod it stands in for>"`. Every tool in this repository has one; add one to your own mod to list it.
- Tools installed before this entry existed need their `mod.json` copied again from this repository.
- It reads the `mod.json` of each folder in `mods/` and runs no programs. A switch writes one file: the layout on screen (`layouts/<name>.json`) for a layout tool, or the tool's own `mod.json` for a dialog tool.
- A layout tool with no `replaces`, or a layout without the panel it replaces, has a disabled switch ("Not available in this layout").
- With the list open, `tool-list.toggle-<mod>` presses that tool's switch (`herdr-app do tool-list.toggle-agents-scope`).
- The shortcut shown is the first key in `keys.json` bound to one of the tool's own commands.

## License

Apache-2.0, like the Herdr app.
