# Tool List

A dialog listing the Herdr Tools installed on this computer: each tool's name, what it does, its shortcut, where it works, and a switch that turns it on or off. Dialog tools open from it.

![Tool List](preview.png)

## What you see

- **Dialog**, 560px wide, as tall as its content, 18px padding, on `popover`.
- **Header**: "Tools" in 15px semibold, an "Esc" chip (11px `dim`, radius 5) on the right.
- **Intro** (12.8px `muted`, 19px line height): "The Herdr Tools installed on this computer. Switch one off to put Herdr's own back. Tools that are part of a layout switch for the layout on screen."
- **List**, at most 400px tall, scrolling past that. One row per tool, at least 52px tall, 10px side and 8px vertical padding, 12px gap, radius 8, sorted by name. Left to right:
  - a 15px icon: `square.svg` for a dialog tool, `panel-left.svg` for a layout tool,
  - the name in 13px over the description in 11.5px `dim` (16px line height, wraps),
  - a shortcut chip when a key is bound ("Alt+A"), in `muted`,
  - a status chip: "Any layout", "On in this layout" (`foreground`), or "Off", "Off in this layout", "Not available in this layout", "Herdr's own layout" (`dim`),
  - a 12px chevron-right on dialog tools that are on (a 12px gap otherwise),
  - **the switch**, at the right end: a 32×18 pill, radius 9, 2px side padding, 1px border, with a 14px round knob. On: pill and border `accent`, knob `accent_foreground` at the right. Off: pill `raised`, border `input`, knob `muted` at the left. Disabled: 40% opacity. While applying: the knob holds a 10px spinner and the switch already shows where it is going.
  - Chips are 20px tall, 7px side padding, radius 5, on `raised`, 11px text.
  - A tool that is off has a `dim` icon and a `muted` name.
  - The row under the pointer and the keyboard row sit on `hover`.
- **Footer** (11.5px `dim`): "Layout on screen: <name>"; an error in `blocked` instead.
- Empty: "No tools installed." While reading: "Looking for tools…".

## How it behaves

- **Switching a layout tool** (`kind: "block"`): on renames every placement of the mod it `replaces` to the tool, in the layout file on screen; off renames them back. The window follows within a second.
- **Switching a dialog tool**: off moves its `palette` entries into `tool.palette` inside its own `mod.json` and sets `tool.off`, so the palette no longer offers it and the list no longer opens it; on moves them back. Nothing the tool has done is undone.
- **One press at a time.** From the press until 600ms after the file is written, every press on any switch is dropped, as are opens. The switch state is then read again from the files.
- A switch is disabled when: the layout is Herdr's own (`main`, `terminals`, `win98`); the tool has no `replaces`; or the layout places neither the tool nor the mod it replaces.
- Clicking the rest of a dialog tool's row, or Enter on its row, closes the list and opens the tool. Layout tools don't open.
- Up and Down move the keyboard row and wrap. Space presses its switch. Esc, or the Esc chip, closes.
- Nothing here depends on agent status.

## Built from

- One mod, `tool-list`, `"place": "none"`, `"overlay": { "kind": "dialog", "width": 560 }`, with a `palette` entry "Tools: list" running `mod.open {name: "tool-list"}`.
- A tool is any folder in `mods/` whose `mod.json` has `"tool": { "name", "about", "kind": "dialog" | "block", "replaces"? }`. Unknown or missing `kind` counts as `dialog`. The list skips its own folder.
- `readdir` from `fs/promises` lists `mods/`; `readTextFile` reads each `mod.json`.
- `herdr` functions: `appHome`, `readTextFile`, `writeTextFile`, `layout`, `shared`, `keys`, `run`, `theme`, `props`, `closeOverlay`, `nextCommand`.
- State is never kept: a layout tool is on when a deep search of `layout()` finds an object whose `mod` is the tool's folder; a dialog tool is on unless its `mod.json` has `tool.off`.
- Writes go through `writeTextFile(path, text, <what was just read>)`: `layouts/<shared("layout")>.json` or `mods/<tool>/mod.json`, as `JSON.stringify(value, null, 2)` plus a newline.
- The lock is one field (`switching: {mod, on}`), set before the task starts and cleared after `cx.timer.after(600)`.
- `nextCommand()` loop: `toggle-<mod>` presses that tool's switch through the same lock (`herdr-app do tool-list.toggle-agents-scope`, while the list is open).
- Shortcut: the first `keys()` entry whose action starts with `<mod>.`, shown as "Alt+A".
- Icons from `mods/workspace-chrome/`: `square.svg`, `panel-left.svg`, `chevron-right.svg`, `spinner.svg`.

## Watch out

- Herdr accepts the extra `tool` key in `mod.json`, but it is this repository's convention, not Herdr's: shipped mods don't have it.
- Never edit a shipped layout: the next start moves the edit aside and restores Herdr's. The three shipped names are listed in the code.
- Edit the layout file, not `layout()`: the live tree has the person's clicks merged in.
- Without the lock, two quick presses each read the file before the other wrote it, and the second write is refused as stale; with a lock but no settle time, a press can land before the app has applied the first change.
- Keep the switch and the row's open click on separate elements, so a press on the switch never opens the tool.
- Close the list before `mod.open`, or the tool opens under it.
- `keys()` actions can be objects (`{command, args}`); only string actions are matched.
- A layout tool's own palette entries stay while it is off; they do nothing there.
- It doesn't install or remove tools, and it doesn't clone a shipped layout for you.

## Done when

- `herdr-app check mods/tool-list` passes.
- With Agents Scope and Default Shell installed, both are listed, sorted by name, each with a switch at the right.
- In your own layout, switching Agents Scope off changes `"mod": "agents-scope"` to `"mod": "agents"` in the layout file and the shipped list shows; on changes it back, leaving the file as it was.
- Six presses sent at once change the layout file exactly once.
- Switching Default Shell off removes "Default shell: choose" from the palette; on restores its `mod.json` exactly.
- On `main` the Agents Scope switch is disabled and reads "Herdr's own layout".
- Clicking Default Shell's row closes the list and opens the Default shell dialog.
