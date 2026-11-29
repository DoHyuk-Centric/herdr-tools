# Agents Scope

The Agents list in the left sidebar, limited to the space you're in, with a switch to see every space, a quiet bar for news from other spaces, and the task name first on every row. It looks like the shipped Agents list.

![Agents Scope](preview.png)

## What you see

- **Header** (41px tall, 16px side padding): "Agents" on the left in 11.5px medium `dim`. On the right, a two-segment switch and then the shipped sort icon (clock or layers, 14px).
  - The switch is a 20px-tall pill on `raised` with 2px padding and radius 6. Its two segments are icon + count, left to right: `files.svg` (all spaces) and `folder.svg` (this space, the default), 12px icons, 11px count in `dim`, each 16px tall with 5px side padding and radius 4. The active segment sits on `selected` with a `foreground` icon; the other is `dim` and turns `foreground` on hover. Tooltips: "All spaces (Alt+A)", "This space (Alt+A)".
- **List**: exactly the shipped list (Priority sections Needs you / Done / Working / Idle, or Grouped by space headers; pinned group first; sub-agent trees; fold chevrons), filtered by the scope.
- **Rows**: the task name first in `foreground` (`muted` when idle and not focused). It truncates and keeps the width. In all-spaces scope with Priority sort or a pinned row, `· space` trails in `dim`, at most 90px wide. In this-space scope no space name is shown.
- **Other spaces bar** (only in this-space scope and only when some other space has a blocked or done agent): 30px tall, 8px margin, radius 8, 1px `border`, 11.5px `dim` text: "Other spaces", then `! N need you` in `blocked` and/or `● N done` in `done`, a spacer, and a chevron-right (11px).
- Empty this-space scope with agents elsewhere: "No agents in this space." in 12px `dim`.

## How it behaves

- This-space scope (default) keeps only agents whose `space` equals `focused().space`; switching spaces in the Spaces list changes the list at once. All-spaces scope shows every agent.
- Clicking a segment sets the scope. Clicking the Other spaces bar sets all spaces. Alt+A, or the palette entry "Agents: this space / all spaces", toggles.
- Status marks are the shipped ones: working spinner, blocked "Needs you" badge (or "!" where a header already says it), done filled dot, idle ring.
- Navigation order (`setAgentOrder`) follows what's shown.

## Built from

- A clone of the shipped `agents` mod (`mod.clone {name: "agents", as: "agents-scope"}`), placed by a cloned `main` layout whose Agents block has `content.mod = "agents-scope"`.
- Scope lives in shared state `agents-scope.scope` (`"space"` | `"all"`).
- Filtering happens after state tracking and sub-agent nesting, which still use the full `agents()` list, so times and trees stay right.
- `nextCommand()` loop in `init` handles `toggle-scope` from `keys.json` (`"alt-a": "agents-scope.toggle-scope"`) and the `mod.json` palette entry.
- Icons come from `mods/workspace-chrome/` (`folder.svg`, `files.svg`, `chevron-right.svg`, `spinner.svg`, sort icons).

## Watch out

- The header, the sort popup and the self-opening overlay must use the clone's name (`agents-scope`), not `agents`.
- Keep filtering after `track()` and the `nested` computation, or switching scope resets "time since" and orphans sub-agents.
- The Other spaces bar counts top-level agents only, not sub-agents.
- `focused()` can be null (during `herdr-app check`); then the list shows all agents.

## Done when

- `herdr-app check mods/agents-scope` passes.
- With agents in two spaces, this-space scope shows only the selected space's agents, and selecting another space swaps the list.
- The switch counts match the list lengths for each scope.
- An agent finishing in another space makes the Other spaces bar appear; clicking it switches to all spaces.
- Alt+A toggles the scope.
