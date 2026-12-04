# Contributing

## Rules

- **One tool, one PR.** A PR adds or changes a single tool. Don't bundle several tools together.
- **Branches.** Tool branches are opened against `dev`. `dev` is merged into `main` when it's ready to release.
- **One folder per tool.** A tool lives in `<tool>/` at the repo root and never edits a shipped Herdr mod.

## What a tool PR contains

```
<tool>/
  README.md        what it does and how to install it
  README.ko.md     the same in Korean
  RECIPE.md        the brief an agent can rebuild it from
  preview.png      what it looks like
  keys.json        the shortcuts it expects (optional)
  mods/<tool>/     the mod itself
```

Plus one row for the tool in the table of `README.md` and `README.ko.md`, and the rebuilt `tools.json`.

To try your tool through Tool List's Get tools view before it is merged, point the installed Tool List at your branch: set `"source"` in the `tool` entry of `~/.config/herdr-app/mods/tool-list/mod.json` to `https://raw.githubusercontent.com/<you>/herdr-tools/<branch>`.

## Before opening the PR

- `herdr-app check <tool>/mods/<tool>` passes.
- `mods/` has a mod named like the tool's folder, and every mod's `mod.json` has a `tool` entry (`name`, `about`, `kind`, `replaces` for a layout tool, and `reaches` if it runs programs, goes online or writes outside the app folder).
- `tools.json` is rebuilt: `npm run catalog` (Node 22 or later, nothing to install). `npm run check` passes; CI runs it on every PR.
- The tool's README names the Herdr app version it was built on.

---

## 한국어

- **도구 1개당 PR 1개.** PR 하나는 도구 하나만 추가하거나 고칩니다. 여러 도구를 한 PR에 묶지 않습니다.
- **브랜치.** 도구 브랜치는 `dev`를 대상으로 PR을 엽니다. `dev`는 릴리스할 준비가 되면 `main`에 합칩니다.
- **도구 1개당 폴더 1개.** 도구는 저장소 루트의 `<도구>/`에 두고, Herdr 기본 mod는 고치지 않습니다.
- **PR에 담는 것.** 위 구조의 도구 폴더와, `README.md`·`README.ko.md` 표의 한 줄입니다.
- **PR을 열기 전에.** `herdr-app check <도구>/mods/<도구>`가 통과해야 하고, 도구 README에 기준 Herdr 앱 버전을 적습니다. `mods/`에는 도구 폴더와 같은 이름의 mod가 있어야 하고, 모든 mod의 `mod.json`에 `tool` 항목(`name`, `about`, `kind`, 레이아웃 도구는 `replaces`, 프로그램 실행·네트워크·앱 폴더 밖 쓰기가 있으면 `reaches`)을 넣습니다. `npm run catalog`로 `tools.json`을 다시 만들고(Node 22 이상, 설치할 것 없음) `npm run check`가 통과해야 합니다. CI가 PR마다 이 검사를 돌립니다.
