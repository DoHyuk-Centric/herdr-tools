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

Plus one row for the tool in the table of `README.md` and `README.ko.md`.

## Before opening the PR

- `herdr-app check <tool>/mods/<tool>` passes.
- The tool's README names the Herdr app version it was built on.

---

## 한국어

- **도구 1개당 PR 1개.** PR 하나는 도구 하나만 추가하거나 고칩니다. 여러 도구를 한 PR에 묶지 않습니다.
- **브랜치.** 도구 브랜치는 `dev`를 대상으로 PR을 엽니다. `dev`는 릴리스할 준비가 되면 `main`에 합칩니다.
- **도구 1개당 폴더 1개.** 도구는 저장소 루트의 `<도구>/`에 두고, Herdr 기본 mod는 고치지 않습니다.
- **PR에 담는 것.** 위 구조의 도구 폴더와, `README.md`·`README.ko.md` 표의 한 줄입니다.
- **PR을 열기 전에.** `herdr-app check <도구>/mods/<도구>`가 통과해야 하고, 도구 README에 기준 Herdr 앱 버전을 적습니다.
