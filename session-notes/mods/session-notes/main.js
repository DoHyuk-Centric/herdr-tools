// Session notes: one private note per terminal. Opened as a dialog on one
// terminal's note: the note button on that terminal's header (the
// `session-notes-pane` mod, with props { pane }), or Alt+N / the palette's
// "Session note: open" for the terminal that has the keyboard. A note stays
// with its terminal's pane: it is there again after the app restarts, for as
// long as the terminal is. Notes of closed terminals stay in "All notes"
// until you delete them.
// Notes are plain files in this computer's app folder (`session-notes/`). The
// mod never sends them anywhere: no network, no sync, no other machine.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, TextareaState, Textarea } from "gpui-base";
import { spaces, panes, focused, theme, props, shared, setShared, closeOverlay, checking } from "herdr";
import { notesFolder, readNote, storeNote, deleteNote, listNotes, listNoteKeys } from "./store.js";

const LIST_ICON = "mods/workspace-chrome/files.svg";
const BACK_ICON = "mods/workspace-chrome/chevron-left.svg";
const DELETE_ICON = "mods/workspace-chrome/x.svg";
// How long typing has to pause before the note is written.
const SAVE_DELAY = 500;
// Shared state: the keys of the panes that have a note, for the header buttons.
const NOTED_KEY = "session-notes.noted";

// ==================== Terminals: what a note's terminal is called ====================

// What the pane header calls the terminal: its given name, else its agent or
// shell, else its title.
const titleOf = (p) => p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";

// { space, tab, title } of an open pane, or null when it is closed.
function findPane(pane) {
  const found = panes().find((p) => p.pane === pane);
  if (!found) return null;
  for (const space of spaces()) {
    const tab = space.tabs.find((x) => x.id === found.tab);
    if (tab) return { space: space.name, tab: tab.name, title: titleOf(found) };
  }
  return { space: "", tab: "", title: titleOf(found) };
}

// The open pane's names now, else the names the note was saved with.
const labelOf = (note) => findPane(note.pane) ?? { space: note.space ?? "", tab: note.tab ?? "", title: note.title ?? "" };
const labelText = (label) => [[label.space, label.tab].filter(Boolean).join(" / "), label.title].filter(Boolean).join(" · ");

function ago(ms) {
  const minutes = Math.floor((Date.now() - ms) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

const firstLine = (text) => text.split(/\r?\n/).find((line) => line.trim())?.trim() ?? "";

// ==================== Header buttons: tell them which terminals have a note ====================

// Only the panes' keys go into shared state, never a note's text. Set only
// when the list changed: setting redraws every mod.
async function publishNoteKeys() {
  const keys = await listNoteKeys();
  if (JSON.stringify(keys) !== JSON.stringify(shared(NOTED_KEY) ?? [])) setShared(NOTED_KEY, keys);
}

// ==================== View: the dialog ====================

export default class SessionNotes extends View {
  init(_props, cx) {
    this.prepareState(cx);
    this.prepareEditor();
    this.openNote(this.ownPane(), cx);
    this.refreshHeaderButtons(cx);
  }

  // Esc closes the dialog without passing through key(): write what's unsaved.
  async close() {
    if (!this.isDirty()) return;
    await this.writeNote();
    await publishNoteKeys();
  }

  // ---------- Prepare: empty state and the text area ----------

  prepareState(cx) {
    this.mode = "note"; // "note": one note's text; "list": every saved note
    this.pane = null; // id of the pane whose note is shown
    this.note = null; // that note as saved, null when it has none yet
    this.raw = null; // its file's text as last read or written
    this.savedText = ""; // the text the file holds
    this.loaded = false;
    this.notes = null; // the list; null while reading
    this.confirming = null; // pane id whose delete button was pressed once
    this.error = null;
    this.editCount = 0;
    this.handle = cx.focus_handle();
  }

  prepareEditor() {
    this.area = TextareaState.new({ placeholder: "Anything you want to keep about this terminal…", value: "" });
    this.areaFocused = false;
    this.area.on("change", (_e, cx) => this.scheduleSave(cx));
    this.area.on("focus", (_e, cx) => { this.areaFocused = true; cx.notify(); });
    this.area.on("blur", (_e, cx) => { this.areaFocused = false; cx.notify(); });
  }

  // The terminal this dialog was opened for: the one whose button was
  // pressed, else the one that has the keyboard.
  ownPane() {
    return props()?.pane ?? focused()?.pane ?? null;
  }

  // Note files may have been removed by hand since the buttons last heard.
  refreshHeaderButtons(cx) {
    if (checking()) return;
    cx.spawn(async () => { await publishNoteKeys(); });
  }

  // ---------- Open: put one terminal's note in the text area ----------

  // Whatever is unsaved in the note on screen is written first.
  openNote(pane, cx) {
    cx.spawn(async (cx) => {
      await this.saveNow();
      this.showEmptyNote(pane);
      cx.notify();
      if (!pane) return this.handle.focus();
      try {
        this.showNote(await readNote(pane));
      } catch (e) {
        this.error = `Couldn't read the note: ${e?.message ?? e}`;
      }
      this.area.focus();
      cx.notify();
    });
  }

  showEmptyNote(pane) {
    this.mode = "note";
    this.pane = pane;
    this.note = null;
    this.raw = null;
    this.savedText = "";
    this.loaded = false;
    this.error = null;
  }

  showNote({ raw, note }) {
    this.raw = raw;
    this.note = note;
    this.savedText = note?.text ?? "";
    this.area.set_value(this.savedText);
    this.loaded = true;
  }

  // ---------- Save: write the text a moment after typing stops ----------

  isDirty() {
    return this.loaded && this.area.value() !== this.savedText;
  }

  // Only the last edit's timer saves: earlier ones find the count moved on.
  scheduleSave(cx) {
    if (!this.isDirty()) return;
    const edit = ++this.editCount;
    cx.timer.after(SAVE_DELAY, (cx) => {
      if (edit !== this.editCount) return;
      cx.spawn(async (cx) => { await this.saveNow(); cx.notify(); });
    });
    cx.notify();
  }

  async saveNow() {
    if (!this.isDirty()) return;
    try {
      await this.writeNote();
      await publishNoteKeys();
      this.error = null;
    } catch (e) {
      this.error = `Couldn't save: ${e?.message ?? e}`;
    }
  }

  // The note on screen, with its terminal's names as they are now, to its file.
  async writeNote() {
    const pane = this.pane;
    const note = { pane, ...labelOf({ pane, ...this.note }), updated: Date.now(), text: this.area.value() };
    const raw = await storeNote(note, this.raw);
    if (this.pane !== pane) return; // another note was opened meanwhile
    this.raw = raw;
    this.note = raw === null ? null : note;
    this.savedText = note.text;
  }

  // ---------- List: every saved note, and deleting one ----------

  showList(cx) {
    cx.spawn(async (cx) => {
      await this.saveNow();
      this.mode = "list";
      this.notes = null;
      this.confirming = null;
      this.handle.focus();
      cx.notify();
      try {
        this.notes = await listNotes();
      } catch (e) {
        this.notes = [];
        this.error = `Couldn't read the notes: ${e?.message ?? e}`;
      }
      cx.notify();
    });
  }

  // The first press asks, the second deletes.
  pressDelete(note, cx) {
    if (this.confirming !== note.pane) {
      this.confirming = note.pane;
      return cx.notify();
    }
    this.confirming = null;
    cx.spawn(async (cx) => {
      try {
        await deleteNote(note.pane);
        await publishNoteKeys();
        this.notes = await listNotes();
      } catch (e) {
        this.error = `Couldn't delete the note: ${e?.message ?? e}`;
      }
      cx.notify();
    });
  }

  // ---------- Keys: Esc goes back from the list, else closes ----------

  closeDialog(cx) {
    cx.spawn(async () => {
      await this.saveNow();
      closeOverlay(props()?.overlay);
    });
  }

  key(e, cx) {
    if (e.key !== "escape") return;
    if (this.mode === "list") this.openNote(this.pane, cx);
    else this.closeDialog(cx);
    cx.stop_propagation();
  }

  // ---------- Draw: header, then the text area or the list, then the status line ----------

  chip(t, id, content, action) {
    return h_flex().id(id).flex_none().h(22).px(7).gap(5).items_center().rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(action).children(content);
  }

  header(t) {
    const listing = this.mode === "list";
    const label = listing || !this.pane ? "" : labelText(labelOf({ pane: this.pane, ...this.note }));
    const closed = !listing && this.pane && !findPane(this.pane);
    return h_flex().gap(8).items_center()
      .child(div().flex_none().text_size(15).font_semibold().child(listing ? "All notes" : "Session note"))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.muted).child(closed ? `${label} (closed)` : label))
      .child(listing
        ? this.chip(t, "sn-back", [svg(BACK_ICON).size(11), "Back"], (_e, cx) => this.openNote(this.pane, cx))
        : this.chip(t, "sn-list", [svg(LIST_ICON).size(11), "All notes"], (_e, cx) => this.showList(cx)))
      .child(this.chip(t, "sn-esc", ["Esc"], (_e, cx) => this.closeDialog(cx)));
  }

  editor(t) {
    if (!this.pane) return this.hint(t, "No terminal has the keyboard. Notes belong to a terminal.");
    if (!this.loaded) return this.hint(t, this.error ? "" : "Opening…");
    return Textarea.new(this.area).h(320).p(10).rounded(9).border_1().border_color(this.areaFocused ? t.accent : t.input)
      .bg(t.background).text_size(13).line_height("20px").text_color(t.foreground);
  }

  hint(t, text) {
    return div().h(320).px(10).py(8).text_size(12.5).text_color(t.dim).child(text);
  }

  row(t, note) {
    const open = findPane(note.pane);
    const asking = this.confirming === note.pane;
    return h_flex().id(`sn-row-${note.pane}`).h(48).px(10).gap(10).items_center().rounded(8).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.openNote(note.pane, cx))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(6).items_center()
          .child(div().truncate().text_size(13).text_color(open ? t.foreground : t.muted).child(labelText(labelOf(note))))
          .when(!open, (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child("closed"))))
        .child(div().truncate().text_size(11.5).text_color(t.dim).child(firstLine(note.text))))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(note.updated ? ago(note.updated) : ""))
      .child(h_flex().id(`sn-delete-${note.pane}`).flex_none().h(22).px(5).items_center().rounded(5).text_size(11)
        .text_color(asking ? t.blocked : t.dim).hover((s) => s.bg(t.raised).text_color(t.blocked))
        .on_click((_e, cx) => { cx.stop_propagation(); this.pressDelete(note, cx); })
        .child(asking ? "Delete?" : svg(DELETE_ICON).size(12)));
  }

  list(t) {
    const rows = this.notes === null ? [this.hint(t, "Reading notes…")]
      : this.notes.length ? this.notes.map((note) => this.row(t, note))
      : [this.hint(t, "No notes yet.")];
    return v_flex().id("sn-rows").h(320).min_h(0).overflow_y_scroll().children(rows);
  }

  status(t) {
    const text = this.error
      ?? (this.mode === "list" ? `Kept on this computer only, in ${notesFolder()}`
        : this.isDirty() ? "Saving…"
        : this.note?.updated ? `Saved ${ago(this.note.updated)}. Kept on this computer only.`
        : "Saved as you type. Kept on this computer only.");
    return div().pt(10).px(2).truncate().text_size(11.5).text_color(this.error ? t.blocked : t.dim).child(text);
  }

  render() {
    const t = theme();
    return v_flex().id("session-notes").track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .w_full().min_h(0).p(18).gap(12).bg(t.popover).text_color(t.foreground)
      .child(this.header(t))
      .child(this.mode === "list" ? this.list(t) : this.editor(t))
      .child(this.status(t));
  }
}
