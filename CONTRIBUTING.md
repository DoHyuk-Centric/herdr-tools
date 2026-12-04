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

## What is checked

Every pull request runs these on GitHub. They run the same on your computer (Node 22 or later; `npm ci --prefix ci` once):

| Command | What it checks | Needs Herdr |
|---|---|---|
| `node ci/verify.mjs` | The tool folder's layout, shortcuts that clash between tools, what each mod can reach (against `ci/capabilities.json`), hidden characters, unsafe icons, secrets | no |
| `npm test --prefix ci` | The checks themselves, and Session Notes' file code | no |
| `node ci/herdr/compat.mjs` | The locked Herdr version against the tools: changes in copied mods, removed functions and icons, default keys, install steps | no |
| `node ci/herdr/check.mjs` | `herdr-app check` for every mod, and that the app commands the tools name exist | yes |
| `node ci/herdr/typecheck.mjs` | The tools' code against the app's own types (run `check.mjs` first) | yes |
| `node ci/e2e/run.mjs` | The user scenarios in a real window with a home and a core of its own. It opens a window and types into it; `E2E_KEYBOARD=off` skips the typing | yes |

- **A mod's reach.** `ci/capabilities.json` lists what each mod can reach: programs (`exec`), herdr-core (`hc`), the network, files, app commands, hosts. Giving a mod a new reach means changing that file in the same pull request (`node ci/verify.mjs --write-capabilities` rewrites it) and saying why. `eval`, `Function`, dynamic `import()`, `globalThis` and passing `exec` or `run` around are refused.
- **The Herdr version.** `ci/herdr.lock.json` names the app and core versions the tools are verified against. A daily job tries the tools on each new Herdr release and opens an issue with what it found. Move to a new version with `node ci/herdr/lock.mjs`.
- **Releases.** A merge into `main` runs every check again, then publishes one zip per tool with checksums and a build attestation. Nothing is published if a check fails or no tool changed.
- **A new scenario.** A tool's `RECIPE.md` → Done when is its acceptance list. What a script can see of it belongs in `ci/e2e/scenarios.mjs`; the rest is checked by hand and ticked in the pull request.

---

## 한국어

- **도구 1개당 PR 1개.** PR 하나는 도구 하나만 추가하거나 고칩니다. 여러 도구를 한 PR에 묶지 않습니다.
- **브랜치.** 도구 브랜치는 `dev`를 대상으로 PR을 엽니다. `dev`는 릴리스할 준비가 되면 `main`에 합칩니다.
- **도구 1개당 폴더 1개.** 도구는 저장소 루트의 `<도구>/`에 두고, Herdr 기본 mod는 고치지 않습니다.
- **PR에 담는 것.** 위 구조의 도구 폴더와, `README.md`·`README.ko.md` 표의 한 줄입니다.
- **PR을 열기 전에.** `herdr-app check <도구>/mods/<도구>`가 통과해야 하고, 도구 README에 기준 Herdr 앱 버전을 적습니다. `mods/`에는 도구 폴더와 같은 이름의 mod가 있어야 하고, 모든 mod의 `mod.json`에 `tool` 항목(`name`, `about`, `kind`, 레이아웃 도구는 `replaces`, 프로그램 실행·네트워크·앱 폴더 밖 쓰기가 있으면 `reaches`)을 넣습니다. `npm run catalog`로 `tools.json`을 다시 만들고(Node 22 이상, 설치할 것 없음) `npm run check`가 통과해야 합니다. CI가 PR마다 이 검사를 돌립니다.
- **검사.** 모든 PR은 GitHub에서 위 표의 명령을 그대로 실행합니다. 내 컴퓨터에서도 같습니다(Node 22 이상, 처음 한 번 `npm ci --prefix ci`). `node ci/verify.mjs`와 `npm test --prefix ci`, `node ci/herdr/compat.mjs`는 Herdr 없이 돌고, `node ci/herdr/check.mjs`, `node ci/herdr/typecheck.mjs`, `node ci/e2e/run.mjs`는 Herdr 앱이 설치돼 있어야 합니다. E2E는 별도의 홈과 core를 쓰는 창을 띄워 실제로 입력하므로, 내 Herdr는 건드리지 않습니다. 입력을 빼려면 `E2E_KEYBOARD=off`.
- **mod가 닿는 범위.** `ci/capabilities.json`에 mod마다 닿을 수 있는 것(프로그램 실행, herdr-core, 네트워크, 파일, 앱 명령, 호스트)이 적혀 있습니다. mod에 새 범위가 생기면 같은 PR에서 이 파일을 고치고(`node ci/verify.mjs --write-capabilities`) 이유를 적습니다. `eval`, `Function`, 동적 `import()`, `globalThis`, 그리고 `exec`·`run`을 변수에 담아 넘기는 코드는 통과하지 못합니다.
- **Herdr 버전.** `ci/herdr.lock.json`이 도구를 검증한 Herdr 앱·core 버전입니다. 매일 한 번 새 Herdr 버전이 나왔는지 보고, 나왔으면 그 버전에서 도구를 돌려 본 결과를 이슈로 올립니다. 새 버전으로 옮길 때는 `node ci/herdr/lock.mjs`.
- **릴리스.** `main`에 합치면 모든 검사를 다시 돌린 뒤 도구별 zip을 체크섬, 빌드 증명과 함께 릴리스로 올립니다. 검사가 하나라도 실패하거나 바뀐 도구가 없으면 올리지 않습니다.
- **시나리오 추가.** 도구 `RECIPE.md`의 Done when이 인수 기준입니다. 스크립트로 볼 수 있는 항목은 `ci/e2e/scenarios.mjs`에 넣고, 나머지는 손으로 확인해 PR 체크리스트에 표시합니다.
