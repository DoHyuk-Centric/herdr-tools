# Tool List

A dialog with two views. **Installed** lists the Herdr Tools on this computer: each tool's name, what it does, its shortcut, where it works, and a switch that turns it on or off; dialog tools open from it. **Get tools** lists every tool the repository offers, each with a button to install, update or remove it.

![Tool List](preview.png)

## What you see

- **Dialog**, 560px wide, as tall as its content, 18px padding, on `popover`.
- **Header**: "Tools" in 15px semibold, an "Esc" chip (11px `dim`, radius 5) on the right.
- **Tabs** under the header, 10px above them: "Installed (4)" and "Get tools", 26px tall, 10px side padding, radius 6, 12px text, 4px apart. The shown one sits on `raised` in `foreground`; the other is `muted`.
- **Intro** (12.8px `muted`, 19px line height), one per view. Get tools: "Every tool in the Herdr Tools repository. Installing downloads its files from GitHub into mods/, adds its shortcut and, in a layout of your own, switches it on." Installed: "The Herdr Tools installed on this computer. Switch one off to put Herdr's own back. Tools that are part of a layout switch for the layout on screen."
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
- **Get tools rows**, same size as the Installed rows, in the catalog's order. Left to right:
  - a 15px icon: `check.svg` when the tool is installed and matches the repository, `square.svg` otherwise (`dim` when not installed),
  - the name in 13px over the description in 11.5px `dim`, and under it, when the tool has one, its `reaches` line in 11px `muted`,
  - an "Installed" or "Name taken" chip in `dim`, or a filled button ("Install", "Update"): 24px tall, 10px side padding, radius 6, 11.5px, `solid` with `solid_foreground` text. While it is applied the button holds an 11px spinner and the other buttons drop to 40% opacity,
  - on installed tools other than Tool List itself, a 12px `x.svg` in `dim` (22px tall hit area, radius 5; `blocked` on hover) that reads "Remove?" in `blocked` after one press.
  - While the list downloads: "Getting the tool list from GitHub…". On failure: the reason in `blocked` and a "Try again" chip.
- **Footer** (11.5px): "Layout on screen: <name>" in `dim`; what the last install or removal did in `foreground` ("Session Notes installed. Alt+N added to keys.json. Switched on in the main-custom layout."); an error in `blocked`. On one of Herdr's own layouts the line reads "Layout on screen: main (Herdr's own; layout tools need yours)" with a chip at its right: "Make my own copy", or "Switch to main-custom" when that layout exists.
- Empty: "No tools installed. Get tools lists the ones you can add." While reading: "Looking for tools…".

## How it behaves

- **Switching a layout tool** (`kind: "block"`): on renames every placement of the mod it `replaces` to the tool, in the layout file on screen; off renames them back. The window follows within a second.
- **Switching a dialog tool**: off moves its `palette` entries into `tool.palette` inside its own `mod.json` and sets `tool.off`, so the palette no longer offers it and the list no longer opens it; on moves them back. Nothing the tool has done is undone.
- **One press at a time.** From the press until 600ms after the last file is written, every press on any switch or button is dropped, as are opens. The rows are then read again from the files.
- **The tool list** is `tools.json` at the root of the source (`https://raw.githubusercontent.com/DoHyuk-Centric/herdr-tools/main`, or `tool.source` in Tool List's own `mod.json`). It is downloaded the first time Get tools is shown, never from the Installed view and never during `herdr-app check`. With no tools installed the dialog opens on Get tools.
- **A tool's state** comes from its files here against the fingerprints in `tools.json`: none of its folders (Install); every file matches (Installed); anything else (Update); a folder of that name whose `mod.json` has no `tool` entry (Name taken, no button).
- **Install and Update**: download every file of every mod first and compare each with its fingerprint (a mismatch stops with "doesn't match the tool list yet"); then write each mod's files, `mod.json` last; then add the tool's `keys` to `keys.json`, skipping a key bound to something else; then, in a layout that isn't Herdr's own, rename the mod each layout tool `replaces` to the tool in the layout file on screen. A tool that was switched off stays off.
- **Remove**: in every file of `layouts/`, rename the tool's mods back to what they replace; wait 600ms if any changed; delete from `keys.json` the tool's keys that still run it; delete each mod folder with everything in it. Tool List doesn't remove itself.
- **Make my own copy** runs `layout.clone {name, as: "<name>-custom"}`, or `layout.switch` when that layout exists.
- Tab, Left or Right switch views. In Get tools, Enter installs or updates the keyboard row; Space does nothing there.
- A switch is disabled when: the layout is Herdr's own (`main`, `terminals`, `win98`); the tool has no `replaces`; or the layout places neither the tool nor the mod it replaces.
- Clicking the rest of a dialog tool's row, or Enter on its row, closes the list and opens the tool. Layout tools don't open.
- Up and Down move the keyboard row and wrap. Space presses its switch. Esc, or the Esc chip, closes.
- Nothing here depends on agent status.

## Built from

- One mod, `tool-list`, in three files: `main.js` (the dialog), `installer.js` (downloads and file changes) and `catalog.js` (the rules, importing nothing from Herdr so the repository's `scripts/build-catalog.mjs` can run it under Node). `"place": "none"`, `"overlay": { "kind": "dialog", "width": 560 }`, with a `palette` entry "Tools: list" running `mod.open {name: "tool-list"}`.
- A tool is any folder in `mods/` whose `mod.json` has `"tool": { "name", "about", "kind": "dialog" | "block", "replaces"? }`. Unknown or missing `kind` counts as `dialog`. The list skips its own folder.
- `readdir` from `fs/promises` lists `mods/`; `readTextFile` reads each `mod.json`. The installer also uses `exists`, `mkdir`, `unlink` and `rmdir` from `fs/promises`, and the global `fetch`.
- `tools.json`: `{ "tools": [{ "id", "name", "about", "reaches"?, "mods": [{ "name", "kind", "replaces"?, "files": { "<file>": "<fingerprint>" } }], "keys"? }] }`. The first mod is the one named like the tool; `keys` is the tool's `keys.json`.
- A fingerprint is 32-bit FNV-1a over the text with carriage returns removed, as 8 hex digits. A `mod.json` is first parsed, switched on (`tool.palette` back to `palette`, `tool.off` dropped) and written with sorted keys, so a tool that is off still matches.
- Mod and file names from the list must match `^[A-Za-z0-9_-][A-Za-z0-9._-]*$`; a list with any other name is refused whole.
- `herdr` functions: `appHome`, `readTextFile`, `writeTextFile`, `layout`, `layouts`, `shared`, `keys`, `run`, `theme`, `props`, `closeOverlay`, `nextCommand`, `checking`.
- State is never kept: a layout tool is on when a deep search of `layout()` finds an object whose `mod` is the tool's folder; a dialog tool is on unless its `mod.json` has `tool.off`.
- Writes go through `writeTextFile(path, text, <what was just read>)`: `layouts/<shared("layout")>.json` or `mods/<tool>/mod.json`, as `JSON.stringify(value, null, 2)` plus a newline.
- The lock is one field (`busy: {key, on?}`), set before the task starts and cleared after `cx.timer.after(600)`. Switches, installs and removals all go through it.
- `nextCommand()` loop, through the same lock, while the list is open: `toggle-<mod>`, `get`, `installed`, `install-<tool>`, `remove-<tool>` (`herdr-app do tool-list.toggle-agents-scope`). `remove-<tool>` doesn't ask first.
- Shortcut: the first `keys()` entry whose action starts with `<mod>.`, is `mod.open:<mod>`, or is `{command: "mod.open", args: {name: "<mod>"}}`, shown as "Alt+A".
- Icons from `mods/workspace-chrome/`: `square.svg`, `panel-left.svg`, `chevron-right.svg`, `spinner.svg`, `check.svg`, `x.svg`.

## Watch out

- Herdr accepts the extra `tool` key in `mod.json`, but it is this repository's convention, not Herdr's: shipped mods don't have it.
- Never edit a shipped layout: the next start moves the edit aside and restores Herdr's. The three shipped names are listed in the code.
- Edit the layout file, not `layout()`: the live tree has the person's clicks merged in.
- Without the lock, two quick presses each read the file before the other wrote it, and the second write is refused as stale; with a lock but no settle time, a press can land before the app has applied the first change.
- Keep the switch and the row's open click on separate elements, so a press on the switch never opens the tool.
- Close the list before `mod.open`, or the tool opens under it.
- A layout tool's own palette entries stay while it is off; they do nothing there.
- Download everything before writing anything, or a dropped connection leaves half a tool.
- `raw.githubusercontent.com` caches for a few minutes, so right after a push `tools.json` and a file can be of different versions: that is what the fingerprint check before writing is for.
- Editing `keys.json` makes the whole file the person's: Herdr stops adding new default shortcuts to it. Say so where the tool is described.
- Never write into a folder that isn't a Herdr Tool, and never replace a key that is bound to something else.
- Delete a layout tool's folder only after the layouts stopped placing it, and after the app had time to apply that.
- Update can't tell an older version from a hand edit: both show "Update", and updating replaces the files.
- Saving Tool List's own files reloads it, so an update of itself ends with the dialog starting over.
- `herdr-app check` runs `init()` for real: keep the download behind `checking()`.

## Done when

- `herdr-app check mods/tool-list` passes.
- With Agents Scope and Default Shell installed, both are listed in Installed, sorted by name, each with a switch at the right.
- Get tools lists every tool of `tools.json`; one that isn't installed has an Install button, one whose files match reads "Installed".
- Install on a tool with a shortcut creates `mods/<tool>/`, adds the key to `keys.json` and says so on the bottom line; Remove deletes the folder and leaves `keys.json` byte for byte as it was before the install.
- Installing a layout tool in your own layout shows it at once; removing it puts Herdr's panel back in every layout.
- With the network off, Get tools shows the reason and "Try again", and Installed works as before.
- `npm run check` passes in the repository (the catalog is current and the rules in `catalog.js` hold).
- In your own layout, switching Agents Scope off changes `"mod": "agents-scope"` to `"mod": "agents"` in the layout file and the shipped list shows; on changes it back, leaving the file as it was.
- Six presses sent at once change the layout file exactly once.
- Switching Default Shell off removes "Default shell: choose" from the palette; on restores its `mod.json` exactly.
- On `main` the Agents Scope switch is disabled and reads "Herdr's own layout".
- Clicking Default Shell's row closes the list and opens the Default shell dialog.
