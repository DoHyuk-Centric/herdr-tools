# Session Notes

**English** | [한국어](README.ko.md)

Part of [Herdr Tools](../README.md).

A private note for each terminal. A small button on every terminal's header opens that terminal's note, so you can write something down about the work there, or read it back, at any time. The note stays with its terminal: restart the app and it is still there. Notes are files on this computer only.

![Session Notes](preview.png)

## What it adds

- **A note per terminal.** Each terminal (each pane of a tab) has its own note, opened in a dialog with a text area. The header names the space, the tab and the terminal.
- **A button on every terminal.** Point at a terminal's header and a small note icon appears with the split, zoom and close buttons, to their left. Click it for that terminal's note. On a terminal that has a note the icon is lit and stays visible without the pointer, so you can see at a glance which terminals have one.
- **Saved as you type.** There is no save button. The note is written half a second after you stop typing, and again when the dialog closes.
- **It follows the terminal.** Terminals keep their place across restarts, so the next time you come back, the note is there. Renaming the tab or the space changes nothing.
- **All notes.** A list of every saved note, newest first, with its first line and when it changed. Click one to open it. Notes of terminals you have closed stay here, marked "closed", until you delete them (press the x, then "Delete?").
- **Private.** Notes are plain files in `~/.config/herdr-app/session-notes/`. The tool never sends them anywhere: no network, no sync, nothing shared with other machines or other Herdr clients.

Besides the button, `Alt+N` and the command palette (`Ctrl+Shift+P`, **Session note: open**) open the note of the terminal that has the keyboard.

## Install

Requires the Herdr desktop app (built on app 0.1.20). The app folder is `~/.config/herdr-app` (on Windows `C:\Users\<you>\.config\herdr-app`).

**Easiest:** with [Tool List](../tool-list/) installed, open **Tools: list**, go to **Get tools** and press **Install**. It does the steps below for you, except that in a layout copied from Herdr 0.1.19 or later it does not yet find the pane header for the button: do step 3 by hand there. To do them all by hand:

1. Copy this folder's `mods/session-notes/` and `mods/session-notes-pane/` into `~/.config/herdr-app/mods/`.
2. Add the shortcut from [`keys.json`](keys.json) to the `"global"` section of `~/.config/herdr-app/keys.json`:

   ```json
   "alt-n": "mod.open:session-notes"
   ```

3. For the button, use your own copy of a layout (Herdr's own layouts are replaced on every start):

   ```sh
   herdr-app do layout.clone '{"name":"main","as":"main-custom"}'
   ```

   In `~/.config/herdr-app/layouts/main-custom.json`, in the pane `header`, change `"mod": "sheet-pane"` to `"mod": "session-notes-pane"`. In a layout copied before Herdr 0.1.19 the header names the `pane` mod instead: change that name. (If you already use your own layout, make the change there instead.)

4. Check both: `herdr-app check ~/.config/herdr-app/mods/session-notes` and `herdr-app check ~/.config/herdr-app/mods/session-notes-pane`

The button is optional: without step 3 the shortcut and the palette still open the notes. To remove the tool, put the header's mod back as it was (`"mod": "sheet-pane"` in a copy of today's `main`), then delete the two folders and the shortcut. Your notes stay in `~/.config/herdr-app/session-notes/`; delete that folder too if you want them gone.

## Notes

- `session-notes` is the dialog. `session-notes-pane` is a copy of Herdr's shipped `pane` header (app 0.1.20) with the note button added; the shipped mod is never touched, and the copy doesn't pick up later changes to it. [Tool List](../tool-list/) shows it as "Session Notes Button" and can switch it off.
- One file per terminal: `session-notes/<pane id>.json`, holding the text, the terminal's, tab's and space's names when it was last saved, and the time. A note you empty is deleted.
- "Private" means the files never leave this computer. They are not encrypted: a program running under your account, an agent in a terminal included, can read the folder if it goes looking.
- A note belongs to the terminal's pane, not to the agent conversation in it: starting a new conversation in the same terminal shows the same note, and resuming a conversation in another terminal does not bring the note along. Closing a terminal leaves its note in All notes; a new terminal starts without one.
- A terminal on another machine gets a note too, and that note is still kept on this computer.
- The buttons learn which terminals have a note from the dialog. If you delete note files by hand, a button stays lit until the dialog is next opened.
- `Alt+N` is taken from the terminal while it is bound. Bind another key if a program you use needs it.
- Built and tested on Windows 11.

## License

Apache-2.0, like the Herdr app. `session-notes-pane` is derived from the shipped `pane` mod; its changes are listed at the top of its `main.js`.
