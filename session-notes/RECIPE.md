# Session Notes

One private note per terminal. A small note button among every terminal header's hover buttons opens a dialog on that terminal's note, which saves as you type and is kept as a file on this computer only. A second view of the dialog lists all saved notes, those of closed terminals included.

![Session Notes](preview.png)

## What you see

- **Header button**, on every pane header, shown while the pointer is on the header, and always on a terminal that has a note (then alone at the right end until the pointer comes); first (leftmost) of the shipped hover buttons (note, split right, split down, zoom, close): `square-pen.svg` at 14px with 3px padding and radius 4. `dim` when the terminal has no note, `accent` when it has one; `hover` background and `foreground` under the pointer. Tooltip: "Session note", or "Session note: this terminal has one".
- **Dialog**, 620px wide, 18px padding, 12px between its three parts, on `popover`.
- **Dialog header**: "Session note" in 15px semibold, then `<space> / <tab> · <terminal>` in 12.5px `muted` that truncates (with " (closed)" after it when the terminal is gone). `<terminal>` is what the pane header calls it: the pane's name, else its agent or shell, else its title. On the right two chips (22px tall, 11px `dim`, radius 5, `hover` background and `foreground` text under the pointer): "All notes" with `files.svg` (11px), and "Esc".
- **Text area**, 320px tall, 10px padding, radius 9, on `background`, 13px text with 20px line height, 1px border in `input`, `accent` while it has the keyboard. Placeholder: "Anything you want to keep about this terminal…".
- **Status line** (11.5px `dim`, truncates): "Saved as you type. Kept on this computer only." for a new note; "Saving…" while there are unsaved edits; "Saved 3m ago. Kept on this computer only." after; errors in `blocked`.
- **All notes view**: the header reads "All notes" and the first chip becomes "Back" with `chevron-left.svg`. The list is 320px tall and scrolls. One row per note, 48px tall, 10px side padding, radius 8, `hover` under the pointer:
  - the same label in 13px `foreground` (`muted` plus a 11px `dim` "closed" when the terminal is gone) over the note's first non-empty line in 11.5px `dim`, truncated,
  - when it changed ("just now", "5m ago", "2h ago", "3d ago") in 11px `dim`,
  - a delete button: `x.svg` (12px, `dim`), which turns into "Delete?" in `blocked` after one press.
  - Status line: "Kept on this computer only, in <folder>". Empty: "No notes yet."
- With no terminal to open: "No terminal has the keyboard. Notes belong to a terminal."

## How it behaves

- The header button opens the dialog on its own pane's note, whichever terminal has the keyboard. Alt+N and the palette entry open it on `focused().pane`.
- The dialog puts the keyboard in the text area. Every edit restarts a 500ms wait; when it runs out the note is written. Closing the dialog, switching to All notes and opening another note all write unsaved text first.
- A note whose text is empty or only whitespace has no file: saving it deletes the file.
- A header button is lit from the moment its terminal's note is first written, and dim again once the note is emptied or deleted.
- All notes lists notes newest first. Clicking a row opens that note in the text area, a closed terminal's too. The first press on x asks, the second deletes.
- Esc in All notes goes back to the note; Esc on the note closes the dialog.
- An open terminal's label uses its names as they are now; a closed one's uses the names saved with the note.
- Nothing here depends on agent status; the header's own status marks are the shipped ones.

## Built from

- Two mods:
  - `session-notes`, the dialog: `"place": "none"`, `"overlay": { "kind": "dialog", "width": 620 }`, a `palette` entry "Session note: open" running `mod.open {name: "session-notes"}`; `keys.json` binds `"alt-n": "mod.open:session-notes"`. Files: `main.js` (the view) and `store.js` (the note files). Props: `{ pane }` when a header button opens it.
  - `session-notes-pane`, the header: a clone of the shipped `pane` mod (`mod.clone {name: "pane", as: "session-notes-pane"}`) with the note button added. A cloned layout's pane frame uses it: `"header": { "content": { "mod": "session-notes-pane" } }`. Its button calls `openOverlay({ mod: "session-notes", kind: "dialog", width: 620, props: { pane } })`.
- Storage: `<appHome()>/session-notes/<pane id>.json`, one per pane, with characters outside `A-Za-z0-9._-` in the id replaced by `_`. Content: `{ pane, space, tab, title, updated, text }` (`updated` in ms).
- Which terminals have a note: shared state `session-notes.noted`, the sorted list of note file names without `.json`. The dialog sets it when it opens and after every save and delete, only when the list changed. The header reads it.
- Dialog, `herdr` functions: `appHome`, `readTextFile`, `writeTextFile`, `spaces`, `panes`, `focused`, `theme`, `props`, `shared`, `setShared`, `closeOverlay`, `checking`. From `fs/promises`: `readdir`, `unlink`. `TextareaState` + `Textarea` from `gpui-base`, with `change`, `focus` and `blur` handlers.
- Icons from `mods/workspace-chrome/`: `files.svg`, `chevron-left.svg`, `x.svg`, `square-pen.svg`. The header keeps its own cloned icons.

## Watch out

- No `fetch`, no `exec`, and never a note's text in shared state: the only place a note goes is its file. Shared state carries pane ids only.
- Key notes by pane id, not by terminal address: addresses are short counters, pane ids are not reused.
- `writeTextFile` refuses a write when the file changed since the snapshot it is given. Keep the file's text from the last read or write as that snapshot; when a write is refused, read again and write once more.
- "Unsaved" is `area.value() !== <text in the file>`, not a flag: `set_value` when a note is opened then never counts as an edit.
- Debounce with a counter, not by cancelling: each edit bumps it, and a timer saves only if the count is still its own.
- The view's `async close()` is the last chance to save (Esc can close the dialog without the mod's key handler running). It has 250ms: write directly there, don't wait for an earlier task.
- After an `await` in a save, check the note on screen is still the one being saved before updating the state.
- `setShared` redraws every mod: compare before setting.
- `readdir` rejects when the folder doesn't exist yet: that is an empty list.
- A remote pane's id starts with `<machine>/`, which can't be in a file name.
- `focused()` is null during `herdr-app check`, and `focused().pane` is null while a layout terminal block has the keyboard: draw the "No terminal" state. Don't set shared state during a check.
- In the header, stop the button's click from reaching the header, or it also focuses the pane. Same for the delete button and its row in the list.
- Opening the dialog from the header button covers the header without a hover-leave event: clear the header's hovered state in the click, or its hover buttons stay on screen after the dialog closes.
- The header clone doesn't follow later changes to the shipped `pane` mod.

## Done when

- `herdr-app check` passes for `mods/session-notes` and `mods/session-notes-pane`.
- Pointing at a terminal's header shows the note button to the left of split, zoom and close; in a split tab each pane has its own. A terminal with a note shows its button, lit, without the pointer.
- Clicking a button opens an empty note labelled with that terminal; typing and waiting a moment creates `session-notes/<pane id>.json` and lights that button, and only that one.
- Closing and reopening the dialog, and restarting the app, show the same text for that terminal; the other pane of the tab shows its own.
- Emptying the note removes its file and dims the button.
- Alt+N opens the note of the terminal that has the keyboard.
- All notes lists the notes newest first; a note whose terminal was closed says "closed", opens, and is deleted by two presses on its x.
- Nothing is written outside `session-notes/` and nothing is sent over the network.
