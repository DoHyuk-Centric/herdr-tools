// Tool list: every Herdr Tools add-on installed here, in one dialog, with a
// switch to turn each on or off, what it does and its shortcut.
// Opened as a dialog (`mod.open tool-list`, or the palette's "Tools: list").
// A mod is a tool when its mod.json has a `tool` entry:
//   "tool": { "name": "Default Shell", "about": "…", "kind": "dialog" }
//   "tool": { "name": "Agents Scope", "about": "…", "kind": "block", "replaces": "agents" }
// A "dialog" tool opens from here in any layout; off takes it out of the
// command palette. A "block" tool takes the place of the mod it `replaces` in
// the layout on screen; off puts that mod back.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { readdir } from "fs/promises";
import { appHome, readTextFile, writeTextFile, layout, shared, keys, run, theme, props, closeOverlay, nextCommand } from "herdr";

const SELF = "tool-list";
const DIALOG_ICON = "mods/workspace-chrome/square.svg";
const BLOCK_ICON = "mods/workspace-chrome/panel-left.svg";
const OPEN_ICON = "mods/workspace-chrome/chevron-right.svg";
const SPINNER_ICON = "mods/workspace-chrome/spinner.svg";
// Herdr's own layouts: replaced whole on every start, so nothing is switched there.
const SHIPPED_LAYOUTS = ["main", "terminals", "win98"];
// How long a switch stays locked after its file is written, so the app has
// applied the change before the next press.
const SETTLE_MS = 600;

const modJsonPath = (mod) => `${appHome()}/mods/${mod}/mod.json`;
const layoutName = () => shared("layout") ?? "main";
const layoutPath = () => `${appHome()}/layouts/${layoutName()}.json`;
const toJson = (value) => JSON.stringify(value, null, 2) + "\n";

// ==================== Find: the installed mods that say they are tools ====================

async function readTool(folder) {
  try {
    const tool = JSON.parse(await readTextFile(modJsonPath(folder)))?.tool;
    if (!tool?.name) return null;
    const kind = tool.kind === "block" ? "block" : "dialog";
    return { mod: folder, name: String(tool.name), about: String(tool.about ?? ""), kind, replaces: tool.replaces ?? null, off: Boolean(tool.off) };
  } catch {
    return null; // no mod.json, or one that isn't JSON: not a tool
  }
}

async function findTools() {
  const folders = (await readdir(`${appHome()}/mods`)).filter((name) => !name.startsWith(".") && name !== SELF);
  const tools = (await Promise.all(folders.map(readTool))).filter(Boolean);
  return tools.sort((a, b) => a.name.localeCompare(b.name));
}

// ==================== Status: what the layout and keys.json say about a tool ====================

// True when the layout tree places this mod anywhere: a block, a pane header,
// a stack header, a floating block.
function layoutUses(node, mod) {
  if (!node || typeof node !== "object") return false;
  if (node.mod === mod) return true;
  return Object.values(node).some((child) => layoutUses(child, mod));
}

// "alt-a" reads "Alt+A".
const keyLabel = (combo) => combo.split("-").map((part) => (part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1))).join("+");

// The first key bound to the tool: one of its own commands ("<mod>.<command>").
function shortcutFor(mod) {
  const binding = keys().find((k) => typeof k.action === "string" && k.action.startsWith(`${mod}.`));
  return binding ? keyLabel(binding.keys) : null;
}

// Whether the tool is on, what to say about it, and whether its switch can be
// pressed. A dialog tool's state is in its mod.json; a block tool's is the
// layout on screen.
function statusOf(tool) {
  if (tool.kind === "dialog") return tool.off ? { on: false, text: "Off", canSwitch: true } : { on: true, text: "Any layout", canSwitch: true };
  const tree = layout();
  if (layoutUses(tree, tool.mod)) return { on: true, text: "On in this layout", canSwitch: Boolean(tool.replaces) };
  if (SHIPPED_LAYOUTS.includes(layoutName())) return { on: false, text: "Herdr's own layout", canSwitch: false };
  if (!tool.replaces || !layoutUses(tree, tool.replaces)) return { on: false, text: "Not available in this layout", canSwitch: false };
  return { on: false, text: "Off in this layout", canSwitch: true };
}

// ==================== Switch: turn a tool on or off, in its file ====================

// Renames every placement of one mod to another in a layout tree. Returns how many.
function swapMod(node, from, to) {
  if (!node || typeof node !== "object") return 0;
  let swapped = 0;
  if (node.mod === from) {
    node.mod = to;
    swapped++;
  }
  for (const child of Object.values(node)) swapped += swapMod(child, from, to);
  return swapped;
}

// A block tool: in the layout file on screen, the tool takes the place of the
// mod it replaces, or gives it back.
async function switchBlockTool(tool, on) {
  const before = await readTextFile(layoutPath());
  const tree = JSON.parse(before);
  const [from, to] = on ? [tool.replaces, tool.mod] : [tool.mod, tool.replaces];
  if (!swapMod(tree, from, to)) throw new Error(`the ${layoutName()} layout has no "${from}" block`);
  await writeTextFile(layoutPath(), toJson(tree), before);
}

// A dialog tool: off moves its palette entries aside inside its own mod.json
// (the palette reads that file each time it opens); on moves them back.
async function switchDialogTool(tool, on) {
  const before = await readTextFile(modJsonPath(tool.mod));
  const json = JSON.parse(before);
  if (on) {
    if (json.tool.palette) json.palette = json.tool.palette;
    delete json.tool.palette;
    delete json.tool.off;
  } else {
    if (json.palette) json.tool.palette = json.palette;
    delete json.palette;
    json.tool.off = true;
  }
  await writeTextFile(modJsonPath(tool.mod), toJson(json), before);
}

// Resolves after ms, on a timer of the task that asks.
const pause = (cx, ms) => new Promise((resolve) => cx.timer.after(ms, () => resolve()));

// ==================== View: the dialog ====================

export default class ToolList extends View {
  init(_props, cx) {
    this.prepareState(cx);
    this.loadTools(cx);
    this.listenForCommands(cx);
  }

  // ---------- Prepare: empty state and the keyboard ----------

  prepareState(cx) {
    this.tools = null; // null while reading
    this.error = null;
    this.cursor = 0;
    this.switching = null; // { mod, on } while a switch is being applied: the lock
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  // ---------- Load: the tools in mods/ ----------

  loadTools(cx) {
    cx.spawn(async (cx) => {
      try {
        this.tools = await findTools();
      } catch (e) {
        this.tools = [];
        this.error = `Couldn't read the mods folder: ${e?.message ?? e}`;
      }
      cx.notify();
    });
  }

  // ---------- Commands: "tool-list.toggle-<mod>" presses that tool's switch ----------

  // Only while the list is open, and through the same lock as a click.
  listenForCommands(cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        const tool = command.startsWith("toggle-") && this.tools?.find((x) => x.mod === command.slice("toggle-".length));
        if (tool) this.toggle(tool, cx);
      }
    });
  }

  // ---------- Switch: one press at a time, until the change has landed ----------

  // Every press while a switch is in flight is dropped, whichever tool it is
  // for: two tools can share one layout file. The file write itself is refused
  // if the file changed since it was read, and the switch is redrawn from the
  // files afterwards, never from the press, so the two can't drift apart.
  toggle(tool, cx) {
    const status = statusOf(tool);
    if (this.switching || !status.canSwitch) return;
    this.switching = { mod: tool.mod, on: !status.on };
    this.error = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await (tool.kind === "block" ? switchBlockTool(tool, !status.on) : switchDialogTool(tool, !status.on));
        this.tools = await findTools();
        await pause(cx, SETTLE_MS);
      } catch (e) {
        this.error = `Couldn't switch ${tool.name}: ${e?.message ?? e}`;
      }
      this.switching = null;
      cx.notify();
    });
  }

  // ---------- Act: open a dialog tool, close the list ----------

  close() {
    closeOverlay(props()?.overlay);
  }

  open(tool) {
    if (tool?.kind !== "dialog" || tool.off || this.switching) return;
    this.close();
    run("mod.open", { name: tool.mod });
  }

  key(e, cx) {
    const count = this.tools?.length ?? 0;
    if (e.key === "escape") this.close();
    else if (e.key === "down" && count) this.cursor = (this.cursor + 1) % count;
    else if (e.key === "up" && count) this.cursor = (this.cursor - 1 + count) % count;
    else if (e.key === "enter" && count) this.open(this.tools[this.cursor]);
    else if (e.key === "space" && count) this.toggle(this.tools[this.cursor], cx);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  // ---------- Draw: header, one row per tool, the layout line ----------

  header(t) {
    return h_flex().items_center()
      .child(div().flex_1().text_size(15).font_semibold().child("Tools"))
      .child(div().id("tl-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => this.close()).child("Esc"));
  }

  chip(t, text, color) {
    return div().flex_none().px(7).h(20).flex().items_center().rounded(5).bg(t.raised).text_size(11).text_color(color).child(text);
  }

  // The switch at the right end of a row. While a change is being applied it shows
  // where it is going, with a spinner in the knob, and takes no presses.
  toggleSwitch(t, tool, status, index) {
    const applying = this.switching?.mod === tool.mod;
    const on = applying ? this.switching.on : status.on;
    const usable = status.canSwitch && !this.switching;
    const knob = div().flex_none().size(14).rounded(7).bg(on ? t.accent_foreground : t.muted).flex().items_center().justify_center()
      .when(applying, (el) => el.child(svg(SPINNER_ICON).size(10).text_color(on ? t.accent : t.background).spin(900)));
    return h_flex().id(`tl-switch-${tool.mod}`).flex_none().w(32).h(18).px(2).items_center().rounded(9)
      .bg(on ? t.accent : t.raised).border_1().border_color(on ? t.accent : t.input)
      .when(on, (el) => el.justify_end())
      .when(!status.canSwitch, (el) => el.opacity(0.4))
      .when(usable, (el) => el.cursor_pointer())
      .on_click((_e, cx) => { this.cursor = index; this.toggle(tool, cx); cx.notify(); })
      .child(knob);
  }

  // The row before its switch: what the tool is, and the click that opens it.
  rowBody(t, tool, status, index) {
    const shortcut = shortcutFor(tool.mod);
    const opens = tool.kind === "dialog" && !tool.off;
    return h_flex().id(`tl-body-${tool.mod}`).flex_1().min_w(0).gap(10).items_center()
      .when(opens, (el) => el.cursor_pointer())
      .on_click((_e, cx) => { this.cursor = index; this.open(tool); cx.notify(); })
      .child(svg(tool.kind === "dialog" ? DIALOG_ICON : BLOCK_ICON).flex_none().size(15).text_color(status.on ? t.foreground : t.dim))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(13).text_color(status.on ? t.foreground : t.muted).child(tool.name))
        .child(div().text_size(11.5).line_height("16px").text_color(t.dim).child(tool.about)))
      .when(Boolean(shortcut), (el) => el.child(this.chip(t, shortcut, t.muted)))
      .child(this.chip(t, status.text, status.on ? t.foreground : t.dim))
      .child(opens ? svg(OPEN_ICON).flex_none().size(12).text_color(t.dim) : div().flex_none().w(12));
  }

  row(t, tool, index) {
    const status = statusOf(tool);
    return h_flex().id(`tl-row-${tool.mod}`).min_h(52).px(10).py(8).gap(12).items_center().rounded(8)
      .when(index === this.cursor, (el) => el.bg(t.hover))
      .hover((s) => s.bg(t.hover))
      .child(this.rowBody(t, tool, status, index))
      .child(this.toggleSwitch(t, tool, status, index));
  }

  rows(t) {
    if (this.tools === null) return [div().px(10).py(8).text_size(12.5).text_color(t.dim).child("Looking for tools…")];
    if (!this.tools.length) return [div().px(10).py(8).text_size(12.5).text_color(t.dim).child("No tools installed.")];
    return this.tools.map((tool, index) => this.row(t, tool, index));
  }

  footer(t) {
    const text = this.error ?? `Layout on screen: ${layoutName()}`;
    return div().pt(12).px(10).text_size(11.5).text_color(this.error ? t.blocked : t.dim).child(text);
  }

  render() {
    const t = theme();
    return v_flex().id("tool-list").track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .w_full().min_h(0).p(18).bg(t.popover).text_color(t.foreground)
      .child(this.header(t))
      .child(div().pt(6).pb(12).text_size(12.8).line_height("19px").text_color(t.muted)
        .child("The Herdr Tools installed on this computer. Switch one off to put Herdr's own back. Tools that are part of a layout switch for the layout on screen."))
      .child(v_flex().id("tl-list").max_h(400).min_h(0).flex_shrink(1).overflow_y_scroll().children(this.rows(t)))
      .child(this.footer(t));
  }
}
