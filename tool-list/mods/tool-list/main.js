// Tool list: the Herdr Tools add-ons, in one dialog with two views.
// "Installed": every tool on this computer, with a switch to turn each on or
// off, what it does and its shortcut. "Get tools": every tool the repository
// offers, with a button to install, update or remove it.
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
import { appHome, readTextFile, writeTextFile, layout, layouts, shared, keys, run, theme, props, closeOverlay, nextCommand, checking } from "herdr";
import { turnOff, turnOn, keyLabel, layoutUses, swapMod } from "./catalog.js";
import { SHIPPED_LAYOUTS, fetchCatalog, readStates, installTool, removeTool } from "./installer.js";

const SELF = "tool-list";
const DIALOG_ICON = "mods/workspace-chrome/square.svg";
const BLOCK_ICON = "mods/workspace-chrome/panel-left.svg";
const OPEN_ICON = "mods/workspace-chrome/chevron-right.svg";
const SPINNER_ICON = "mods/workspace-chrome/spinner.svg";
const REMOVE_ICON = "mods/workspace-chrome/x.svg";
const DONE_ICON = "mods/workspace-chrome/check.svg";
// How long the dialog stays locked after a file is written, so the app has
// applied the change before the next press.
const SETTLE_MS = 600;
const INTRO = {
  installed: "The Herdr Tools installed on this computer. Switch one off to put Herdr's own back. Tools that are part of a layout switch for the layout on screen.",
  catalog: "Every tool in the Herdr Tools repository. Installing downloads its files from GitHub into mods/, adds its shortcut and, in a layout of your own, switches it on.",
};

const modJsonPath = (mod) => `${appHome()}/mods/${mod}/mod.json`;
const layoutName = () => shared("layout") ?? "main";
const layoutPath = () => `${appHome()}/layouts/${layoutName()}.json`;
const onShippedLayout = () => SHIPPED_LAYOUTS.includes(layoutName());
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

// True when the key opens the mod as a dialog or runs one of its own commands.
function runsMod(action, mod) {
  if (typeof action === "string") return action.startsWith(`${mod}.`) || action === `mod.open:${mod}`;
  return action?.command === "mod.open" && action?.args?.name === mod;
}

// The first key bound to the tool.
function shortcutFor(mod) {
  const binding = keys().find((k) => runsMod(k.action, mod));
  return binding ? keyLabel(binding.keys) : null;
}

// Whether the tool is on, what to say about it, and whether its switch can be
// pressed. A dialog tool's state is in its mod.json; a block tool's is the
// layout on screen.
function statusOf(tool) {
  if (tool.kind === "dialog") return tool.off ? { on: false, text: "Off", canSwitch: true } : { on: true, text: "Any layout", canSwitch: true };
  const tree = layout();
  if (layoutUses(tree, tool.mod)) return { on: true, text: "On in this layout", canSwitch: Boolean(tool.replaces) };
  if (onShippedLayout()) return { on: false, text: "Herdr's own layout", canSwitch: false };
  if (!tool.replaces || !layoutUses(tree, tool.replaces)) return { on: false, text: "Not available in this layout", canSwitch: false };
  return { on: false, text: "Off in this layout", canSwitch: true };
}

// What a catalog tool's row offers, from its state on this computer.
function offerOf(tool, state) {
  if (state === "absent") return { action: "Install", note: null, removable: false };
  if (state === "changed") return { action: "Update", note: null, removable: tool.id !== SELF };
  if (state === "taken") return { action: null, note: "Name taken", removable: false };
  return { action: null, note: "Installed", removable: tool.id !== SELF };
}

// ==================== Switch: turn a tool on or off, in its file ====================

// A block tool: in the layout file on screen, the tool takes the place of the
// mod it replaces, or gives it back.
async function switchBlockTool(tool, on) {
  const before = await readTextFile(layoutPath());
  const tree = JSON.parse(before);
  const [from, to] = on ? [tool.replaces, tool.mod] : [tool.mod, tool.replaces];
  if (!swapMod(tree, from, to)) throw new Error(`the ${layoutName()} layout has no "${from}" block`);
  await writeTextFile(layoutPath(), toJson(tree), before);
}

// A dialog tool: off moves its palette entries aside inside its own mod.json; on moves them back.
async function switchDialogTool(tool, on) {
  const before = await readTextFile(modJsonPath(tool.mod));
  const json = JSON.parse(before);
  await writeTextFile(modJsonPath(tool.mod), toJson(on ? turnOn(json) : turnOff(json)), before);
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
    this.view = "installed"; // or "catalog"
    this.tools = null; // the installed tools; null while reading
    this.catalog = null; // { source, tools } once downloaded
    this.states = {}; // each catalog tool's state here
    this.catalogError = null;
    this.loadingCatalog = false;
    this.cursor = 0;
    this.busy = null; // { key, on? } while a change is being applied: the lock
    this.asking = null; // the tool whose Remove was pressed once
    this.message = null; // what the last install or removal did
    this.error = null;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  // ---------- Load: the tools in mods/ ----------

  // With nothing installed there is nothing to switch: the dialog starts on "Get tools".
  loadTools(cx) {
    cx.spawn(async (cx) => {
      try {
        this.tools = await findTools();
      } catch (e) {
        this.tools = [];
        this.error = `Couldn't read the mods folder: ${e?.message ?? e}`;
      }
      if (!this.tools.length && !this.error && !checking()) this.show("catalog", cx);
      cx.notify();
    });
  }

  // ---------- Load: the tools the repository offers ----------

  // Asked for only when "Get tools" is shown: the Installed view never goes online.
  loadCatalog(cx) {
    if (this.loadingCatalog || checking()) return;
    this.loadingCatalog = true;
    this.catalogError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const catalog = await fetchCatalog();
        this.states = await readStates(catalog.tools);
        this.catalog = catalog;
      } catch (e) {
        this.catalogError = `Couldn't get the tool list: ${e?.message ?? e}`;
      }
      this.loadingCatalog = false;
      cx.notify();
    });
  }

  show(view, cx) {
    this.view = view;
    this.cursor = 0;
    this.asking = null;
    if (view === "catalog" && !this.catalog) this.loadCatalog(cx);
  }

  // ---------- Commands: the dialog's buttons, by name ----------

  // Only while the list is open, and through the same lock as a click:
  // "toggle-<mod>", "install-<tool>", "remove-<tool>", "get" and "installed".
  listenForCommands(cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        this.runCommand(await nextCommand(), cx);
        cx.notify();
      }
    });
  }

  runCommand(command, cx) {
    const [verb, name] = [command.split("-")[0], command.slice(command.indexOf("-") + 1)];
    const offered = this.catalog?.tools.find((tool) => tool.id === name);
    if (command === "get") this.show("catalog", cx);
    else if (command === "installed") this.show("installed", cx);
    else if (verb === "toggle") this.toggle(this.tools?.find((tool) => tool.mod === name), cx);
    else if (verb === "install" && offered) this.install(offered, cx);
    else if (verb === "remove" && offered) this.remove(offered, cx);
  }

  // ---------- Lock: one change at a time, until it has landed ----------

  // Every press while a change is in flight is dropped, whichever tool it is
  // for: two tools can share one layout file. Each file write is refused if
  // the file changed since it was read, and the rows are redrawn from the
  // files afterwards, never from the press, so the two can't drift apart.
  change(busy, failure, work, cx) {
    if (this.busy) return;
    this.busy = busy;
    this.asking = null;
    this.error = null;
    this.message = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await work(cx);
        await this.reread();
        await pause(cx, SETTLE_MS);
      } catch (e) {
        this.error = `${failure}: ${e?.message ?? e}`;
      }
      this.busy = null;
      cx.notify();
    });
  }

  async reread() {
    this.tools = await findTools();
    if (this.catalog) this.states = await readStates(this.catalog.tools);
  }

  // ---------- Switch: turn an installed tool on or off ----------

  toggle(tool, cx) {
    const status = tool && statusOf(tool);
    if (!status?.canSwitch) return;
    const flip = () => (tool.kind === "block" ? switchBlockTool(tool, !status.on) : switchDialogTool(tool, !status.on));
    this.change({ key: tool.mod, on: !status.on }, `Couldn't switch ${tool.name}`, flip, cx);
  }

  // ---------- Install, update, remove: a tool of the repository ----------

  install(tool, cx) {
    const state = this.states[tool.id];
    if (state !== "absent" && state !== "changed") return;
    const done = state === "absent" ? "installed" : "updated";
    this.change({ key: tool.id }, `Couldn't ${state === "absent" ? "install" : "update"} ${tool.name}`, async () => {
      const notes = await installTool(this.catalog.source, tool, layoutName());
      this.message = [`${tool.name} ${done}.`, ...notes].join(" ");
    }, cx);
  }

  // The first press asks, the second removes.
  pressRemove(tool, cx) {
    if (this.busy) return;
    if (this.asking === tool.id) this.remove(tool, cx);
    else this.asking = tool.id;
  }

  remove(tool, cx) {
    if (!offerOf(tool, this.states[tool.id]).removable) return;
    this.change({ key: tool.id }, `Couldn't remove ${tool.name}`, async (cx) => {
      await removeTool(tool, () => pause(cx, SETTLE_MS));
      this.message = `${tool.name} removed. Anything it saved is still there.`;
    }, cx);
  }

  // ---------- Layout: a copy of Herdr's own, for layout tools ----------

  // Herdr's own layouts can't hold a tool. "<name>-custom" is the person's
  // copy: made the first time, shown again after that.
  useOwnLayout() {
    if (this.busy || !onShippedLayout()) return;
    const own = `${layoutName()}-custom`;
    if (layouts().includes(own)) run("layout.switch", { name: own });
    else run("layout.clone", { name: layoutName(), as: own });
  }

  // ---------- Act: open a dialog tool, close the list ----------

  close() {
    closeOverlay(props()?.overlay);
  }

  open(tool) {
    if (tool?.kind !== "dialog" || tool.off || this.busy) return;
    this.close();
    run("mod.open", { name: tool.mod });
  }

  rowCount() {
    return (this.view === "installed" ? this.tools?.length : this.catalog?.tools.length) ?? 0;
  }

  // Enter on the keyboard row: open an installed tool, or install or update an offered one.
  pressEnter(cx) {
    if (this.view === "installed") this.open(this.tools[this.cursor]);
    else this.install(this.catalog.tools[this.cursor], cx);
  }

  key(e, cx) {
    const count = this.rowCount();
    if (e.key === "escape") this.close();
    else if (e.key === "tab" || e.key === "left" || e.key === "right") this.show(this.view === "installed" ? "catalog" : "installed", cx);
    else if (e.key === "down" && count) this.cursor = (this.cursor + 1) % count;
    else if (e.key === "up" && count) this.cursor = (this.cursor - 1 + count) % count;
    else if (e.key === "enter" && count) this.pressEnter(cx);
    else if (e.key === "space" && count && this.view === "installed") this.toggle(this.tools[this.cursor], cx);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  // ---------- Draw: header and the two view tabs ----------

  header(t) {
    return h_flex().items_center()
      .child(div().flex_1().text_size(15).font_semibold().child("Tools"))
      .child(div().id("tl-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => this.close()).child("Esc"));
  }

  tab(t, view, label) {
    const shown = this.view === view;
    return div().id(`tl-tab-${view}`).px(10).h(26).flex().items_center().rounded(6).text_size(12).cursor_pointer()
      .bg(shown ? t.raised : t.popover).text_color(shown ? t.foreground : t.muted)
      .hover((s) => s.text_color(t.foreground))
      .on_click((_e, cx) => { this.show(view, cx); cx.notify(); })
      .child(label);
  }

  tabs(t) {
    const installed = this.tools?.length ? `Installed (${this.tools.length})` : "Installed";
    return h_flex().pt(10).gap(4).child(this.tab(t, "installed", installed)).child(this.tab(t, "catalog", "Get tools"));
  }

  chip(t, text, color) {
    return div().flex_none().px(7).h(20).flex().items_center().rounded(5).bg(t.raised).text_size(11).text_color(color).child(text);
  }

  hint(t, text) {
    return div().px(10).py(8).text_size(12.5).text_color(t.dim).child(text);
  }

  // ---------- Draw: the Installed view, one row per tool with its switch ----------

  // The switch at the right end of a row. While a change is being applied it shows
  // where it is going, with a spinner in the knob, and takes no presses.
  toggleSwitch(t, tool, status, index) {
    const applying = this.busy?.key === tool.mod;
    const on = applying ? this.busy.on : status.on;
    const usable = status.canSwitch && !this.busy;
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

  installedRows(t) {
    if (this.tools === null) return [this.hint(t, "Looking for tools…")];
    if (!this.tools.length) return [this.hint(t, "No tools installed. Get tools lists the ones you can add.")];
    return this.tools.map((tool, index) => this.row(t, tool, index));
  }

  // ---------- Draw: the Get tools view, one row per tool with its button ----------

  // Install or Update: a filled button. While it is applied it holds a spinner.
  actionButton(t, tool, offer, index) {
    const applying = this.busy?.key === tool.id;
    return h_flex().id(`tl-action-${tool.id}`).flex_none().h(24).px(10).gap(6).items_center().rounded(6).text_size(11.5)
      .bg(t.solid).text_color(t.solid_foreground)
      .when(!this.busy, (el) => el.cursor_pointer())
      .when(Boolean(this.busy) && !applying, (el) => el.opacity(0.4))
      .on_click((_e, cx) => { this.cursor = index; this.install(tool, cx); cx.notify(); })
      .when(applying, (el) => el.child(svg(SPINNER_ICON).size(11).text_color(t.solid_foreground).spin(900)))
      .child(offer.action);
  }

  // Remove: an x that asks "Remove?" on the first press.
  removeButton(t, tool) {
    const asking = this.asking === tool.id;
    return h_flex().id(`tl-remove-${tool.id}`).flex_none().h(22).px(5).items_center().rounded(5).text_size(11)
      .text_color(asking ? t.blocked : t.dim).hover((s) => s.bg(t.raised).text_color(t.blocked))
      .when(!this.busy, (el) => el.cursor_pointer())
      .on_click((_e, cx) => { this.pressRemove(tool, cx); cx.notify(); })
      .child(asking ? "Remove?" : svg(REMOVE_ICON).size(12));
  }

  offerText(t, tool, installed) {
    return v_flex().flex_1().min_w(0).gap(2)
      .child(div().text_size(13).text_color(installed ? t.foreground : t.muted).child(tool.name))
      .child(div().text_size(11.5).line_height("16px").text_color(t.dim).child(tool.about ?? ""))
      .when(Boolean(tool.reaches), (el) => el.child(div().text_size(11).line_height("15px").text_color(t.muted).child(tool.reaches)));
  }

  offerRow(t, tool, index) {
    const state = this.states[tool.id];
    const offer = offerOf(tool, state);
    const applying = this.busy?.key === tool.id;
    return h_flex().id(`tl-offer-${tool.id}`).min_h(52).px(10).py(8).gap(10).items_center().rounded(8)
      .when(index === this.cursor, (el) => el.bg(t.hover))
      .hover((s) => s.bg(t.hover))
      .child(svg(state === "current" ? DONE_ICON : DIALOG_ICON).flex_none().size(15).text_color(state === "absent" ? t.dim : t.foreground))
      .child(this.offerText(t, tool, state !== "absent"))
      .when(Boolean(offer.note), (el) => el.child(this.chip(t, offer.note, t.dim)))
      .when(Boolean(offer.action), (el) => el.child(this.actionButton(t, tool, offer, index)))
      .when(applying && !offer.action, (el) => el.child(svg(SPINNER_ICON).flex_none().size(12).text_color(t.dim).spin(900)))
      .when(offer.removable && !applying, (el) => el.child(this.removeButton(t, tool)));
  }

  retry(t) {
    return h_flex().px(10).py(8).gap(10).items_center()
      .child(div().flex_1().min_w(0).text_size(12.5).line_height("18px").text_color(t.blocked).child(this.catalogError))
      .child(div().id("tl-retry").flex_none().px(8).h(22).flex().items_center().rounded(5).bg(t.raised).text_size(11).cursor_pointer()
        .hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.loadCatalog(cx)).child("Try again"));
  }

  catalogRows(t) {
    if (this.catalogError) return [this.retry(t)];
    if (!this.catalog) return [this.hint(t, "Getting the tool list from GitHub…")];
    return this.catalog.tools.map((tool, index) => this.offerRow(t, tool, index));
  }

  // ---------- Draw: the bottom line ----------

  // On one of Herdr's own layouts, the way to a layout that can hold tools.
  ownLayoutLink(t) {
    const own = `${layoutName()}-custom`;
    return div().id("tl-own-layout").flex_none().px(8).h(22).flex().items_center().rounded(5).bg(t.raised).text_size(11).text_color(t.foreground).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_click(() => this.useOwnLayout())
      .child(layouts().includes(own) ? `Switch to ${own}` : "Make my own copy");
  }

  footer(t) {
    const layoutLine = onShippedLayout() ? `Layout on screen: ${layoutName()} (Herdr's own; layout tools need yours)` : `Layout on screen: ${layoutName()}`;
    const text = this.error ?? this.message ?? layoutLine;
    return h_flex().pt(12).px(10).gap(10).items_center()
      .child(div().flex_1().min_w(0).text_size(11.5).line_height("16px").text_color(this.error ? t.blocked : this.message ? t.foreground : t.dim).child(text))
      .when(onShippedLayout() && !this.error && !this.message, (el) => el.child(this.ownLayoutLink(t)));
  }

  render() {
    const t = theme();
    return v_flex().id("tool-list").track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .w_full().min_h(0).p(18).bg(t.popover).text_color(t.foreground)
      .child(this.header(t))
      .child(this.tabs(t))
      .child(div().pt(8).pb(12).text_size(12.8).line_height("19px").text_color(t.muted).child(INTRO[this.view]))
      .child(v_flex().id("tl-list").max_h(400).min_h(0).flex_shrink(1).overflow_y_scroll()
        .children(this.view === "installed" ? this.installedRows(t) : this.catalogRows(t)))
      .child(this.footer(t));
  }
}
