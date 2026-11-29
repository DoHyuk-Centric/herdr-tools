# Agents Scope for the Herdr app

The Herdr app's Agents list, filtered to the space you're in, with the task name up front. It keeps the shipped look: same rows, colors, status marks and sort menu.

![Before and after](docs/before-after.png)

## What it adds

- **Scope switch** in the Agents header: two small icons, each with its agent count. On the left, stacked files (all spaces) show every agent. On the right, the folder (this space) shows only the agents of the space selected in Spaces and follows you as you switch spaces; it's the default. Hover for a label.
- **Other spaces bar.** While you're on this space, a line at the bottom tells you when an agent elsewhere needs you or has finished (`● 1 need you  ● 2 done`). Click it to switch to all spaces. When nothing elsewhere needs you, the bar stays hidden.
- **Task name first.** Rows read `task · space` instead of `space · task`, so the task name isn't the part that gets cut off. On this space the space name is dropped entirely.
- **Alt+A** and a command palette entry (`Agents: this space / all spaces`) switch between the two scopes.

Everything else (Priority and Grouped sorting, pinning, sub-agent trees, the collapsed rail) works as in the shipped `agents` mod.

## Install

Requires the Herdr desktop app (built from `agents` mod 0.1.18). The app folder is `~/.config/herdr-app` (on Windows `C:\Users\<you>\.config\herdr-app`).

1. Copy `mods/agents-scope/` into `~/.config/herdr-app/mods/`.
2. Make your own copy of the main layout and point its Agents block at this mod:

   ```sh
   herdr-app do layout.clone '{"name":"main","as":"main-scope"}'
   ```

   In `~/.config/herdr-app/layouts/main-scope.json`, change `"mod": "agents"` to `"mod": "agents-scope"`. (If you already use your own layout, make that change there instead.)
3. Optional, for the shortcut: add this to the `"global"` section of `~/.config/herdr-app/keys.json`:

   ```json
   "alt-a": "agents-scope.toggle-scope"
   ```

   Note: once you edit `keys.json`, Herdr treats the whole file as yours and stops adding new default shortcuts to it.
4. Check it: `herdr-app check ~/.config/herdr-app/mods/agents-scope`

To go back, switch to the `main` layout (`Ctrl+Shift+L`) or delete the files. The shipped `agents` mod is never touched.

## Notes

- This is a copy of the shipped `agents` mod, so it doesn't pick up future updates to that mod automatically.
- The scope is stored in shared state under `agents-scope.scope` (`"space"` or `"all"`; default `"space"`).
- The "Other spaces" bar counts top-level agents only.

## License

Apache-2.0, like the Herdr app it is derived from. `mods/agents-scope/main.js` is a modified copy of the Herdr app's `agents` mod; the changes are listed at the top of the file.

---

### 한국어 요약

Herdr 데스크톱 앱의 Agents 목록에 Space 범위 아이콘 스위치(왼쪽 겹친 문서: 전체, 오른쪽 폴더: 지금 Space)를 더한 mod입니다. 지금 고른 Space의 에이전트만 보거나 전체를 볼 수 있습니다. 다른 Space에서 나를 기다리거나 끝난 에이전트가 있으면 맨 아래 알림 줄로 알려 주고, 행은 작업명을 먼저 보여 줍니다. 기본 디자인은 그대로입니다. 설치는 위 Install 절을 따르면 됩니다.
